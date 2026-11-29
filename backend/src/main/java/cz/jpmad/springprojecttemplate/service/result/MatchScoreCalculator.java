package cz.jpmad.springprojecttemplate.service.result;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos;
import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.Ending;
import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.Outcome;
import cz.jpmad.springprojecttemplate.api.competition.dto.MatchFormatDtos.Configuration;
import cz.jpmad.springprojecttemplate.api.competition.dto.MatchFormatDtos.ScoreMode;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.*;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Objects;

@Component
public class MatchScoreCalculator {
    public Score calculate(ResultInput input, Configuration format, CompetitionDtos.Configuration competition) {
        if (input.decision() != Decision.REGULAR) {
            return forfeit(input, format, competition);
        }
        Ending ending = input.ending();
        if (ending == null || ending == Ending.OVERTIME && !format.allowOvertime()
                || ending == Ending.SHOOTOUT && !format.allowShootout()) {
            throw invalid("ending", "Formát nepovoluje zadaný způsob ukončení.");
        }
        Score score;
        if (input.parts().isEmpty()) {
            score = directScore(input, format);
        } else {
            if (input.homeScore() != null || input.awayScore() != null || input.shootoutWinnerHome() != null) {
                throw invalid("parts", "Skóre i vítěze nájezdů určuje rozpis částí.");
            }
            if (input.parts().get(input.parts().size() - 1).phase() != ending) {
                throw invalid("ending", "Ukončení musí odpovídat poslední části zápasu.");
            }
            score = format.scoreMode() == ScoreMode.WON_PARTS
                    ? wonParts(input.parts(), format.winsRequired()) : sumParts(input.parts(), format, ending);
        }
        if (score.shootoutWinnerHome() == null && score.homeScore() == score.awayScore() && !format.allowDraw()) {
            throw invalid("homeScore", "Formát nepovoluje remízu.");
        }
        if (competition != null) {
            validatePoints(score, competition.pointRules());
        }
        return score;
    }

    private Score directScore(ResultInput input, Configuration format) {
        if (format.periodsRequired() || format.scoreMode() == ScoreMode.WON_PARTS) {
            throw invalid("parts", "Formát vyžaduje vyplnění částí zápasu.");
        }
        if (input.homeScore() == null || input.awayScore() == null) {
            throw invalid("homeScore", "Vyplňte skóre obou týmů.");
        }
        Boolean winner = input.shootoutWinnerHome();
        if ((input.ending() == Ending.SHOOTOUT) != (winner != null)) {
            throw invalid("shootoutWinnerHome", "Vítěze vyberte pouze u nájezdů.");
        }
        long difference = (long) input.homeScore() - input.awayScore();
        if (winner != null && difference != (winner ? 1L : -1L) * format.shootoutWinnerBonus()) {
            throw invalid("homeScore", "Skóre po nájezdech musí odpovídat remíze a bonusu vítěze.");
        }
        return new Score(Decision.REGULAR, input.ending(), input.homeScore(), input.awayScore(), winner);
    }

    private Score wonParts(List<Part> parts, int winsRequired) {
        int home = 0;
        int away = 0;
        for (Part part : parts) {
            if (part.phase() != Ending.REGULATION || part.homeScore().equals(part.awayScore())
                    || home == winsRequired || away == winsRequired) {
                throw invalid("parts", "Části musí mít vítěze a skončit rozhodující částí.");
            }
            if (part.homeScore() > part.awayScore()) home++;
            else away++;
        }
        if (home != winsRequired && away != winsRequired) {
            throw invalid("parts", "Žádný tým nedosáhl potřebného počtu vyhraných částí.");
        }
        return new Score(Decision.REGULAR, Ending.REGULATION, home, away, null);
    }

