package cz.jpmad.springprojecttemplate.service.statistic;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.FieldErrorResponse;
import cz.jpmad.springprojecttemplate.api.statistic.StatisticDtos.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.UUID;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

class StatisticValuesTests {
    private static final UUID PLAYER = UUID.randomUUID();
    private static final UUID DEFINITION = UUID.randomUUID();
    private static final UUID VERSION = UUID.randomUUID();
    private static final Specification INTEGER =
            new Specification("Střely", ValueType.INTEGER, Aggregation.SUM, "ks", "-5", "10");
    private static final Specification DECIMAL =
            new Specification("Čas", ValueType.DECIMAL, Aggregation.AVG, "s", null, null);
    private static final Specification BOOLEAN =
            new Specification("Kapitán", ValueType.BOOLEAN, Aggregation.COUNT_TRUE, null, null, null);
    private static final Specification TEXT =
            new Specification("Poznámka", ValueType.TEXT, Aggregation.NONE, null, null, null);

    @Test
    void normalizesMeaningBeforeItIsStoredOrCompared() {
        var formatted =
                new Specification("  Čas  ", ValueType.DECIMAL, Aggregation.AVG, " s ", "-0.00", "1.230000");
        var normalized = StatisticValues.normalize(formatted);
        assertThat(normalized)
                .isEqualTo(new Specification("Čas", ValueType.DECIMAL, Aggregation.AVG, "s", "0", "1.23"));
        assertThat(StatisticValues.normalize(
                        new Specification("Popis", ValueType.TEXT, Aggregation.NONE, " ", null, null)))
                .isEqualTo(new Specification("Popis", ValueType.TEXT, Aggregation.NONE, null, null, null));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidDefinitions")
    void rejectsDefinitionWithInvalidMeaning(String scenario, Specification definition, String field) {
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> StatisticValues.normalize(definition))
                .satisfies(error -> assertField(error, field));
    }

    static Stream<Arguments> invalidDefinitions() {
        return Stream.of(
                Arguments.of("boolean cannot be averaged",
                        new Specification("Kapitán", ValueType.BOOLEAN, Aggregation.AVG, null, null, null),
                        "specification.aggregation"),
                Arguments.of("text cannot have a numeric minimum",
                        new Specification("Text", ValueType.TEXT, Aggregation.NONE, null, "0", null),
                        "specification.minValue"),
                Arguments.of("maximum cannot be lower than minimum",
                        new Specification("Čas", ValueType.DECIMAL, Aggregation.AVG, "s", "2", "1.99"),
                        "specification.maxValue"));
    }

    @Test
    void onlyDisplayNameCanChangeWithoutChangingHistoricalMeaning() {
        var renamed = new Specification("Pokusy", ValueType.INTEGER, Aggregation.SUM, "ks", "-5", "10");
        assertThat(StatisticValues.sameMeaning(INTEGER, renamed)).isTrue();
        assertThat(StatisticValues.sameMeaning(INTEGER,
                new Specification("Střely", ValueType.DECIMAL, Aggregation.SUM, "ks", "-5", "10"))).isFalse();
        assertThat(StatisticValues.sameMeaning(INTEGER,
                new Specification("Střely", ValueType.INTEGER, Aggregation.MAX, "ks", "-5", "10"))).isFalse();
        assertThat(StatisticValues.sameMeaning(INTEGER,
                new Specification("Střely", ValueType.INTEGER, Aggregation.SUM, "%", "-5", "10"))).isFalse();
        assertThat(StatisticValues.sameMeaning(INTEGER,
                new Specification("Střely", ValueType.INTEGER, Aggregation.SUM, "ks", "-4", "10"))).isFalse();
        assertThat(StatisticValues.sameMeaning(INTEGER,
                new Specification("Střely", ValueType.INTEGER, Aggregation.SUM, "ks", "-5", "11"))).isFalse();
    }

    @Test
    void preservesInclusiveBoundsAndExactDecimalsWithoutCoercingTypes() {
        assertThat(StatisticValues.validate(input("-5", null, null, null), INTEGER).integerValue())
                .isEqualTo("-5");
        assertThat(StatisticValues.validate(input("10", null, null, null), INTEGER).integerValue())
                .isEqualTo("10");
        var exact = input(null, "12345678901234.123456", null, null);
        assertThat(StatisticValues.validate(exact, DECIMAL)).isEqualTo(exact);
        var no = input(null, null, false, null);
        assertThat(StatisticValues.validate(no, BOOLEAN)).isEqualTo(no);
        assertThat(StatisticValues.validate(input(null, null, null, "  Náhradník  "), TEXT))
                .isEqualTo(input(null, null, null, "Náhradník"));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidValues")
    void fieldErrorIdentifiesInvalidStatisticValue(String scenario, Specification spec, Input value) {
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> StatisticValues.validate(value, spec))
                .satisfies(error -> assertField(error, "statistics"));
    }

    static Stream<Arguments> invalidValues() {
        return Stream.of(
                Arguments.of("empty input", INTEGER, input(null, null, null, null)),
                Arguments.of("multiple typed values", INTEGER, input("1", null, true, null)),
                Arguments.of("decimal field for integer definition", INTEGER, input(null, "1", null, null)),
                Arguments.of("integer field for decimal definition", DECIMAL, input("1", null, null, null)),
                Arguments.of("numeric field for boolean definition", BOOLEAN, input("0", null, null, null)),
                Arguments.of("boolean field for text definition", TEXT, input(null, null, false, null)),
                Arguments.of("blank text", TEXT, input(null, null, null, " ")),
                Arguments.of("leading zero", INTEGER, input("01", null, null, null)),
                Arguments.of("signed long overflow", INTEGER, input("9223372036854775808", null, null, null)),
                Arguments.of("below configured minimum", INTEGER, input("-6", null, null, null)),
                Arguments.of("above configured maximum", INTEGER, input("11", null, null, null)),
                Arguments.of("exceeds allowed integer digits", DECIMAL, input(null, "123456789012345", null, null)),
                Arguments.of("exceeds allowed fractional digits", DECIMAL, input(null, "0.0000001", null, null)));
    }

    private static Input input(String integer, String decimal, Boolean bool, String text) {
        return new Input(PLAYER, DEFINITION, VERSION, integer, decimal, bool, text);
    }

    private static void assertField(ApiException error, String field) {
        assertThat(error.code()).isEqualTo("VALIDATION_ERROR");
        assertThat(error.fieldErrors()).extracting(FieldErrorResponse::field).containsExactly(field);
    }
}
