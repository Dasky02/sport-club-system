package cz.jpmad.springprojecttemplate.repository;

import cz.jpmad.springprojecttemplate.api.conversation.ConversationDtos.*;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

@Repository
@org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization
@RequiredArgsConstructor
public class ConversationRepository {
    private final NamedParameterJdbcTemplate jdbc;

    private static final String TEAMS =
            """
            FROM team_seasons ts JOIN seasons s ON s.id=ts.season_id
            """;
    private static final String TEAM_SELECT =
            "SELECT ts.id AS team_id, ts.display_name AS team_name, s.name AS season_name ";
    private static final String TEAM_OPEN = "NOT s.archived AND :today < s.ends_on";
    private static final String ALLOWED_CONVERSATIONS =
            """
            FROM conversation_participants p JOIN conversations c ON c.id=p.conversation_id
            JOIN team_seasons ts ON ts.id=c.team_season_id JOIN seasons s ON s.id=ts.season_id
            WHERE p.user_id=:actor AND p.left_at IS NULL
                AND p8_team_access(p.user_id,c.team_season_id,:today,p.context_checked_on)
            """;
    private static final String UNREAD =
            """
            m.author_id<>:actor AND NOT EXISTS (
                SELECT 1 FROM message_reads mr WHERE mr.user_id=:actor AND mr.message_id=m.id
            )
            """;
    private static final String UNREAD_COUNT =
            """
            (SELECT count(*) FROM messages m
                JOIN users author ON author.id=m.author_id
                JOIN persons author_person ON author_person.id=author.person_id
                WHERE m.conversation_id=c.id AND m.sent_at>=p.joined_at AND (%s))
            """.formatted(UNREAD);
    private static final String CONVERSATION_SELECT =
            TEAM_SELECT
                    + """
                             , c.id, c.roster_title,
                            CASE WHEN c.roster_title THEN (
                                SELECT CASE count(*)
                                    WHEN 0 THEN 'Konverzace bez dalších účastníků'
                                    WHEN 1 THEN max(person.first_name || ' ' || person.last_name)
                                    ELSE 'Skupinová konverzace' END
                                FROM conversation_participants other
                                JOIN users u ON u.id=other.user_id JOIN persons person ON person.id=u.person_id
                                WHERE other.conversation_id=c.id AND other.user_id<>:actor AND other.left_at IS NULL
                                  AND p8_team_access(u.id,c.team_season_id,:today,other.context_checked_on)
                            ) ELSE c.title END AS title,c.created_by,c.created_at, (s.archived OR :today>=s.ends_on) AS read_only,
                            """ + UNREAD_COUNT + " AS unread_count ";
    private static final String CANDIDATES =
            """
            FROM users u JOIN persons person ON person.id=u.person_id
            WHERE u.id<>:actor AND p8_team_access(u.id,:team,:today,:today)
            """;
    private static final String CANDIDATE_SELECT =
            "SELECT u.id, person.first_name || ' ' || person.last_name AS display_name ";
    private static final String MESSAGES =
            """
            FROM messages m JOIN users u ON u.id=m.author_id JOIN persons person ON person.id=u.person_id
            JOIN conversation_participants p ON p.conversation_id=m.conversation_id AND p.user_id=:actor
            WHERE m.conversation_id=:conversation AND m.sent_at>=p.joined_at
            """;
    private static final String CONVERSATION_ACTIVITY_ORDER =
            """
            COALESCE((SELECT m.sent_at FROM messages m
                WHERE m.conversation_id=c.id AND m.sent_at>=p.joined_at
                ORDER BY m.sent_at DESC LIMIT 1), c.created_at) DESC, c.id
            """;
    private static final RowMapper<Team> TEAM = (r, i) -> team(r);
    private final MessageCipher titles = new MessageCipher(MessageCipher.Field.TITLE);
    private final RowMapper<Conversation> CONVERSATION =
            (r, i) ->
                    new Conversation(
                            id(r, "id"),
                            r.getBoolean("roster_title") ? r.getString("title")
                                    : titles.decrypt(id(r, "id"), r.getString("title")),
                            team(r),
                            id(r, "created_by"),
                            time(r, "created_at"),
                            r.getBoolean("read_only"),
                            r.getLong("unread_count"));
    private static final RowMapper<Candidate> CANDIDATE =
            (r, i) -> new Candidate(id(r, "id"), r.getString("display_name"));
    private static final RowMapper<Participant> PARTICIPANT =
            (r, i) ->
                    new Participant(id(r, "id"), r.getString("display_name"), time(r, "joined_at"));
    private final MessageCipher cipher = new MessageCipher(MessageCipher.Field.MESSAGES);

