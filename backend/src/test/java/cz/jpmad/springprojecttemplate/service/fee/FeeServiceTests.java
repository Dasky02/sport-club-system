package cz.jpmad.springprojecttemplate.service.fee;

import cz.jpmad.springprojecttemplate.api.fee.FeeDtos.Assessment;
import cz.jpmad.springprojecttemplate.api.fee.FeeDtos.Payment;
import cz.jpmad.springprojecttemplate.api.fee.FeeDtos.PaymentRequest;
import cz.jpmad.springprojecttemplate.api.fee.FeeDtos.Status;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.repository.AuditRepository;
import cz.jpmad.springprojecttemplate.repository.ClubRepository;
import cz.jpmad.springprojecttemplate.repository.FeeRepository;
import cz.jpmad.springprojecttemplate.service.user.CurrentAccountService;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FeeServiceTests {
    @Test
    void acceptsPaymentAfterPragueMidnightWhileUtcIsStillYesterday() {
        var now = OffsetDateTime.parse("2026-07-14T22:15:00Z");
        var paidOn = LocalDate.of(2026, 7, 15);
        var accounts = mock(CurrentAccountService.class);
        var fees = mock(FeeRepository.class);
        var service = new FeeService(mock(ClubRepository.class), accounts, fees,
                mock(AuditRepository.class), Clock.fixed(now.toInstant(), ZoneOffset.UTC));
        var actor = UUID.randomUUID();
        var admin = mock(User.class);
        var id = UUID.randomUUID();
        var request = new PaymentRequest(UUID.randomUUID(), "25.50", paidOn, null, "1");
        var payment = new Payment(request.id(), id, "25.50", paidOn, null, now, actor, null, null, null);
        when(accounts.requireAdmin(actor)).thenReturn(admin);
        when(fees.assessment(id, admin)).thenReturn(new Assessment(
                id, "1", UUID.randomUUID(), "Testovací člen", UUID.randomUUID(), "2026",
                "Příspěvek", "100.00", "CZK", paidOn, "74.50", "25.50", Status.PARTIALLY_PAID, true));
        when(fees.payment(request.id(), true)).thenReturn(Optional.empty()).thenReturn(Optional.of(payment));

        var result = service.record(actor, id, request);

        assertThat(result.created()).isTrue();
        verify(fees).record(id, actor, request, new BigDecimal("25.50"), null, now);
    }
}
