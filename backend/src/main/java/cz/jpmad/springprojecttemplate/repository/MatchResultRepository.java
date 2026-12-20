package cz.jpmad.springprojecttemplate.repository;

import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.Ending;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.*;
import cz.jpmad.springprojecttemplate.api.statistic.StatisticDtos.Recorded;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;
import java.util.stream.IntStream;

@Repository
@RequiredArgsConstructor
public class MatchResultRepository {
    private final NamedParameterJdbcTemplate jdbc;
    private final StatisticRepository statistics;

    public record Match(
            UUID eventId,
            String version,
            UUID formatId,
            UUID competitionId,
            UUID activeRevisionId) {}

    private static final RowMapper<Revision> REVISION =
            (row, index) -> {
                return new Revision(
                        uuid(row, "id"),
                        row.getInt("revision"),
                        Status.valueOf(row.getString("status")),
                        uuid(row, "supersedes_revision_id"),
                        readScore(row),
                        List.of(),
                        row.getObject("created_at", OffsetDateTime.class),
                        row.getObject("confirmed_at", OffsetDateTime.class),
                        row.getString("correction_reason"),
                        List.of());
            };

    static Score readScore(ResultSet row) throws SQLException {
        String decision = row.getString("decision");
        String ending = row.getString("ending");
        return decision == null
                ? null
                : new Score(
                        Decision.valueOf(decision),
                        ending == null ? null : Ending.valueOf(ending),
                        row.getInt("home_score"),
                        row.getInt("away_score"),
                        row.getObject("shootout_winner_home", Boolean.class));
    }

    public Match match(UUID eventId) {
        return jdbc
                .query(
                        "SELECT * FROM matches WHERE event_id=:event",
                        event(eventId),
                        (row, i) ->
                                new Match(
                                        eventId,
                                        row.getString("version"),
                                        uuid(row, "match_format_id"),
                                        uuid(row, "competition_season_id"),
                                        uuid(row, "active_result_revision_id")))
                .stream()
                .findFirst()
                .orElseThrow(NoSuchElementException::new);
    }

    public Revision latestFinal(UUID eventId) {
        return first("status<>'DRAFT' ORDER BY revision DESC LIMIT 1", event(eventId));
    }

    public Revision draft(UUID eventId) {
        return first("status='DRAFT'", event(eventId));
    }

    private Revision first(String criterion, MapSqlParameterSource parameters) {
        return jdbc
                .query(
                        "SELECT * FROM match_result_revisions WHERE event_id=:event AND "
                                + criterion,
                        parameters,
                        REVISION)
                .stream()
                .findFirst()
                .orElse(null);
    }

    public Revision active(Match match, boolean staff) {
        if (match.activeRevisionId() == null) {
            return null;
        }
        return complete(
                first("id=:id", event(match.eventId()).addValue("id", match.activeRevisionId())),
                staff);
    }

    public Revision complete(Revision revision, boolean staff) {
        if (revision == null) {
            return null;
        }
        var ids = List.of(revision.id());
        return detail(revision, parts(ids), staff ? statistics.recorded(ids) : Map.of(), staff);
    }

    public Page<Revision> history(UUID eventId, boolean staff, int page, int size) {
        var parameters = event(eventId);
        String where = " FROM match_result_revisions WHERE event_id=:event AND status<>'DRAFT'";
        long total = jdbc.queryForObject("SELECT count(*)" + where, parameters, Long.class);
        var rows =
                jdbc.query(
                        "SELECT *" + where + " ORDER BY revision DESC LIMIT :size OFFSET :offset",
                        parameters.addValue("size", size).addValue("offset", (long) page * size),
                        REVISION);
        var ids = rows.stream().map(Revision::id).toList();
        var parts = parts(ids);
        var values = staff ? statistics.recorded(ids) : Map.<UUID, List<Recorded>>of();
        return new Page<>(
                rows.stream().map(row -> detail(row, parts, values, staff)).toList(),
                page,
                size,
                total);
    }

    private Map<UUID, List<Part>> parts(List<UUID> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<UUID, List<Part>> result = new HashMap<>();
        jdbc.query(
                """
                SELECT * FROM match_periods WHERE result_revision_id IN (:ids)
                ORDER BY result_revision_id,period_number
                """,
                new MapSqlParameterSource("ids", ids),
                (row) -> {
                    result.computeIfAbsent(
                                    uuid(row, "result_revision_id"), key -> new ArrayList<>())
                            .add(
                                    new Part(
                                            Ending.valueOf(row.getString("phase")),
                                            row.getInt("home_score"),
                                            row.getInt("away_score")));
                });
        return result;
    }

