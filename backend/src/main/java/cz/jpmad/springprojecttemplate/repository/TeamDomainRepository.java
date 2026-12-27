package cz.jpmad.springprojecttemplate.repository;

import cz.jpmad.springprojecttemplate.api.event.EventDtos.Status;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Type;
import cz.jpmad.springprojecttemplate.api.person.dto.PersonResponse;
import cz.jpmad.springprojecttemplate.api.team.dto.TeamDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;

/** Scope i počty jsou součástí SQL dotazu, nikoli filtrování již načtených osob. */
@Repository
@org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization
@RequiredArgsConstructor
public class TeamDomainRepository {
    private final NamedParameterJdbcTemplate jdbc;
    private final TeamQueries queries;

    private static final String OPEN_SEASON_EVENTS =
            " FROM events WHERE season_id=:id AND status IN ('DRAFT','PUBLISHED')";

    private static final String TS =
            "SELECT ts.id,ts.team_id,ts.season_id,t.sport_id,sp.name sport_name,t.name team_name,"
                + "ts.display_name,t.is_club_team,s.name season_name,s.starts_on,s.ends_on,s.archived"
                + " FROM team_seasons ts"
                + " JOIN teams t ON t.id=ts.team_id"
                + " JOIN sports sp ON sp.id=t.sport_id"
                + " JOIN seasons s ON s.id=ts.season_id";

    private static final String COACH_SCOPE =
            "EXISTS (SELECT 1 FROM coach_team_memberships cm"
                + " WHERE cm.team_season_id=ts.id"
                + " AND cm.coach_user_id=:actor"
                + " AND EXISTS (SELECT 1 FROM users cu WHERE cu.id=:actor AND cu.enabled AND cu.account_type='STANDARD')"
                + " AND cm.valid_from<=:today"
                + " AND COALESCE(cm.valid_to,s.ends_on)>:today)";

    private static final String PLAYER_SCOPE =
            "EXISTS (SELECT 1 FROM player_team_memberships pm"
                + " JOIN player_profiles pp ON pp.id=pm.player_id"
                + " WHERE pm.team_season_id=ts.id"
                + " AND pp.person_id=:person"
                + " AND pm.valid_from<=:today"
                + " AND COALESCE(pm.valid_to,s.ends_on)>:today)";

    private static final String PARENT_SCOPE =
            "EXISTS (SELECT 1 FROM guardian_links gl"
                + " JOIN player_team_memberships gm ON gm.player_id=gl.player_id"
                + " JOIN users gu ON gu.person_id=gl.guardian_person_id"
                + " WHERE gm.team_season_id=ts.id"
                + " AND gu.id=:actor"
                + " AND gu.person_id=:person"
                + " AND gu.enabled AND gu.account_type='STANDARD'"
                + " AND gl.revoked_at IS NULL"
                + " AND gm.valid_from<=:today"
                + " AND COALESCE(gm.valid_to,s.ends_on)>:today)";
    private static final RowMapper<SeasonResponse> SEASON =
            (r, n) ->
                    new SeasonResponse(
                            id(r, "id"),
                            r.getString("name"),
                            date(r, "starts_on"),
                            date(r, "ends_on"),
                            r.getBoolean("archived"));
    private static final RowMapper<TeamResponse> TEAM =
            (r, n) ->
                    new TeamResponse(
                            id(r, "id"),
                            id(r, "sport_id"),
                            r.getString("sport_name"),
                            r.getString("name"),
                            r.getBoolean("is_club_team"));
    private static final RowMapper<TeamSeasonResponse> TEAM_SEASON =
            (r, n) ->
                    new TeamSeasonResponse(
                            id(r, "id"),
                            id(r, "team_id"),
                            id(r, "season_id"),
                            id(r, "sport_id"),
                            r.getString("sport_name"),
                            r.getString("team_name"),
                            r.getString("display_name"),
                            r.getBoolean("is_club_team"),
                            r.getString("season_name"),
                            date(r, "starts_on"),
                            date(r, "ends_on"),
                            r.getBoolean("archived"));
    private final MessageCipher emails = new MessageCipher(MessageCipher.Field.EMAIL);
    private final MessageCipher phones = new MessageCipher(MessageCipher.Field.PHONE);
    @jakarta.annotation.PostConstruct
    void verifyContactKeys() {
        emails.verify(jdbc.getJdbcTemplate());
        phones.verify(jdbc.getJdbcTemplate());
    }

