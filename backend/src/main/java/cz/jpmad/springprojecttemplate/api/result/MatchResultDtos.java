package cz.jpmad.springprojecttemplate.api.result;

import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.Ending;
import cz.jpmad.springprojecttemplate.api.competition.dto.MatchFormatDtos.Configuration;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.api.statistic.StatisticDtos.Input;
import cz.jpmad.springprojecttemplate.api.statistic.StatisticDtos;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class MatchResultDtos {
    private MatchResultDtos() {}

    public enum Decision {
        REGULAR,
        FORFEIT_HOME,
        FORFEIT_AWAY
    }

    public enum Status {
        DRAFT,
        CONFIRMED,
        ANNULLED
    }

    public record Part(
            @NotNull Ending phase,
            @NotNull @PositiveOrZero Integer homeScore,
            @NotNull @PositiveOrZero Integer awayScore) {}

    public record ResultInput(
            @NotNull Decision decision,
            Ending ending,
            @PositiveOrZero Integer homeScore,
            @PositiveOrZero Integer awayScore,
            Boolean shootoutWinnerHome,
            @NotNull List<@NotNull @Valid Part> parts) {}

    public record SaveDraft(
            @NotNull @Pattern(regexp = "0|[1-9][0-9]{0,18}") String matchVersion,
            UUID supersedesRevisionId,
            @Size(max = 500) String correctionReason,
            @NotNull @Valid ResultInput result,
            List<@NotNull @Valid Input> statistics) {}

    public record MatchVersion(
            @NotNull @Pattern(regexp = "0|[1-9][0-9]{0,18}") String matchVersion) {}

    public record Annul(
            @NotNull @Pattern(regexp = "0|[1-9][0-9]{0,18}") String matchVersion,
            @NotNull UUID supersedesRevisionId,
            @NotNull @Size(max = 500) String correctionReason) {}

    public record Score(
            Decision decision,
            Ending ending,
            int homeScore,
            int awayScore,
            Boolean shootoutWinnerHome) {}

    public record Revision(
            UUID id,
            int revision,
            Status status,
            UUID supersedesRevisionId,
            Score score,
            List<Part> parts,
            OffsetDateTime createdAt,
            OffsetDateTime finalizedAt,
            String correctionReason,
            List<StatisticDtos.Recorded> statistics) {}

    public record AttendanceIssue(UUID playerId, boolean missingAttendance, boolean missingPlayed, boolean invalidMembership) {}

    public record ResultHistory(
            String matchVersion,
            UUID latestFinalRevisionId,
            boolean canEdit,
            boolean canAnnul,
            boolean requiresCorrectionReason,
            Configuration format,
            Revision draft,
            Revision active,
            Page<Revision> history,
            StatisticDtos.DraftOptions statisticOptions,
            List<AttendanceIssue> attendanceIssues) {}
}