    private Revision detail(
            Revision row,
            Map<UUID, List<Part>> parts,
            Map<UUID, List<Recorded>> values,
            boolean staff) {
        return new Revision(
                row.id(),
                row.revision(),
                row.status(),
                row.supersedesRevisionId(),
                row.score(),
                parts.getOrDefault(row.id(), List.of()),
                row.createdAt(),
                row.finalizedAt(),
                staff ? row.correctionReason() : null,
                values.getOrDefault(row.id(), List.of()));
    }

    public void saveDraft(
            UUID eventId,
            UUID id,
            Revision draft,
            Revision base,
            UUID actor,
            OffsetDateTime now,
            String reason,
            Score score,
            List<Part> parts,
            String rules) {
        var params =
                event(eventId)
                        .addValue("id", id)
                        .addValue("reason", reason)
                        .addValue("decision", score.decision().name())
                        .addValue("ending", score.ending() == null ? null : score.ending().name())
                        .addValue("home", score.homeScore())
                        .addValue("away", score.awayScore())
                        .addValue("winner", score.shootoutWinnerHome())
                        .addValue("rules", rules);
        if (draft == null) {
            jdbc.update(
                    """
                    INSERT INTO match_result_revisions(id,event_id,revision,supersedes_revision_id,created_by,created_at,
                        correction_reason,decision,ending,home_score,away_score,shootout_winner_home,draft_rules)
                    VALUES(:id,:event,:number,:base,:actor,:now,:reason,:decision,:ending,:home,:away,:winner,CAST(:rules AS jsonb))
                    """,
                    params.addValue("number", nextNumber(base))
                            .addValue("base", base == null ? null : base.id())
                            .addValue("actor", actor)
                            .addValue("now", now));
        } else {
            deleteParts(id);
            jdbc.update(
                    """
                    UPDATE match_result_revisions SET correction_reason=:reason,decision=:decision,ending=:ending,
                        home_score=:home,away_score=:away,shootout_winner_home=:winner,
                        draft_rules=CAST(:rules AS jsonb) WHERE id=:id
                    """,
                    params);
        }
        if (!parts.isEmpty()) {
            jdbc.batchUpdate(
                    """
                    INSERT INTO match_periods(result_revision_id,period_number,phase,home_score,away_score)
                    VALUES(:id,:number,:phase,:home,:away)
                    """,
                    IntStream.range(0, parts.size())
                            .mapToObj(
                                    i ->
                                            new MapSqlParameterSource("id", id)
                                                    .addValue("number", i + 1)
                                                    .addValue("phase", parts.get(i).phase().name())
                                                    .addValue("home", parts.get(i).homeScore())
                                                    .addValue("away", parts.get(i).awayScore()))
                            .toArray(MapSqlParameterSource[]::new));
        }
    }