    private final RowMapper<PersonResponse> PERSON =
            (r, n) ->
                    new PersonResponse(
                            id(r, "id"),
                            r.getString("first_name"),
                            r.getString("last_name"),
                            date(r, "birth_date"),
                            emails.decrypt(id(r, "id"), r.getString("email")),
                            phones.decrypt(id(r, "id"), r.getString("phone")));

    private static final String PLAYER =
            "SELECT pp.id,p.id person_id,p.first_name,p.last_name,p.birth_date"
                + " FROM player_profiles pp"
                + " JOIN persons p ON p.id=pp.person_id";
    private static final RowMapper<PlayerResponse> PLAYER_ROW =
            (r, n) ->
                    new PlayerResponse(
                            id(r, "id"),
                            id(r, "person_id"),
                            r.getString("first_name"),
                            r.getString("last_name"),
                            date(r, "birth_date"));

    private static UUID id(ResultSet r, String field) throws SQLException {
        return r.getObject(field, UUID.class);
    }

    private static LocalDate date(ResultSet r, String field) throws SQLException {
        return r.getObject(field, LocalDate.class);
    }

    public MapSqlParameterSource params() {
        return new MapSqlParameterSource();
    }

    public Page<SeasonResponse> seasons(int page, int size) {
        return queries.page(
                "SELECT * FROM seasons", params(), "starts_on DESC,id", page, size, SEASON);
    }

    public SeasonResponse season(UUID id) {
        return queries.one(
                "SELECT * FROM seasons WHERE id=:id", params().addValue("id", id), SEASON);
    }

    public boolean seasonUsed(UUID id) {
        return queries.exists(
                """
                SELECT (SELECT count(*) FROM team_seasons WHERE season_id=:id)
                     + (SELECT count(*) FROM competition_seasons WHERE season_id=:id)
                     + (SELECT count(*) FROM events WHERE season_id=:id)
                     + (SELECT count(*) FROM fee_assessments WHERE season_id=:id)
                """,
                params().addValue("id", id));
    }

    public boolean seasonNameUsed(String name, UUID except) {
        return queries.exists(
                "SELECT count(*) FROM seasons WHERE name=:name AND id<>:id",
                params().addValue("name", name).addValue("id", except));
    }

    public void insertSeason(UUID id, String name, LocalDate from, LocalDate to) {
        jdbc.update(
                "INSERT INTO seasons(id,name,starts_on,ends_on) VALUES(:id,:name,:f,:t)",
                params().addValue("id", id)
                        .addValue("name", name)
                        .addValue("f", from)
                        .addValue("t", to));
    }

    public void updateSeason(UUID id, String name, LocalDate from, LocalDate to) {
        jdbc.update(
                "UPDATE seasons SET name=:name,starts_on=:f,ends_on=:t WHERE id=:id",
                params().addValue("id", id)
                        .addValue("name", name)
                        .addValue("f", from)
                        .addValue("t", to));
    }

    public Page<ArchiveBlocker> archiveBlockers(UUID id, int page, int size) {
        return queries.page(
                "SELECT id,title,type,status,starts_at" + OPEN_SEASON_EVENTS,
                params().addValue("id", id), "starts_at,id", page, size,
                (r, n) -> new ArchiveBlocker(
                        id(r, "id"), r.getString("title"), Type.valueOf(r.getString("type")),
                        Status.valueOf(r.getString("status")), r.getObject("starts_at", OffsetDateTime.class)));
    }

    public boolean hasArchiveBlockers(UUID id) {
        return queries.exists("SELECT count(*)" + OPEN_SEASON_EVENTS, params().addValue("id", id));
    }

    public void archiveSeason(UUID id) {
        jdbc.update("UPDATE seasons SET archived=TRUE WHERE id=:id", params().addValue("id", id));
    }

    public Page<TeamResponse> teams(UUID sport, int page, int size) {
        return queries.page(
                "SELECT t.*,sp.name sport_name FROM teams t JOIN sports sp ON sp.id=t.sport_id"
                        + (sport == null ? "" : " WHERE t.sport_id=:sport"),
                params().addValue("sport", sport),
                "t.name,t.id",
                page,
                size,
                TEAM);
    }

    public TeamResponse team(UUID id) {
        return queries.one(
                "SELECT t.*,sp.name sport_name FROM teams t JOIN sports sp ON sp.id=t.sport_id"
                    + " WHERE t.id=:id",
                params().addValue("id", id),
                TEAM);
    }

