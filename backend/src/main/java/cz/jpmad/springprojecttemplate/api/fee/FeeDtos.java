package cz.jpmad.springprojecttemplate.api.fee;

import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class FeeDtos {
    private FeeDtos() {}

    public record Search(
            int page, int size, Boolean overdue, @Size(max = 200) String query,
            @Size(max = 32) String sort, Boolean descending, @Valid Filters filters) {}

    public record Filters(
            @Size(max = 160) String title, @Size(max = 160) String person,
            @Size(max = 32) String dueOn, @Size(max = 32) String amount,
            @Size(max = 32) String paid, @Size(max = 32) String balance, Status status) {}

    public enum Status {
        UNPAID,
        PARTIALLY_PAID,
        PAID,
        CANCELLED
    }

    public static final class DecimalString extends ValueDeserializer<String> {
        @Override
        public String deserialize(JsonParser parser, DeserializationContext context) {
            if (!parser.hasToken(JsonToken.VALUE_STRING)) {
                return context.reportInputMismatch(this, "Amount must be a decimal string.");
            }
            return parser.getString();
        }
    }

    public record AssessmentRequest(
            @NotNull UUID personId,
            @NotNull UUID seasonId,
            @NotBlank @Size(max = 160) String title,
            @JsonDeserialize(using = DecimalString.class)
                    @NotNull
                    @Pattern(regexp = "[0-9]{1,12}(\\.[0-9]{1,2})?")
                    String amount,
            @NotNull @Pattern(regexp = "[A-Z]{3}") String currency,
            @NotNull LocalDate dueOn) {}

    public record EditRequest(
            @NotNull @Valid AssessmentRequest assessment,
            @NotNull @Pattern(regexp = "[0-9]{1,19}") String assessmentVersion) {}

    public record VersionRequest(
            @NotNull @Pattern(regexp = "[0-9]{1,19}") String assessmentVersion) {}

    public record PaymentRequest(
            @NotNull UUID id,
            @JsonDeserialize(using = DecimalString.class)
                    @NotNull
                    @Pattern(regexp = "[0-9]{1,12}(\\.[0-9]{1,2})?")
                    String amount,
            @NotNull LocalDate paidOn,
            @Size(max = 160) String reference,
            @NotNull @Pattern(regexp = "[0-9]{1,19}") String assessmentVersion) {}

    public record CancelPaymentRequest(
            @NotBlank @Size(max = 500) String cancellationReason,
            @NotNull @Pattern(regexp = "[0-9]{1,19}") String assessmentVersion) {}

    public record Assessment(
            UUID id,
            String version,
            UUID personId,
            String personName,
            UUID seasonId,
            String seasonName,
            String title,
            String amount,
            String currency,
            LocalDate dueOn,
            String paidAmount,
            String balance,
            Status status,
            boolean hasPayments) {}

    public record Payment(
            UUID id,
            UUID assessmentId,
            String amount,
            LocalDate paidOn,
            String reference,
            OffsetDateTime recordedAt,
            UUID recordedBy,
            OffsetDateTime cancelledAt,
            UUID cancelledBy,
            String cancellationReason) {}

    public record Detail(Assessment assessment, List<Payment> payments, UUID childPlayerId) {}

    public record CurrencyTotal(
            String currency, String amount, String paidAmount, String balance) {}

    public record Overview(Page<Assessment> assessments, List<CurrencyTotal> totals) {}
}
