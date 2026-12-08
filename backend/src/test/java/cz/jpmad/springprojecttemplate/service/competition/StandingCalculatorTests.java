package cz.jpmad.springprojecttemplate.service.competition;

import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.*;
import cz.jpmad.springprojecttemplate.api.competition.dto.StandingDtos.Evaluation;
import cz.jpmad.springprojecttemplate.api.competition.dto.StandingDtos.OfficialMatch;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class StandingCalculatorTests {
    private static final UUID A = new UUID(0, 1),
            B = new UUID(0, 2),
            C = new UUID(0, 3),
            D = new UUID(0, 4);
    private final StandingCalculator calculator = new StandingCalculator();

    @Test
    void footballUsesConfiguredPointsAndIncludesATeamWithoutResults() {
        var config = config(3, 1, 0, MissingPolicy.PLAYED_ONLY, false, Metric.POINTS);
        var ranking =
                calculator.calculate(
                        entries(A, B, C, D),
                        List.of(match(A, B, 2, 0), match(A, C, 0, 1), match(B, C, 1, 1)),
                        config);
        assertThat(ranking.groups())
                .containsExactly(List.of(C), List.of(A), List.of(B), List.of(D));
        assertThat(ranking.totals().get(C).row(new EntryResponse(C, "C", true), 1).points())
                .isEqualTo("4");
        assertThat(ranking.totals().get(D).row(new EntryResponse(D, "D", true), 4).played())
                .isZero();
    }

    @Test
    void incompleteHeadToHeadSkipsWholeBlockAndPlayedOnlyUsesExistingMatches() {
        var games = List.of(match(A, B, 2, 0));
        var mandatory =
                calculator.calculate(
                        entries(A, B, C),
                        games,
                        config(
                                3,
                                1,
                                0,
                                MissingPolicy.REQUIRE_COMPLETE,
                                true,
                                Metric.HEAD_TO_HEAD_POINTS,
                                Metric.HEAD_TO_HEAD_SCORE_FOR));
        assertThat(mandatory.groups()).containsExactly(List.of(A, B, C));
        assertThat(mandatory.steps())
                .singleElement()
                .satisfies(
                        step ->
                                assertThat(step.evaluation())
                                        .isEqualTo(Evaluation.SKIPPED_INCOMPLETE));
        assertThat(
                        calculator
                                .calculate(
                                        entries(A, B, C),
                                        games,
                                        config(
                                                3,
                                                1,
                                                0,
                                                MissingPolicy.PLAYED_ONLY,
                                                true,
                                                Metric.HEAD_TO_HEAD_POINTS))
                                .groups())
                .containsExactly(List.of(A), List.of(B, C));
    }

    @Test
    void restartsHeadToHeadOnlyWhenTheGroupSplits() {
        var games =
                List.of(
                        match(A, B, 75, 74),
                        match(A, B, 71, 70),
                        match(A, B, 60, 80),
                        match(A, C, 70, 74),
                        match(B, C, 80, 60));
        assertThat(
                        calculator
                                .calculate(
                                        entries(A, B, C),
                                        games,
                                        config(
                                                2,
                                                1,
                                                1,
                                                MissingPolicy.REQUIRE_COMPLETE,
                                                true,
                                                Metric.HEAD_TO_HEAD_POINTS,
                                                Metric.HEAD_TO_HEAD_SCORE_DIFFERENCE))
                                .groups())
                .containsExactly(List.of(A), List.of(B), List.of(C));
        assertThat(
                        calculator
                                .calculate(
                                        entries(A, B, C),
                                        games,
                                        config(
                                                2,
                                                1,
                                                1,
                                                MissingPolicy.REQUIRE_COMPLETE,
                                                false,
                                                Metric.HEAD_TO_HEAD_POINTS,
                                                Metric.HEAD_TO_HEAD_SCORE_DIFFERENCE))
                                .groups())
                .containsExactly(List.of(B), List.of(A), List.of(C));
    }

    @Test
    void usesForfeitPointsAndTreatsPositiveOverZeroAsInfinite() {
        var config = config(2, 1, 1, MissingPolicy.PLAYED_ONLY, false, Metric.SCORE_RATIO);
        var forfeited =
                new OfficialMatch(
                        A,
                        B,
                        new MatchResultDtos.Score(
                                MatchResultDtos.Decision.FORFEIT_AWAY, null, 20, 0, null),
                        0,
                        0);
        var ranking = calculator.calculate(entries(A, B, C), List.of(forfeited), config);
        assertThat(ranking.groups()).containsExactly(List.of(A), List.of(B, C));
        assertThat(ranking.totals().get(B).row(new EntryResponse(B, "B", true), 2).points())
                .isEqualTo("0");
    }

    @Test
    void repeatedGamesBetweenTheSameTeamsDoNotFillOtherHeadToHeadPairings() {
        var rules = config(3, 1, 0, MissingPolicy.REQUIRE_COMPLETE, false, Metric.HEAD_TO_HEAD_POINTS);
        var results = List.of(match(A, B, 2, 0), match(B, A, 3, 0), match(A, B, 4, 0));
        var ranking = calculator.calculate(entries(A, B, C), results, rules);
        assertThat(ranking.groups()).containsExactly(List.of(A, B, C));
        assertThat(ranking.steps()).singleElement()
                .satisfies(step -> assertThat(step.evaluation()).isEqualTo(Evaluation.SKIPPED_INCOMPLETE));
    }

    @Test
    void ascendingRatioRanksFiniteResultsBeforeTeamsThatNeverConceded() {
        var ordinary = config(3, 1, 0, MissingPolicy.PLAYED_ONLY, false, Metric.SCORE_RATIO);
        var ascending = new Configuration(
                MissingPolicy.PLAYED_ONLY, 1, false, ordinary.pointRules(), ordinary.forfeitRules(),
                List.of(new RankingCriterion(1, Metric.SCORE_RATIO, Direction.ASC)));
        var ranking = calculator.calculate(
                entries(A, B, C, D), List.of(match(A, B, 2, 0), match(C, B, 1, 1)), ascending);
        assertThat(ranking.groups()).containsExactly(List.of(D), List.of(B), List.of(C), List.of(A));
    }

    private static Configuration config(
            int win, int draw, int loss, MissingPolicy policy, boolean restart, Metric... metrics) {
        return new Configuration(
                policy,
                1,
                restart,
                List.of(rule(Outcome.WIN, win), rule(Outcome.DRAW, draw), rule(Outcome.LOSS, loss)),
                List.of(new ForfeitRule(Decision.FORFEIT_AWAY, 20, 0, 2, 0)),
                IntStream.range(0, metrics.length)
                        .mapToObj(i -> new RankingCriterion(i + 1, metrics[i], Direction.DESC))
                        .toList());
    }

    private static PointRule rule(Outcome outcome, int points) {
        return new PointRule(outcome, Ending.REGULATION, null, null, null, null, points);
    }

    private static OfficialMatch match(UUID home, UUID away, int scored, int conceded) {
        return new OfficialMatch(
                home,
                away,
                new MatchResultDtos.Score(
                        MatchResultDtos.Decision.REGULAR,
                        Ending.REGULATION,
                        scored,
                        conceded,
                        null),
                0,
                0);
    }

    private static List<EntryResponse> entries(UUID... ids) {
        return java.util.Arrays.stream(ids)
                .map(id -> new EntryResponse(id, id.toString(), true))
                .toList();
    }
}