    public boolean teamUsed(UUID id) {
        return queries.exists(
                "SELECT count(*) FROM team_seasons WHERE team_id=:id", params().addValue("id", id));
    }

    public boolean sportActive(UUID id) {
        return jdbc
                .query(
                        "SELECT active FROM sports WHERE id=:id",
                        params().addValue("id", id),
                        (r, n) -> r.getBoolean("active"))
                .stream()
                .findFirst()
                .orElseThrow(NoSuchElementException::new);
    }

    public void insertTeam(UUID id, UUID sport, String name, boolean club) {
        jdbc.update(
                "INSERT INTO teams(id,sport_id,name,is_club_team) VALUES(:id,:sport,:name,:club)",
                params().addValue("id", id)
                        .addValue("sport", sport)
                        .addValue("name", name)
                        .addValue("club", club));
    }

    public void updateTeam(UUID id, UUID sport, String name, boolean club) {
        jdbc.update(
                "UPDATE teams SET sport_id=:sport,name=:name,is_club_team=:club WHERE id=:id",
                params().addValue("id", id)
                        .addValue("sport", sport)
                        .addValue("name", name)
                        .addValue("club", club));
    }

    public TeamSeasonResponse teamSeason(UUID id) {
        return queries.one(TS + " WHERE ts.id=:id", params().addValue("id", id), TEAM_SEASON);
    }

    public boolean pairUsed(UUID team, UUID season) {
        return queries.exists(
                "SELECT count(*) FROM team_seasons WHERE team_id=:team AND season_id=:season",
                params().addValue("team", team).addValue("season", season));
    }

    public void insertTeamSeason(UUID id, UUID team, UUID season, String name) {
        jdbc.update(
                "INSERT INTO team_seasons(id,team_id,season_id,display_name)"
                    + " VALUES(:id,:team,:season,:name)",
                params().addValue("id", id)
                        .addValue("team", team)
                        .addValue("season", season)
                        .addValue("name", name));
    }

    public void renameTeamSeason(UUID id, String name) {
        jdbc.update(
                "UPDATE team_seasons SET display_name=:name WHERE id=:id",
                params().addValue("id", id).addValue("name", name));
    }

    private MapSqlParameterSource scope(UUID actor, UUID person, LocalDate today) {
        return params().addValue("actor", actor)
                .addValue("person", person)
                .addValue("today", today);
    }

    public boolean hasTeams(UUID actor, UUID person, LocalDate today) {
        return queries.exists(
                "SELECT count(*) FROM ("
                        + TS
                        + " WHERE "
                        + COACH_SCOPE
                        + " OR "
                        + PLAYER_SCOPE
                        + " OR "
                        + PARENT_SCOPE
                        + ") q",
                scope(actor, person, today));
    }

    public boolean canReadTeam(UUID ts, UUID actor, UUID person, LocalDate today) {
        return queries.exists(
                "SELECT count(*) FROM ("
                        + TS
                        + " WHERE ts.id=:id AND ("
                        + COACH_SCOPE
                        + " OR "
                        + PLAYER_SCOPE
                        + " OR "
                        + PARENT_SCOPE
                        + ")) q",
                scope(actor, person, today).addValue("id", ts));
    }

    public Page<TeamSeasonResponse> teamSeasons(
            UUID actor,
            UUID person,
            LocalDate today,
            boolean admin,
            UUID season,
            UUID sport,
            int page,
            int size) {
        String where =
                " WHERE TRUE"
                        + (admin
                                ? ""
                                : " AND ("
                                        + COACH_SCOPE
                                        + " OR "
                                        + PLAYER_SCOPE
                                        + " OR "
                                        + PARENT_SCOPE
                                        + ")")
                        + (season == null ? "" : " AND ts.season_id=:season")
                        + (sport == null ? "" : " AND t.sport_id=:sport");
        return queries.page(
                TS + where,
                scope(actor, person, today).addValue("season", season).addValue("sport", sport),
                "s.starts_on DESC,ts.display_name,ts.id",
                page,
                size,
                TEAM_SEASON);
    }

