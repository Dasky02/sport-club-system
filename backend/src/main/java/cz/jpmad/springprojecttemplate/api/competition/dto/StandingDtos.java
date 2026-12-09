package cz.jpmad.springprojecttemplate.api.competition.dto;

import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.*;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Status;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.Score;
import jakarta.validation.constraints.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class StandingDtos {
    private StandingDtos() {}

    public record CompetitionMatch(
            UUID eventId,
            String title,
            OffsetDateTime startsAt,
            Status status,
            String homeName,
            String awayName,
            Score score) {}

    public record OfficialMatch(
            UUID home, UUID away, Score score, long homeParts, long awayParts) {}

    public record Row(
            UUID teamSeasonId,
            String displayName,
            int rank,
            int played,
            int wins,
            int draws,
            int losses,
            String points,
            String scoreFor,
            String scoreAgainst) {}

    public enum Evaluation {
        SPLIT,
        SKIPPED_INCOMPLETE
    }

    public record Step(Metric metric, Evaluation evaluation, List<UUID> teams) {}

    public record Tie(List<UUID> teams, UUID decisionId) {}

    public record Standings(
            UUID id,
            String competitionName,
            String seasonName,
            String resultsRevision,
            List<RankingCriterion> criteria,
            MissingPolicy headToHeadMissingPolicy,
            int headToHeadMeetingsPerPair,
            boolean restartHeadToHeadOnSubgroup,
            boolean canDecide,
            List<Row> rows,
            List<Tie> ties,
            List<Step> steps) {}

    public record TeamCompetition(UUID id, String competitionName) {}

    public record Decide(
            @NotNull @Pattern(regexp = "0|[1-9][0-9]{0,18}") String resultsRevision,
            UUID supersedesDecisionId,
            @NotBlank @Size(max = 500) String reason,
            @NotNull @Size(min = 2) List<@NotNull UUID> teamSeasonIds) {}

    public record TieDecision(
            UUID id,
            String resultsRevision,
            UUID supersedesDecisionId,
            String reason,
            OffsetDateTime decidedAt,
            List<UUID> teamSeasonIds) {}
}