    @jakarta.annotation.PostConstruct
    void verifyMessageKey() {
        cipher.verify(jdbc.getJdbcTemplate());
        titles.verify(jdbc.getJdbcTemplate());
    }

    private final RowMapper<Message> MESSAGE =
            (r, i) ->
                    new Message(
                            id(r, "id"),
                            id(r, "author_id"),
                            r.getString("author_name"),
                            time(r, "sent_at"),
                            cipher.decrypt(id(r, "id"), r.getString("body")),
                            r.getBoolean("unread"));

    public Page<Team> teams(UUID actor, LocalDate today, int page, int size) {
        return page(
                TEAM_SELECT,
                TEAMS + " WHERE " + TEAM_OPEN + " AND p8_team_access(:actor,ts.id,:today,:today)",
                "ts.display_name,s.name,ts.id",
                scope(actor, today),
                TEAM,
                page,
                size);
    }

    public boolean teamEligible(UUID actor, UUID team, LocalDate today) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "SELECT p8_team_access(:actor,:team,:today,:today)",
                        scope(actor, today).addValue("team", team),
                        Boolean.class));
    }

    public boolean teamOpen(UUID team, LocalDate today) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "SELECT EXISTS (SELECT 1 "
                                + TEAMS
                                + " WHERE ts.id=:team AND "
                                + TEAM_OPEN
                                + ")",
                        new MapSqlParameterSource("team", team).addValue("today", today),
                        Boolean.class));
    }

    public Page<Conversation> list(UUID actor, LocalDate today, int page, int size) {
        return page(
                CONVERSATION_SELECT,
                ALLOWED_CONVERSATIONS,
                CONVERSATION_ACTIVITY_ORDER,
                scope(actor, today),
                CONVERSATION,
                page,
                size);
    }

    public Conversation accessible(UUID actor, UUID conversation, LocalDate today) {
        return jdbc
                .query(
                        CONVERSATION_SELECT + ALLOWED_CONVERSATIONS + " AND c.id=:conversation",
                        scope(actor, today).addValue("conversation", conversation),
                        CONVERSATION)
                .stream()
                .findFirst()
                .orElseThrow(NoSuchElementException::new);
    }

    public List<Participant> participants(UUID conversation, LocalDate today) {
        return jdbc.query(
                """
                SELECT u.id, person.first_name || ' ' || person.last_name AS display_name, p.joined_at
                FROM conversation_participants p JOIN conversations c ON c.id=p.conversation_id
                JOIN users u ON u.id=p.user_id JOIN persons person ON person.id=u.person_id
                WHERE p.conversation_id=:conversation AND p.left_at IS NULL
                    AND p8_team_access(u.id,c.team_season_id,:today,p.context_checked_on)
                ORDER BY p.joined_at,display_name,u.id
                """,
                conversation(conversation).addValue("today", today),
                PARTICIPANT);
    }

    public Page<Candidate> candidates(
            UUID actor, UUID team, UUID existing, UUID playerId, LocalDate today, int page, int size) {
        String scope =
                existing == null
                        ? CANDIDATES
                        : CANDIDATES
                                + """
                                         AND NOT EXISTS (
                                             SELECT 1 FROM conversation_participants p
                                             WHERE p.conversation_id=:conversation AND p.user_id=u.id AND p.left_at IS NULL
                                               AND p8_team_access(p.user_id,:team,:today,p.context_checked_on)
                                         )
                                        """;
        if (playerId != null) {
            scope += """
                    AND EXISTS (
                        SELECT 1 FROM player_profiles pp
                        JOIN player_team_memberships m ON m.player_id=pp.id
                        WHERE pp.person_id=u.person_id AND pp.id=:player AND m.team_season_id=:team
                          AND m.valid_from<=:today AND (m.valid_to IS NULL OR m.valid_to>:today)
                    )
                    """;
        }
        return page(
                CANDIDATE_SELECT,
                scope,
                "person.last_name,person.first_name,u.id",
                scope(actor, today).addValue("team", team).addValue("conversation", existing).addValue("player", playerId),
                CANDIDATE,
                page,
                size);
    }

    public boolean eligibleInvitees(
            UUID actor, UUID team, Collection<UUID> invitees, LocalDate today) {
        return jdbc.queryForObject(
                        "SELECT count(*) " + CANDIDATES + " AND u.id IN (:invitees)",
                        scope(actor, today).addValue("team", team).addValue("invitees", invitees),
                        Long.class)
                == invitees.size();
    }

    public void create(UUID id, Create request, UUID actor, OffsetDateTime now, LocalDate today) {
        jdbc.update(
                """
                INSERT INTO conversations(id,title,team_season_id,created_by,created_at,roster_title)
                VALUES (:conversation,:title,:team,:actor,:now,:rosterTitle)
                """,
                conversation(id)
                        .addValue("title", titles.encrypt(id, request.title().strip()))
                        .addValue("rosterTitle", Boolean.TRUE.equals(request.rosterTitle()))
                        .addValue("team", request.teamSeasonId())
                        .addValue("actor", actor)
                        .addValue("now", now));
        join(id, actor, now, today);
        for (UUID participant : request.participantIds()) {
            join(id, participant, now, today);
        }
    }

    public boolean join(UUID id, UUID participant, OffsetDateTime now, LocalDate today) {
        return jdbc.update(
                        """
                        INSERT INTO conversation_participants AS participant(conversation_id,user_id,joined_at,context_checked_on)
                        VALUES (:conversation,:participant,greatest(:now,(SELECT max(sent_at) + interval '1 microsecond'
                            FROM messages WHERE conversation_id=:conversation)),:today)
                        ON CONFLICT (conversation_id,user_id) DO UPDATE
                        SET joined_at=greatest(excluded.joined_at, participant.left_at + interval '1 microsecond'),
                            left_at=NULL, context_checked_on=excluded.context_checked_on
                        WHERE participant.left_at IS NOT NULL
                        """,
                        conversation(id)
                                .addValue("participant", participant)
                                .addValue("now", now)
                                .addValue("today", today))
                == 1;
    }

    public boolean leave(UUID id, UUID participant, OffsetDateTime now, LocalDate today) {
        return jdbc.update(
                        """
                        UPDATE conversation_participants p SET left_at=greatest(:now,p.joined_at,(
                            SELECT max(m.sent_at) FROM messages m WHERE m.conversation_id=p.conversation_id AND m.author_id=p.user_id
                        ))
                        FROM conversations c WHERE c.id=p.conversation_id AND p.conversation_id=:conversation
                            AND p.user_id=:participant AND p.left_at IS NULL
                            AND p8_team_access(p.user_id,c.team_season_id,:today,p.context_checked_on)
                        """,
                        conversation(id)
                                .addValue("participant", participant)
                                .addValue("now", now)
                                .addValue("today", today))
                == 1;
    }

    public long unread(UUID actor, LocalDate today) {
        return jdbc.queryForObject(
                "SELECT coalesce(sum(" + UNREAD_COUNT + "),0) " + ALLOWED_CONVERSATIONS,
                scope(actor, today), Long.class);
    }

    public void read(UUID actor, UUID id, List<UUID> ids) {
        jdbc.update(
                "INSERT INTO message_reads(user_id,message_id) SELECT :actor,m.id "
                        + MESSAGES
                        + " AND m.id IN (:ids) AND m.author_id<>:actor ON CONFLICT DO NOTHING",
                conversation(id).addValue("actor", actor).addValue("ids", ids));
    }

    public Page<Message> messages(
            UUID actor, UUID conversation, LocalDate today, int page, int size, UUID before, UUID after) {
        var params = scope(actor, today).addValue("conversation", conversation);
        String selection = MESSAGES;
        if (before != null || after != null) {
            params.addValue("cursor", before != null ? before : after);
            var timestamp = jdbc.query("SELECT m.sent_at " + MESSAGES + " AND m.id=:cursor", params,
                    (row, index) -> time(row, "sent_at")).stream().findFirst().orElseThrow();
            params.addValue("cursorTime", timestamp);
            selection += " AND (m.sent_at,m.id) " + (before != null ? "<" : ">") + " (:cursorTime,:cursor)";
        }
        return page(
                "SELECT m.*,person.first_name || ' ' || person.last_name AS author_name, "
                        + UNREAD + " AS unread ",
                selection,
                after == null ? "m.sent_at DESC,m.id DESC" : "m.sent_at,m.id",
                params,
                MESSAGE,
                page,
                size);
    }

    public Optional<Message> sentMessage(UUID actor, UUID conversation, UUID message) {
        return jdbc.query(
                        "SELECT m.*,person.first_name || ' ' || person.last_name AS author_name, false AS unread "
                                + MESSAGES + " AND m.id=:id AND m.author_id=:actor",
                        conversation(conversation).addValue("actor", actor).addValue("id", message),
                        MESSAGE)
                .stream().findFirst();
    }

    public Optional<Message> send(UUID actor, UUID conversation, UUID message, String body, OffsetDateTime now) {
        return jdbc.query(
                """
                WITH written AS (
                    INSERT INTO messages(id,conversation_id,author_id,body,sent_at)
                    VALUES (:id,:conversation,:actor,:body,greatest(:now,
                        (SELECT max(joined_at) FROM conversation_participants WHERE conversation_id=:conversation),
                        (SELECT max(sent_at) + interval '1 microsecond' FROM messages WHERE conversation_id=:conversation)))
                    ON CONFLICT (id) DO NOTHING
                    RETURNING *
                )
                SELECT m.*, person.first_name || ' ' || person.last_name AS author_name, false AS unread
                FROM written m JOIN users u ON u.id=m.author_id JOIN persons person ON person.id=u.person_id
                """,
                conversation(conversation)
                        .addValue("actor", actor)
                        .addValue("body", cipher.encrypt(message, body))
                        .addValue("id", message)
                        .addValue("now", now),
                MESSAGE).stream().findFirst();
    }

    public void reconcile(OffsetDateTime now) {
        reconcileParticipant(now, null, null);
    }

    public void reconcileParticipant(OffsetDateTime now, UUID team, UUID user) {
        jdbc.query(
                "SELECT p8_reconcile_participants(:now,:team,:user,false)",
                new MapSqlParameterSource("now", now).addValue("team", team).addValue("user", user),
                rows -> {});
    }

    private <T> Page<T> page(
            String select,
            String from,
            String order,
            MapSqlParameterSource params,
            RowMapper<T> mapper,
            int page,
            int size) {
        long count = jdbc.queryForObject("SELECT count(*) " + from, params, Long.class);
        var items =
                jdbc.query(
                        select + from + " ORDER BY " + order + " LIMIT :limit OFFSET :offset",
                        params.addValue("limit", size).addValue("offset", (long) page * size),
                        mapper);
        return new Page<>(items, page, size, count);
    }

    private static Team team(ResultSet r) throws SQLException {
        return new Team(id(r, "team_id"), r.getString("team_name"), r.getString("season_name"));
    }

    private static UUID id(ResultSet r, String field) throws SQLException {
        return r.getObject(field, UUID.class);
    }

    private static OffsetDateTime time(ResultSet r, String field) throws SQLException {
        return r.getObject(field, OffsetDateTime.class);
    }

    private static MapSqlParameterSource conversation(UUID conversation) {
        return new MapSqlParameterSource("conversation", conversation);
    }

    private static MapSqlParameterSource scope(UUID actor, LocalDate today) {
        return new MapSqlParameterSource("actor", actor).addValue("today", today);
    }
}
