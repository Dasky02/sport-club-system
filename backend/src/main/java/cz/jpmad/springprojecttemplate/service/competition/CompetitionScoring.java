package cz.jpmad.springprojecttemplate.service.competition;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.*;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.Score;

import java.util.List;
import java.util.Objects;

/** One interpretation of the configured points and outcomes for confirmation and standings. */
public final class CompetitionScoring {
    private CompetitionScoring() { }

    public record Points(int home, int away, int order) { }

    public static ForfeitRule forfeit(Configuration config, MatchResultDtos.Decision decision) {
        return config.forfeitRules().stream().filter(rule -> rule.decision().name().equals(decision.name())).findFirst()
                .orElseThrow(() -> ApiException.invalidField("result.decision", "Ročník neobsahuje tuto kontumaci."));
    }

    public static Points points(Score score, Configuration config) {
        if (score.decision() != MatchResultDtos.Decision.REGULAR) {
            ForfeitRule rule = forfeit(config, score.decision());
            return new Points(rule.homePoints(), rule.awayPoints(), Integer.compare(rule.homeScore(), rule.awayScore()));
        }
        int order = score.shootoutWinnerHome() == null ? Integer.compare(score.homeScore(), score.awayScore())
                : score.shootoutWinnerHome() ? 1 : -1;
        return new Points(
                pointsFor(config.pointRules(), score.ending(), outcome(order), score.homeScore(), score.awayScore()),
                pointsFor(config.pointRules(), score.ending(), outcome(-order), score.awayScore(), score.homeScore()),
                order);
    }

    private static Outcome outcome(int order) {
        return order > 0 ? Outcome.WIN : order < 0 ? Outcome.LOSS : Outcome.DRAW;
    }

    private static int pointsFor(List<PointRule> rules, Ending ending, Outcome outcome, int own, int opponent) {
        var matches = rules.stream().filter(rule -> rule.ending() == ending && rule.outcome() == outcome
                && own >= Objects.requireNonNullElse(rule.ownScoreMin(), 0)
                && own <= Objects.requireNonNullElse(rule.ownScoreMax(), Integer.MAX_VALUE)
                && opponent >= Objects.requireNonNullElse(rule.opponentScoreMin(), 0)
                && opponent <= Objects.requireNonNullElse(rule.opponentScoreMax(), Integer.MAX_VALUE)).toList();
        if (matches.size() != 1) {
            throw ApiException.invalidField("result.ending", "Bodování ročníku musí jednoznačně pokrýt výsledek obou týmů.");
        }
        return matches.get(0).points();
    }
}