    public boolean draftMatchesRules(UUID id, String rules) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT draft_rules=CAST(:rules AS jsonb) FROM match_result_revisions WHERE id=:id",
                new MapSqlParameterSource("id", id).addValue("rules", rules), Boolean.class));
    }

    public void discardDraft(UUID id) {
        statistics.clear(id);
        jdbc.update(
                "DELETE FROM match_result_players WHERE result_revision_id=:id",
                new MapSqlParameterSource("id", id));
        deleteParts(id);
        jdbc.update(
                "DELETE FROM match_result_revisions WHERE id=:id",
                new MapSqlParameterSource("id", id));
    }

    private void deleteParts(UUID id) {
        jdbc.update(
                "DELETE FROM match_periods WHERE result_revision_id=:id",
                new MapSqlParameterSource("id", id));
    }

    public List<AttendanceIssue> attendanceIssues(UUID eventId, LocalDate day, boolean regular) {
        return jdbc.query(
                        """
                        WITH checks AS (
                            SELECT p.player_id,
                                (:regular AND p.attendance IS NULL AND
                                    (e.nomination_published_at IS NULL OR p.published_nomination='SELECTED')) AS missing_attendance,
                                (p.attendance IN ('PRESENT','LATE') AND p.played IS NULL) AS missing_played,
                                (p.attendance IS NOT NULL AND NOT EXISTS (
                                    SELECT 1 FROM player_team_memberships m WHERE m.player_id=p.player_id
                                      AND m.team_season_id=p.team_season_id AND m.valid_from<=:day
                                      AND (m.valid_to IS NULL OR m.valid_to>:day)
                                )) AS invalid_membership
                            FROM event_participants p JOIN events e ON e.id=p.event_id
                            WHERE p.event_id=:event AND p.withdrawn_at IS NULL
                        )
                        SELECT * FROM checks WHERE missing_attendance OR missing_played OR invalid_membership
                        ORDER BY player_id
                        """,
                        event(eventId).addValue("day", day).addValue("regular", regular),
                        (row, index) -> new AttendanceIssue(
                                row.getObject("player_id", UUID.class),
                                row.getBoolean("missing_attendance"),
                                row.getBoolean("missing_played"),
                                row.getBoolean("invalid_membership")));
    }

    public boolean attendanceMatchesSnapshot(UUID eventId, UUID revisionId) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        """
                        WITH current_attendance AS (
                            SELECT player_id, team_season_id, attendance, COALESCE(played, false) AS played
                            FROM event_participants
                            WHERE event_id=:event AND withdrawn_at IS NULL AND attendance IS NOT NULL
                        ), confirmed_attendance AS (
                            SELECT player_id, team_season_id, attendance, played
                            FROM match_result_players
                            WHERE result_revision_id=:revision
                        )
                        SELECT NOT EXISTS (
                            SELECT 1 FROM current_attendance c
                            FULL JOIN confirmed_attendance r USING (player_id)
                            WHERE (c.team_season_id, c.attendance, c.played)
                                IS DISTINCT FROM (r.team_season_id, r.attendance, r.played)
                        )
                        """,
                        event(eventId).addValue("revision", revisionId),
                        Boolean.class));
    }

    public void replaceSnapshot(UUID eventId, UUID id) {
        var params = event(eventId).addValue("id", id);
        jdbc.update(
                """
                DELETE FROM match_result_players snapshot
                WHERE snapshot.result_revision_id=:id AND NOT EXISTS (
                    SELECT 1 FROM event_participants participant
                    WHERE participant.event_id=:event AND participant.player_id=snapshot.player_id
                        AND participant.withdrawn_at IS NULL AND participant.attendance IS NOT NULL
                )
                """,
                params);
        jdbc.update(
                """
                INSERT INTO match_result_players(result_revision_id,event_id,player_id,team_season_id,attendance,played)
                SELECT :id,event_id,player_id,team_season_id,attendance,COALESCE(played,false)
                FROM event_participants WHERE event_id=:event AND withdrawn_at IS NULL AND attendance IS NOT NULL
                ON CONFLICT (result_revision_id,player_id) DO UPDATE
                SET team_season_id=EXCLUDED.team_season_id,attendance=EXCLUDED.attendance,played=EXCLUDED.played
                """,
                params);
    }

    public void confirm(UUID id, UUID actor, OffsetDateTime now) {
        jdbc.update(
                """
                UPDATE match_result_revisions SET status='CONFIRMED',confirmed_by=:actor,confirmed_at=:now,
                    draft_rules=NULL WHERE id=:id
                """,
                new MapSqlParameterSource("id", id).addValue("actor", actor).addValue("now", now));
    }

    public void annul(
            UUID eventId, UUID id, Revision base, UUID actor, OffsetDateTime now, String reason) {
        jdbc.update(
                """
                INSERT INTO match_result_revisions(id,event_id,revision,status,supersedes_revision_id,created_by,created_at,
                    confirmed_by,confirmed_at,correction_reason)
                VALUES(:id,:event,:number,'ANNULLED',:base,:actor,:now,:actor,:now,:reason)
                """,
                event(eventId)
                        .addValue("id", id)
                        .addValue("base", base.id())
                        .addValue("number", nextNumber(base))
                        .addValue("actor", actor)
                        .addValue("now", now)
                        .addValue("reason", reason));
    }

    public void bump(Match match) {
        jdbc.update(
                "UPDATE matches SET version=version+1 WHERE event_id=:event",
                event(match.eventId()));
    }

    public void setActive(Match match, UUID resultId) {
        jdbc.update(
                "UPDATE matches SET active_result_revision_id=:id,version=version+1 WHERE"
                    + " event_id=:event",
                event(match.eventId()).addValue("id", resultId));
        advanceCompetitionResults(match.competitionId());
    }

    public void advanceCompetitionResults(UUID competitionSeasonId) {
        if (competitionSeasonId != null) {
            jdbc.update(
                    "UPDATE competition_seasons SET results_revision=results_revision+1 WHERE"
                        + " id=:id",
                    new MapSqlParameterSource("id", competitionSeasonId));
        }
    }

    public void lockConfiguration(Match match, OffsetDateTime now) {
        jdbc.update(
                "UPDATE match_formats SET locked_at=:now,version=version+1 WHERE id=:id AND"
                    + " locked_at IS NULL",
                new MapSqlParameterSource("id", match.formatId()).addValue("now", now));
        if (match.competitionId() != null) {
            jdbc.update(
                    "UPDATE competition_seasons SET locked_at=:now,version=version+1 WHERE id=:id"
                        + " AND locked_at IS NULL",
                    new MapSqlParameterSource("id", match.competitionId()).addValue("now", now));
        }
    }

    private static int nextNumber(Revision base) {
        return base == null ? 1 : Math.incrementExact(base.revision());
    }

    private static MapSqlParameterSource event(UUID id) {
        return new MapSqlParameterSource("event", id);
    }

    private static UUID uuid(ResultSet row, String column) throws SQLException {
        return row.getObject(column, UUID.class);
    }
}
