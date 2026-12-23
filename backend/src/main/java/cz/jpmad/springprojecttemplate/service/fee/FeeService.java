package cz.jpmad.springprojecttemplate.service.fee;

import static cz.jpmad.springprojecttemplate.service.PageValidation.validatePage;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.fee.FeeDtos.*;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.model.user.enums.Role;
import cz.jpmad.springprojecttemplate.repository.AuditRepository;
import cz.jpmad.springprojecttemplate.repository.ClubRepository;
import cz.jpmad.springprojecttemplate.repository.FeeRepository;
import cz.jpmad.springprojecttemplate.service.access.ChildAccessPolicy;
import cz.jpmad.springprojecttemplate.service.user.CurrentAccountService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Currency;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class FeeService {
    private static final ZoneId CLUB_ZONE = ZoneId.of("Europe/Prague");
    private final ClubRepository clubs;
    private final CurrentAccountService accounts;
    private final FeeRepository fees;
    private final AuditRepository audit;
    private final Clock clock;

    public record PaymentResult(Payment payment, boolean created) {}

    public Overview overview(UUID actor, int page, int size) {
        clubs.lockForRead();
        accounts.requireAdmin(actor);
        return overviewFor(null, page, size);
    }

    public Overview own(UUID actor, int page, int size) {
        User user = reader(actor);
        return overviewFor(user.getPersonId(), page, size);
    }

    public Overview child(UUID actor, UUID player, int page, int size) {
        User user = reader(actor);
        return overviewFor(fees.childPerson(user.getPersonId(), player), page, size);
    }

    public Overview search(UUID actor, Search search) {
        clubs.lockForRead();
        accounts.requireAdmin(actor);
        return searchFor(null, search);
    }

    public Overview searchCoached(UUID actor, Search search) {
        reader(actor);
        validatePage(search.page(), search.size());
        return fees.search(null, search, LocalDate.now(clock.withZone(CLUB_ZONE)), actor);
    }

    public Overview searchMember(UUID actor, UUID player, Search search) {
        User user = reader(actor);
        UUID person = player == null ? user.getPersonId() : fees.childPerson(user.getPersonId(), player);
        return searchFor(person, search);
    }

    private Overview searchFor(UUID person, Search search) {
        validatePage(search.page(), search.size());
        return fees.search(person, search, LocalDate.now(clock.withZone(CLUB_ZONE)));
    }

    private Overview overviewFor(UUID person, int page, int size) {
        validatePage(page, size);
        return fees.overview(person, page, size);
    }

    public Detail detail(UUID actor, UUID id) {
        User user = reader(actor);
        Assessment assessment = fees.assessment(id, user);
        UUID child = assessment.personId().equals(user.getPersonId())
                ? null
                : fees.childPlayer(user.getPersonId(), assessment.personId());
        return new Detail(
                assessment, fees.payments(id, user.getRole() == Role.ADMIN), child);
    }

    public Payment payment(UUID actor, UUID id) {
        User user = reader(actor);
        Payment payment = requirePayment(id, user.getRole() == Role.ADMIN);
        fees.assessment(payment.assessmentId(), user);
        return payment;
    }

    private User reader(UUID actor) {
        clubs.lockForRead();
        User user = accounts.requireComplete(actor);
        ChildAccessPolicy.requireFinancialAccess(user);
        return user;
    }

    private User writer(UUID actor) {
        clubs.lockForWrite();
        return accounts.requireAdmin(actor);
    }

    public Assessment create(UUID actor, AssessmentRequest request) {
        User admin = writer(actor);
        BigDecimal amount = validateAssessment(request);
        UUID id = UUID.randomUUID();
        fees.create(id, actor, request, amount);
        audit.record(actor, "FEE_ASSESSMENT_CREATED", "fee_assessments", id);
        return fees.assessment(id, admin);
    }

    public Assessment edit(UUID actor, UUID id, EditRequest edit) {
        User admin = writer(actor);
        Assessment prior = fees.assessment(id, admin);
        checkVersion(prior, edit.assessmentVersion());
        requireOpen(prior);
        AssessmentRequest request = edit.assessment();
        BigDecimal amount = validateAssessment(request);
        if (prior.hasPayments()
                && (!prior.personId().equals(request.personId())
                        || !prior.seasonId().equals(request.seasonId())
                        || !prior.currency().equals(request.currency()))) {
            throw conflict(
                    "FEE_IDENTITY_LOCKED", "Osoba, sezóna a měna se po první úhradě nemění.");
        }
        if (amount.compareTo(new BigDecimal(prior.paidAmount())) < 0) {
            throw conflict("FEE_BELOW_PAID_AMOUNT", "Předpis nemůže být nižší než platné úhrady.");
        }
        fees.edit(id, request, amount);
        audit.record(actor, "FEE_ASSESSMENT_UPDATED", "fee_assessments", id);
        return fees.assessment(id, admin);
    }

    public Assessment cancel(UUID actor, UUID id, VersionRequest request) {
        User admin = writer(actor);
        Assessment prior = fees.assessment(id, admin);
        checkVersion(prior, request.assessmentVersion());
        requireOpen(prior);
        if (new BigDecimal(prior.paidAmount()).signum() > 0) {
            throw conflict("FEE_HAS_ACTIVE_PAYMENTS", "Předpis s platnou úhradou nelze zrušit.");
        }
        fees.cancel(id);
        audit.record(actor, "FEE_ASSESSMENT_CANCELLED", "fee_assessments", id);
        return fees.assessment(id, admin);
    }

    public PaymentResult record(UUID actor, UUID id, PaymentRequest request) {
        User admin = writer(actor);
        Assessment assessment = fees.assessment(id, admin);
        BigDecimal amount = new BigDecimal(request.amount());
        String reference =
                request.reference() == null || request.reference().isBlank()
                        ? null
                        : request.reference().strip();
        var existingPayment = fees.payment(request.id(), true);
        if (existingPayment.isPresent()) {
            Payment existing = existingPayment.get();
            if (!id.equals(existing.assessmentId())
                    || amount.compareTo(new BigDecimal(existing.amount())) != 0
                    || !request.paidOn().equals(existing.paidOn())
                    || !Objects.equals(reference, existing.reference())) {
                throw conflict("PAYMENT_ID_CONFLICT", "Stejné ID úhrady už patří jinému zápisu.");
            }
            return new PaymentResult(existing, false);
        }

        checkVersion(assessment, request.assessmentVersion());
        requireOpen(assessment);
        requirePositive(amount);
        if (request.paidOn().isAfter(LocalDate.now(clock.withZone(CLUB_ZONE)))) {
            throw ApiException.invalidField(
                    "paidOn", "Datum přijetí platby nesmí být v budoucnosti.");
        }
        if (amount.compareTo(new BigDecimal(assessment.balance())) > 0) {
            throw conflict("FEE_OVERPAYMENT", "Úhrada přesahuje zbývající zůstatek.");
        }
        fees.record(id, actor, request, amount, reference, now());
        audit.record(actor, "FEE_PAYMENT_RECORDED", "fee_payments", request.id());
        return new PaymentResult(requirePayment(request.id(), true), true);
    }

    public Payment cancelPayment(UUID actor, UUID id, CancelPaymentRequest request) {
        User admin = writer(actor);
        Payment prior = requirePayment(id, true);
        Assessment assessment = fees.assessment(prior.assessmentId(), admin);
        checkVersion(assessment, request.assessmentVersion());
        if (prior.cancelledAt() != null) {
            throw conflict("PAYMENT_CANCELLED", "Tato úhrada už byla stornována.");
        }
        String reason = request.cancellationReason().strip();
        fees.cancelPayment(prior, actor, reason, now());
        audit.record(actor, "FEE_PAYMENT_CANCELLED", "fee_payments", id);
        return requirePayment(id, true);
    }

    private BigDecimal validateAssessment(AssessmentRequest request) {
        BigDecimal amount = new BigDecimal(request.amount());
        requirePositive(amount);
        try {
            if (Currency.getInstance(request.currency()).getDefaultFractionDigits() < 0) {
                throw new IllegalArgumentException();
            }
        } catch (IllegalArgumentException ex) {
            throw ApiException.invalidField("currency", "Zadejte platný kód měny ISO 4217.");
        }
        if (!fees.validTarget(request.personId(), request.seasonId())) {
            throw new NoSuchElementException();
        }
        return amount;
    }

    private Payment requirePayment(UUID id, boolean admin) {
        return fees.payment(id, admin).orElseThrow(NoSuchElementException::new);
    }

    private OffsetDateTime now() {
        return clock.instant().atOffset(ZoneOffset.UTC);
    }

    private static void requirePositive(BigDecimal amount) {
        if (amount.signum() <= 0) {
            throw ApiException.invalidField("amount", "Částka musí být větší než nula.");
        }
    }

    private static void requireOpen(Assessment assessment) {
        if (assessment.status() == Status.CANCELLED) {
            throw conflict("FEE_CANCELLED", "Předpis byl zrušen.");
        }
    }

    private static void checkVersion(Assessment assessment, String version) {
        if (!assessment.version().equals(version)) {
            throw conflict(
                    "STALE_VERSION", "Předpis se mezitím změnil. Načtěte jeho aktuální stav.");
        }
    }

    private static ApiException conflict(String code, String message) {
        return new ApiException(HttpStatus.CONFLICT, code, message);
    }
}
