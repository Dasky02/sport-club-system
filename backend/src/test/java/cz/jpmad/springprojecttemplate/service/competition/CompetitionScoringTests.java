package cz.jpmad.springprojecttemplate.service.competition;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.FieldErrorResponse;
import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.*;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.Score;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

class CompetitionScoringTests {
    @Test
    void awardsPointsUsingEachTeamsOwnAndOpposingScoreAtInclusiveBoundaries() {
        var config =
                config(List.of(
                        new PointRule(Outcome.WIN, Ending.REGULATION, 0, 3, null, null, 2),
                        new PointRule(Outcome.WIN, Ending.REGULATION, 4, null, 0, 1, 4),
                        new PointRule(Outcome.WIN, Ending.REGULATION, 4, null, 2, null, 3),
                        new PointRule(Outcome.LOSS, Ending.REGULATION, null, null, null, null, 0)));
        assertThat(CompetitionScoring.points(score(Ending.REGULATION, 3, 1, null), config))
                .isEqualTo(new CompetitionScoring.Points(2, 0, 1));
        assertThat(CompetitionScoring.points(score(Ending.REGULATION, 1, 4, null), config))
                .isEqualTo(new CompetitionScoring.Points(0, 4, -1));
        assertThat(CompetitionScoring.points(score(Ending.REGULATION, 4, 2, null), config))
                .isEqualTo(new CompetitionScoring.Points(3, 0, 1));
    }

    @Test
    void shootoutWinnerGetsWinPointsEvenWhenFinalScoresAreEqual() {
        var config =
                config(List.of(
                        new PointRule(Outcome.WIN, Ending.SHOOTOUT, null, null, null, null, 2),
                        new PointRule(Outcome.LOSS, Ending.SHOOTOUT, null, null, null, null, 1)));
        assertThat(CompetitionScoring.points(score(Ending.SHOOTOUT, 1, 1, true), config))
                .isEqualTo(new CompetitionScoring.Points(2, 1, 1));
        assertThat(CompetitionScoring.points(score(Ending.SHOOTOUT, 1, 1, false), config))
                .isEqualTo(new CompetitionScoring.Points(1, 2, -1));
    }

    @Test
    void incompleteOrAmbiguousRulesFailInsteadOfSilentlyAssigningPoints() {
        var win = new PointRule(Outcome.WIN, Ending.REGULATION, null, null, null, null, 3);
        var highWin = new PointRule(Outcome.WIN, Ending.REGULATION, 3, null, null, null, 4);
        var loss = new PointRule(Outcome.LOSS, Ending.REGULATION, null, null, null, null, 0);
        var score = score(Ending.REGULATION, 3, 1, null);
        for (var rules : List.of(List.of(win), List.of(win, highWin, loss))) {
            assertThatExceptionOfType(ApiException.class)
                    .isThrownBy(() -> CompetitionScoring.points(score, config(rules)))
                    .satisfies(error -> assertThat(error.fieldErrors())
                            .extracting(FieldErrorResponse::field)
                            .containsExactly("result.ending"));
        }
    }

    private static Configuration config(List<PointRule> rules) {
        return new Configuration(MissingPolicy.PLAYED_ONLY, 1, false, rules, List.of(), List.of());
    }

    private static Score score(Ending ending, int home, int away, Boolean winner) {
        return new Score(MatchResultDtos.Decision.REGULAR, ending, home, away, winner);
    }
}