    private Score sumParts(List<Part> parts, Configuration format, Ending ending) {
        long home = 0;
        long away = 0;
        int regulation = 0;
        Ending previous = Ending.REGULATION;
        Boolean shootoutWinnerHome = null;
        for (Part part : parts) {
            Ending phase = part.phase();
            if (phase.ordinal() < previous.ordinal() || previous == Ending.SHOOTOUT
                    || phase != Ending.REGULATION && (regulation == 0 || home != away)) {
                throw invalid("parts", "Části musejí následovat v pořadí, prodloužení a nájezdy vyžadují remízu.");
            }
            switch (phase) {
                case REGULATION -> {
                    regulation++;
                    home += part.homeScore();
                    away += part.awayScore();
                }
                case OVERTIME -> {
                    if (!format.allowOvertime()) throw invalid("parts", "Formát nepovoluje prodloužení.");
                    home += part.homeScore();
                    away += part.awayScore();
                }
                case SHOOTOUT -> {
                    if (part.homeScore().equals(part.awayScore())) throw invalid("parts", "Nájezdy musí mít vítěze.");
                    shootoutWinnerHome = part.homeScore() > part.awayScore();
                    if (shootoutWinnerHome) home += format.shootoutWinnerBonus();
                    else away += format.shootoutWinnerBonus();
                }
            }
            previous = phase;
        }
        if (format.regulationPeriodCount() != null && regulation != format.regulationPeriodCount()) {
            throw invalid("parts", "Počet základních částí musí odpovídat formátu.");
        }
        if (home > Integer.MAX_VALUE || away > Integer.MAX_VALUE) {
            throw invalid("parts", "Součet skóre překračuje povolený rozsah.");
        }
        return new Score(Decision.REGULAR, ending, (int) home, (int) away, shootoutWinnerHome);
    }

    private Score forfeit(ResultInput input, Configuration format, CompetitionDtos.Configuration competition) {
        if (input.ending() != null || input.homeScore() != null || input.awayScore() != null
                || input.shootoutWinnerHome() != null || !input.parts().isEmpty()) {
            throw invalid("decision", "Kontumace odvozuje skóre z pravidel bez způsobu ukončení nebo částí.");
        }
        boolean homeLoses = input.decision() == Decision.FORFEIT_HOME;
        if (competition == null) {
            int loser = format.friendlyForfeitLoserScore();
            int winner = format.friendlyForfeitWinnerScore();
            return new Score(input.decision(), null, homeLoses ? loser : winner, homeLoses ? winner : loser, null);
        }
        var rule = competition.forfeitRules().stream().filter(value -> value.decision().name().equals(input.decision().name()))
                .findFirst().orElseThrow(() -> invalid("decision", "Ročník neobsahuje tuto kontumaci."));
        return new Score(input.decision(), null, rule.homeScore(), rule.awayScore(), null);
    }

    private void validatePoints(Score score, List<CompetitionDtos.PointRule> rules) {
        int order = score.shootoutWinnerHome() == null ? Integer.compare(score.homeScore(), score.awayScore())
                : Boolean.TRUE.equals(score.shootoutWinnerHome()) ? 1 : -1;
        Outcome home = order > 0 ? Outcome.WIN : order < 0 ? Outcome.LOSS : Outcome.DRAW;
        Outcome away = order < 0 ? Outcome.WIN : order > 0 ? Outcome.LOSS : Outcome.DRAW;
        if (matching(rules, score.ending(), home, score.homeScore(), score.awayScore()) != 1
                || matching(rules, score.ending(), away, score.awayScore(), score.homeScore()) != 1) {
            throw invalid("ending", "Bodování ročníku musí jednoznačně pokrýt výsledek obou týmů.");
        }
    }

    private long matching(List<CompetitionDtos.PointRule> rules, Ending ending, Outcome outcome, int own, int opponent) {
        return rules.stream().filter(rule -> rule.ending() == ending && rule.outcome() == outcome
                && own >= Objects.requireNonNullElse(rule.ownScoreMin(), 0)
                && own <= Objects.requireNonNullElse(rule.ownScoreMax(), Integer.MAX_VALUE)
                && opponent >= Objects.requireNonNullElse(rule.opponentScoreMin(), 0)
                && opponent <= Objects.requireNonNullElse(rule.opponentScoreMax(), Integer.MAX_VALUE)).count();
    }

    private static ApiException invalid(String field, String message) {
        return ApiException.invalidField("result." + field, message);
    }
}
