package cz.jpmad.springprojecttemplate.service.statistic;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.statistic.StatisticDtos.*;

import java.math.BigDecimal;
import java.util.EnumSet;
import java.util.Objects;
import java.util.regex.Pattern;

final class StatisticValues {
    private static final Pattern LONG_TEXT = Pattern.compile("-?(0|[1-9][0-9]*)");
    private static final Pattern DECIMAL_TEXT =
            Pattern.compile("-?(0|[1-9][0-9]*)(\\.[0-9]{1,6})?");

    private StatisticValues() {}

    static Specification normalize(Specification spec) {
        var supported =
                switch (spec.valueType()) {
                    case INTEGER, DECIMAL ->
                            EnumSet.of(
                                    Aggregation.SUM,
                                    Aggregation.AVG,
                                    Aggregation.MIN,
                                    Aggregation.MAX,
                                    Aggregation.COUNT,
                                    Aggregation.NONE);
                    case BOOLEAN ->
                            EnumSet.of(Aggregation.COUNT_TRUE, Aggregation.COUNT, Aggregation.NONE);
                    case TEXT -> EnumSet.of(Aggregation.COUNT, Aggregation.NONE);
                };
        if (!supported.contains(spec.aggregation())) {
            throw ApiException.invalidField(
                    "specification.aggregation", "Agregace neodpovídá typu statistiky.");
        }
        BigDecimal min = bound(spec.minValue(), spec.valueType(), "minValue");
        BigDecimal max = bound(spec.maxValue(), spec.valueType(), "maxValue");
        if (min != null && max != null && min.compareTo(max) > 0) {
            throw ApiException.invalidField(
                    "specification.maxValue", "Maximum nesmí být menší než minimum.");
        }
        return new Specification(
                spec.name().strip(),
                spec.valueType(),
                spec.aggregation(),
                spec.unit() == null || spec.unit().isBlank() ? null : spec.unit().strip(),
                wire(min),
                wire(max));
    }

    static boolean sameMeaning(Specification a, Specification b) {
        return a.valueType() == b.valueType()
                && a.aggregation() == b.aggregation()
                && Objects.equals(a.unit(), b.unit())
                && Objects.equals(a.minValue(), b.minValue())
                && Objects.equals(a.maxValue(), b.maxValue());
    }

    static Input validate(Input value, Specification spec) {
        long supplied =
                java.util.stream.Stream.of(
                                value.integerValue(),
                                value.decimalValue(),
                                value.booleanValue(),
                                value.textValue())
                        .filter(Objects::nonNull)
                        .count();
        if (supplied != 1) {
            throw invalid("Zadejte právě jednu hodnotu statistiky.");
        }
        BigDecimal numeric =
                switch (spec.valueType()) {
                    case INTEGER ->
                            requiredNumber(value.integerValue(), ValueType.INTEGER, "statistics");
                    case DECIMAL ->
                            requiredNumber(value.decimalValue(), ValueType.DECIMAL, "statistics");
                    case BOOLEAN -> {
                        if (value.booleanValue() == null) {
                            throw invalid("Statistika vyžaduje hodnotu ano nebo ne.");
                        }
                        yield null;
                    }
                    case TEXT -> {
                        if (value.textValue() == null || value.textValue().isBlank()) {
                            throw invalid("Statistika vyžaduje neprázdný text.");
                        }
                        yield null;
                    }
                };
        if (numeric != null
                && (spec.minValue() != null
                                && numeric.compareTo(new BigDecimal(spec.minValue())) < 0
                        || spec.maxValue() != null
                                && numeric.compareTo(new BigDecimal(spec.maxValue())) > 0)) {
            throw invalid("Hodnota statistiky je mimo konfigurovaný rozsah.");
        }
        return new Input(
                value.playerId(),
                value.statisticDefinitionId(),
                value.statisticDefinitionVersionId(),
                spec.valueType() == ValueType.INTEGER ? wire(numeric) : null,
                spec.valueType() == ValueType.DECIMAL ? wire(numeric) : null,
                value.booleanValue(),
                value.textValue() == null ? null : value.textValue().strip());
    }

    private static BigDecimal bound(String value, ValueType type, String field) {
        return value == null ? null : requiredNumber(value, type, "specification." + field);
    }

    private static BigDecimal requiredNumber(String value, ValueType type, String field) {
        try {
            if (type == ValueType.INTEGER && value != null && LONG_TEXT.matcher(value).matches()) {
                return BigDecimal.valueOf(Long.parseLong(value));
            }
            if (type == ValueType.DECIMAL
                    && value != null
                    && DECIMAL_TEXT.matcher(value).matches()) {
                BigDecimal result = new BigDecimal(value);
                if (result.precision() - result.scale() <= 14) {
                    return result;
                }
            }
        } catch (NumberFormatException ignored) {
            // Report the same safe field error for syntax and overflow.
        }
        throw ApiException.invalidField(
                field, "Hodnota musí odpovídat typu a povolené číselné přesnosti.");
    }

    static String wire(BigDecimal value) {
        return value == null ? null : value.stripTrailingZeros().toPlainString();
    }

    private static ApiException invalid(String message) {
        return ApiException.invalidField("statistics", message);
    }
}