    public List<UUID> currentTeamIds(UUID actor, UUID person, LocalDate today) {
        return jdbc.query(
                "SELECT q.id FROM ("
                        + TS
                        + " WHERE "
                        + COACH_SCOPE
                        + " OR "
                        + PLAYER_SCOPE
                        + " OR "
                        + PARENT_SCOPE
                        + ") q ORDER BY q.id",
                scope(actor, person, today),
                (r, n) -> id(r, "id"));
    }

    public List<UUID> currentCoachTeamIds(UUID actor, LocalDate today) {
        return jdbc.query(
                "SELECT q.id FROM (" + TS + " WHERE " + COACH_SCOPE + ") q ORDER BY q.id",
                scope(actor, null, today),
                (r, n) -> id(r, "id"));
    }

    public boolean onRoster(UUID team, UUID player, LocalDate day) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                """
                SELECT EXISTS (
                    SELECT 1 FROM player_team_memberships m
                    JOIN team_seasons ts ON ts.id=m.team_season_id
                    JOIN seasons s ON s.id=ts.season_id
                    WHERE m.team_season_id=:team AND m.player_id=:player
                      AND m.valid_from<=:day AND COALESCE(m.valid_to,s.ends_on)>:day
                )
                """,
                params().addValue("team", team).addValue("player", player).addValue("day", day),
                Boolean.class));
    }

    public List<RosterPeriod> periods(UUID team, UUID player, LocalDate day) {
        return jdbc.query("""
                SELECT valid_from,valid_to FROM player_team_memberships
                WHERE team_season_id=:team AND player_id=:player AND valid_from<=:day
                ORDER BY valid_from DESC
                """, params().addValue("team", team).addValue("player", player).addValue("day", day),
                (r, n) -> new RosterPeriod(date(r, "valid_from"), date(r, "valid_to")));
    }

    public List<RosterPerformance> performance(UUID team, UUID player) {
        return jdbc.query(
                """
                WITH starts AS (
                    SELECT r.competition_season_id,
                        CASE WHEN r.shootout_winner_home IS NOT NULL
                                  THEN (r.home_team_season_id=:team)=r.shootout_winner_home
                             WHEN r.home_score<>r.away_score
                                  THEN (r.home_team_season_id=:team)=(r.home_score>r.away_score)
                        END AS won
                    FROM official_match_results r
                    JOIN match_result_players p ON p.result_revision_id=r.result_revision_id
                        AND p.event_id=r.event_id
                    WHERE p.team_season_id=:team AND p.player_id=:player AND p.played
                )
                SELECT a.competition_season_id, c.name, count(*) FILTER (WHERE a.won) AS wins,
                    count(*) FILTER (WHERE a.won IS NULL) AS draws,
                    count(*) FILTER (WHERE NOT a.won) AS losses
                FROM starts a
                LEFT JOIN competition_seasons cs ON cs.id=a.competition_season_id
                LEFT JOIN competitions c ON c.id=cs.competition_id
                GROUP BY a.competition_season_id,c.name ORDER BY c.name,a.competition_season_id
                """,
                params().addValue("team", team).addValue("player", player),
                (r, n) -> new RosterPerformance(
                        r.getObject("competition_season_id", UUID.class), r.getString("name"),
                        r.getLong("wins"), r.getLong("draws"), r.getLong("losses")));
    }

    public Page<RosterResponse> roster(UUID ts, LocalDate on, int page, int size) {
        String sql =
                "SELECT m.player_id,p.first_name,p.last_name,m.id"
                    + " membership_id,m.valid_from,m.valid_to FROM player_team_memberships m JOIN"
                    + " player_profiles pp ON pp.id=m.player_id JOIN persons p ON p.id=pp.person_id"
                    + " JOIN team_seasons ts ON ts.id=m.team_season_id JOIN seasons s ON"
                    + " s.id=ts.season_id WHERE m.team_season_id=:ts AND m.valid_from<=:on AND"
                    + " COALESCE(m.valid_to,s.ends_on)>:on";
        return queries.page(
                sql,
                params().addValue("ts", ts).addValue("on", on),
                "p.last_name,p.first_name,m.id",
                page,
                size,
                (r, n) ->
                        new RosterResponse(
                                id(r, "player_id"),
                                r.getString("first_name"),
                                r.getString("last_name"),
                                id(r, "membership_id"),
                                date(r, "valid_from"),
                                date(r, "valid_to")));
    }

    public Page<PersonResponse> persons(int page, int size) {
        return queries.page(
                "SELECT * FROM persons", params(), "last_name,first_name,id", page, size, PERSON);
    }

    public PersonResponse person(UUID id) {
        return queries.one("SELECT * FROM persons WHERE id=:id", params().addValue("id", id), PERSON);
    }

    public void insertPerson(
            UUID id, String first, String last, LocalDate dob, String email, String phone) {
        jdbc.update(
                "INSERT INTO persons(id,first_name,last_name,birth_date,email,phone)"
                    + " VALUES(:id,:f,:l,:dob,:email,:phone)",
                params().addValue("id", id)
                        .addValue("f", first)
                        .addValue("l", last)
                        .addValue("dob", dob)
                        .addValue("email", emails.encrypt(id, email))
                        .addValue("phone", phones.encrypt(id, phone)));
    }

    public void updatePerson(
            UUID id, String first, String last, LocalDate dob, String email, String phone) {
        jdbc.update(
                "UPDATE persons SET"
                    + " first_name=:f,last_name=:l,birth_date=:dob,email=:email,phone=:phone WHERE"
                    + " id=:id",
                params().addValue("id", id)
                        .addValue("f", first)
                        .addValue("l", last)
                        .addValue("dob", dob)
                        .addValue("email", emails.encrypt(id, email))
                        .addValue("phone", phones.encrypt(id, phone)));
    }

    public Optional<UUID> ownPlayer(UUID person) {
        return jdbc
                .query(
                        "SELECT id FROM player_profiles WHERE person_id=:person",
                        params().addValue("person", person),
                        (r, n) -> id(r, "id"))
                .stream()
                .findFirst();
    }

    public void insertPlayer(UUID id, UUID person) {
        jdbc.update(
                "INSERT INTO player_profiles(id,person_id) VALUES(:id,:person)",
                params().addValue("id", id).addValue("person", person));
    }

    public Page<PlayerResponse> players(int page, int size) {
        return queries.page(PLAYER, params(), "p.last_name,p.first_name,pp.id", page, size, PLAYER_ROW);
    }

    public PlayerResponse player(UUID id) {
        return queries.one(PLAYER + " WHERE pp.id=:id", params().addValue("id", id), PLAYER_ROW);
    }

    public boolean coachCanReadPlayer(UUID player, UUID actor, LocalDate today) {
        return queries.exists(
                "SELECT count(*) FROM player_team_memberships pm JOIN team_seasons ts ON"
                    + " ts.id=pm.team_season_id JOIN seasons s ON s.id=ts.season_id WHERE"
                    + " pm.player_id=:player AND pm.valid_from<=:today AND"
                    + " COALESCE(pm.valid_to,s.ends_on)>:today AND "
                        + COACH_SCOPE,
                scope(actor, null, today).addValue("player", player));
    }

    public boolean parentCanReadPlayer(UUID player, UUID person) {
        return queries.exists(
                "SELECT count(*) FROM guardian_links gl JOIN users u ON"
                    + " u.person_id=gl.guardian_person_id WHERE gl.player_id=:player AND"
                    + " gl.guardian_person_id=:person AND gl.revoked_at IS NULL AND u.enabled AND"
                    + " u.account_type='STANDARD'",
                params().addValue("player", player).addValue("person", person));
    }

    public Page<PlayerHistoryResponse> playerHistory(
            UUID player, UUID actor, LocalDate today, boolean all, int page, int size) {
        String sql =
                "SELECT pm.id membership_id,ts.id team_season_id,ts.display_name,s.name"
                    + " season_name,sp.name sport_name,pm.valid_from,pm.valid_to FROM"
                    + " player_team_memberships pm JOIN team_seasons ts ON ts.id=pm.team_season_id"
                    + " JOIN seasons s ON s.id=ts.season_id JOIN teams t ON t.id=ts.team_id JOIN"
                    + " sports sp ON sp.id=t.sport_id WHERE pm.player_id=:player"
                        + (all ? "" : " AND " + COACH_SCOPE);
        return queries.page(
                sql,
                scope(actor, null, today).addValue("player", player),
                "s.starts_on DESC,pm.valid_from,pm.id",
                page,
                size,
                (r, n) ->
                        new PlayerHistoryResponse(
                                id(r, "membership_id"),
                                id(r, "team_season_id"),
                                r.getString("display_name"),
                                r.getString("season_name"),
                                r.getString("sport_name"),
                                date(r, "valid_from"),
                                date(r, "valid_to")));
    }
}
