package cz.jpmad.springprojecttemplate.service.fee;

import cz.jpmad.springprojecttemplate.repository.ClubRepository;
import cz.jpmad.springprojecttemplate.repository.FeeRepository;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class FeeReminderServiceTests {
    @ParameterizedTest
    @CsvSource({
        // Late evening before the spring shift and midnight before the autumn shift.
        "2026-03-27T22:30:00Z, 2026-03-27, 2026-04-03",
        "2026-10-23T22:00:00Z, 2026-10-24, 2026-10-31"
    })
    void usesSevenPragueCalendarDaysAcrossClockChanges(Instant run, LocalDate today, LocalDate deadline) {
        var fees = mock(FeeRepository.class);
        var service = new FeeReminderService(mock(ClubRepository.class), fees, Clock.fixed(run, ZoneOffset.UTC));

        TransactionSynchronizationManager.initSynchronization();
        try {
            service.deliver();
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }

        verify(fees).deliverReminders(today, deadline, run.atOffset(ZoneOffset.UTC));
    }
}
