package cz.jpmad.springprojecttemplate.service.result;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.FieldErrorResponse;
import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.Ending;
import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos;
import cz.jpmad.springprojecttemplate.api.competition.dto.MatchFormatDtos.Configuration;
import cz.jpmad.springprojecttemplate.api.competition.dto.MatchFormatDtos.ScoreMode;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MatchScoreCalculatorTests {
    private final MatchScoreCalculator calculator = new MatchScoreCalculator();
    private static final Configuration DIRECT =
            new Configuration(
                    ScoreMode.SUM_SCORE, true, false, "Část", null, null, false, false, 0, 0, 3);
    private static final Configuration SETS =
            new Configuration(
                    ScoreMode.WON_PARTS, false, true, "Set", null, 2, false, false, 0, 0, 2);
    private static final Configuration basketball =
            new Configuration(
                    ScoreMode.SUM_SCORE, false, true, "Čtvrtina", 4, null, true, false, 0, 0, 20);
    private static final Configuration shootouts =
            new Configuration(
                    ScoreMode.SUM_SCORE, false, true, "Část", 2, null, true, true, 0, 0, 3);

    @Test
    void sumsFourQuartersAndOvertimeWithoutAcceptingAnIndependentTotal() {
        var parts =
                List.of(
                        part(22, 25),
                        part(17, 14),
                        part(18, 19),
                        part(21, 20),
                        new Part(Ending.OVERTIME, 12, 9));
        assertThat(calculator.calculate(regular(Ending.OVERTIME, parts), basketball, null))
                .isEqualTo(new Score(Decision.REGULAR, Ending.OVERTIME, 90, 87, null));
        var doubleTotal = new ResultInput(Decision.REGULAR, Ending.OVERTIME, 90, 87, null, parts);
        assertThatThrownBy(() -> calculator.calculate(doubleTotal, basketball, null))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(
                        () ->
                                calculator.calculate(
                                        regular(Ending.REGULATION, parts.subList(0, 3)),
                                        basketball,
                                        null))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void recordsTheShootoutWinnerWithoutAddingShootoutGoalsAndRejectsExtraTimeWithoutATie() {
        var shootout = new Part(Ending.SHOOTOUT, 4, 3);
        assertThat(
                        calculator.calculate(
                                regular(Ending.SHOOTOUT, List.of(part(1, 0), part(0, 1), shootout)),
                                shootouts,
                                null))
                .isEqualTo(new Score(Decision.REGULAR, Ending.SHOOTOUT, 1, 1, true));
        assertThatThrownBy(
                        () ->
                                calculator.calculate(
                                        regular(
                                                Ending.SHOOTOUT,
                                                List.of(part(1, 0), part(1, 0), shootout)),
                                        shootouts,
                                        null))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(
                        () ->
                                calculator.calculate(
                                        regular(
                                                Ending.REGULATION,
                                                List.of(part(Integer.MAX_VALUE, 0), part(1, 0))),
                                        shootouts,
                                        null))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void directShootoutScoreMustApplyTheConfiguredBonusToTheDeclaredWinner() {
        var format =
                new Configuration(
                        ScoreMode.SUM_SCORE, false, false, "Část", null, null, false, true, 1, 0, 3);
        var awayWins = new ResultInput(Decision.REGULAR, Ending.SHOOTOUT, 2, 3, false, List.of());
        assertThat(calculator.calculate(awayWins, format, null))
                .isEqualTo(new Score(Decision.REGULAR, Ending.SHOOTOUT, 2, 3, false));

        var wrongWinner =
                new ResultInput(Decision.REGULAR, Ending.SHOOTOUT, 2, 3, true, List.of());
        assertThatThrownBy(() -> calculator.calculate(wrongWinner, format, null))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        error -> assertThat(error.fieldErrors())
                                .extracting(FieldErrorResponse::field)
                                .containsExactly("result.homeScore"));
        var missingWinner =
                new ResultInput(Decision.REGULAR, Ending.SHOOTOUT, 2, 3, null, List.of());
        assertThatThrownBy(() -> calculator.calculate(missingWinner, format, null))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        error -> assertThat(error.fieldErrors())
                                .extracting(FieldErrorResponse::field)
                                .containsExactly("result.shootoutWinnerHome"));
    }

    @Test
    void countsWonPartsAndRejectsExtraPartsAfterTheWinner() {
        assertThat(
                        calculator.calculate(
                                regular(
                                        Ending.REGULATION,
                                        List.of(part(25, 18), part(23, 25), part(15, 10))),
                                SETS,
                                null))
                .isEqualTo(new Score(Decision.REGULAR, Ending.REGULATION, 2, 1, null));
        assertThatThrownBy(
                        () ->
                                calculator.calculate(
                                        regular(
                                                Ending.REGULATION,
                                                List.of(part(25, 18), part(25, 23), part(15, 10))),
                                        SETS,
                                        null))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void derivesFriendlyAndCompetitionForfeitsFromTheirOwnRules() {
        var request = new ResultInput(Decision.FORFEIT_HOME, null, null, null, null, List.of());
        var competition =
                new CompetitionDtos.Configuration(
                        CompetitionDtos.MissingPolicy.REQUIRE_COMPLETE,
                        1,
                        false,
                        List.of(),
                        List.of(
                                new CompetitionDtos.ForfeitRule(
                                        CompetitionDtos.Decision.FORFEIT_HOME, 2, 25, 0, 2)),
                        List.of());
        assertThat(calculator.calculate(request, basketball, null))
                .isEqualTo(new Score(Decision.FORFEIT_HOME, null, 0, 20, null));
        assertThat(calculator.calculate(request, basketball, competition))
                .isEqualTo(new Score(Decision.FORFEIT_HOME, null, 2, 25, null));
    }

    @Test
    void awardsShootoutBonusToAwaySideAndIgnoresTheNumberOfShootoutGoals() {
        var format =
                new Configuration(
                        ScoreMode.SUM_SCORE, false, true, "Poločas", 2, null, false, true, 1, 0, 3);
        var parts = List.of(part(1, 0), part(0, 1), new Part(Ending.SHOOTOUT, 2, 5));
        assertThat(calculator.calculate(regular(Ending.SHOOTOUT, parts), format, null))
                .isEqualTo(new Score(Decision.REGULAR, Ending.SHOOTOUT, 1, 2, false));
    }

    @Test
    void allowedDrawAndAwayForfeitHaveDifferentOutcomes() {
        var draw = new ResultInput(Decision.REGULAR, Ending.REGULATION, 2, 2, null, List.of());
        var forfeit = new ResultInput(Decision.FORFEIT_AWAY, null, null, null, null, List.of());
        assertThat(calculator.calculate(draw, DIRECT, null))
                .isEqualTo(new Score(Decision.REGULAR, Ending.REGULATION, 2, 2, null));
        assertThat(calculator.calculate(forfeit, DIRECT, null))
                .isEqualTo(new Score(Decision.FORFEIT_AWAY, null, 3, 0, null));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidResults")
    void rejectsInvalidOfficialScore(String scenario, Configuration format, ResultInput input, String field) {
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> calculator.calculate(input, format, null))
                .satisfies(error -> assertThat(error.fieldErrors())
                        .extracting(FieldErrorResponse::field)
                        .containsExactly("result." + field));
    }

    static Stream<Arguments> invalidResults() {
        var overtime = new Part(Ending.OVERTIME, 1, 0);
        var shootout = new Part(Ending.SHOOTOUT, 4, 3);
        return Stream.of(
                Arguments.of("missing way of ending", DIRECT, regular(null, List.of()), "ending"),
                Arguments.of("overtime forbidden", DIRECT, regular(Ending.OVERTIME, List.of()), "ending"),
                Arguments.of("shootout forbidden", DIRECT, regular(Ending.SHOOTOUT, List.of()), "ending"),
                Arguments.of("mandatory parts missing", basketball,
                        new ResultInput(Decision.REGULAR, Ending.REGULATION, 80, 70, null, List.of()), "parts"),
                Arguments.of("one team's score is absent", DIRECT,
                        new ResultInput(Decision.REGULAR, Ending.REGULATION, 2, null, null, List.of()), "homeScore"),
                Arguments.of("last part contradicts the declared ending", shootouts,
                        regular(Ending.OVERTIME, List.of(part(1, 1), part(0, 0))), "ending"),
                Arguments.of("tied set", SETS,
                        regular(Ending.REGULATION, List.of(part(20, 20))), "parts"),
                Arguments.of("set match without the required wins", SETS,
                        regular(Ending.REGULATION, List.of(part(25, 16), part(18, 25))), "parts"),
                Arguments.of("extra set after the away side won", SETS,
                        regular(Ending.REGULATION, List.of(part(16, 25), part(18, 25), part(25, 14))), "parts"),
                Arguments.of("overtime before any regulation part", shootouts,
                        regular(Ending.OVERTIME, List.of(overtime)), "parts"),
                Arguments.of("regulation part after overtime", shootouts,
                        regular(Ending.REGULATION, List.of(part(0, 0), overtime, part(0, 0))), "parts"),
                Arguments.of("second shootout", shootouts,
                        regular(Ending.SHOOTOUT, List.of(part(0, 0), part(1, 1), shootout, shootout)), "parts"),
                Arguments.of("drawn shootout", shootouts,
                        regular(Ending.SHOOTOUT, List.of(part(0, 0), part(1, 1), new Part(Ending.SHOOTOUT, 4, 4))), "parts"),
                Arguments.of("away total overflows", shootouts,
                        regular(Ending.REGULATION, List.of(part(0, Integer.MAX_VALUE), part(0, 1))), "parts"),
                Arguments.of("draw in a format that requires a winner", basketball,
                        regular(Ending.REGULATION, List.of(part(10, 10), part(10, 10), part(10, 10), part(10, 10))),
                        "homeScore"),
                Arguments.of("forfeit cannot include a scoring breakdown", basketball,
                        new ResultInput(Decision.FORFEIT_AWAY, null, null, null, null, List.of(part(1, 0))),
                        "decision"));
    }

    private static ResultInput regular(Ending ending, List<Part> parts) {
        return new ResultInput(Decision.REGULAR, ending, null, null, null, parts);
    }

    private static Part part(int home, int away) {
        return new Part(Ending.REGULATION, home, away);
    }
}
