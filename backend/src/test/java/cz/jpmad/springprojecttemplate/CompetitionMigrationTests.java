package cz.jpmad.springprojecttemplate;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.testcontainers.junit.jupiter.*;
import org.testcontainers.postgresql.PostgreSQLContainer;

import java.sql.*;
import java.util.*;

import static org.assertj.core.api.Assertions.*;

@Testcontainers
class CompetitionMigrationTests {
    @Container static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:16-alpine");

    @Test
    void v5IdentityHistoryAndFormatRowsSurviveUpgradeToNineteenTables() throws Exception {
        migrate("5");
        UUID admin = UUID.randomUUID(),
                person = UUID.randomUUID(),
                sport = UUID.randomUUID(),
                format = UUID.randomUUID();
        try (var c = connect()) {
            execute(
                    c,
                    "INSERT INTO persons(id,first_name,last_name) VALUES (?,'Test','Admin')",
                    person);
            execute(
                    c,
                    "INSERT INTO"
                        + " users(id,person_id,username,password_hash,role,account_type,enabled,created_at,updated_at)"
                        + " VALUES"
                        + " (?,?,'upgrade-p4',?,'ADMIN','STANDARD',TRUE,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
                    admin,
                    person,
                    new BCryptPasswordEncoder().encode("migration-test-password"));
            execute(
                    c,
                    "UPDATE club SET setup_completed_by=?,setup_completed_at=CURRENT_TIMESTAMP"
                        + " WHERE id=1",
                    admin);
            execute(c, "INSERT INTO sports(id,code,name) VALUES (?,'UPGRADE','Test sport')", sport);
            execute(
                    c,
                    "INSERT INTO seasons(id,name,starts_on,ends_on) VALUES (?,'Past season',DATE"
                        + " '2024-01-01',DATE '2025-01-01')",
                    UUID.randomUUID());
            execute(
                    c,
                    "INSERT INTO"
                        + " match_formats(id,sport_id,name,score_mode,allow_draw,period_label,locked_at)"
                        + " VALUES (?,?,'Existing locked"
                        + " format','SUM_SCORE',TRUE,'Period',CURRENT_TIMESTAMP)",
                    format,
                    sport);
            var before = snapshot(c);
            assertThat(before).hasSize(13);
            var checksums =
                    value(
                            c,
                            "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                + " installed_rank) FROM flyway_schema_history WHERE success");
            migrate("6");
            var after = snapshot(c);
            assertThat(after).hasSize(19).containsAllEntriesOf(before);
            assertThat(
                            value(
                                    c,
                                    "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                        + " installed_rank) FROM flyway_schema_history WHERE"
                                        + " success AND version<>'6'"))
                    .isEqualTo(checksums);
            assertThat(after.keySet())
                    .contains(
                            "competitions",
                            "competition_seasons",
                            "competition_point_rules",
                            "competition_forfeit_rules",
                            "competition_ranking_criteria",
                            "competition_entries");
            assertThatThrownBy(
                            () ->
                                    execute(
                                            c,
                                            "UPDATE match_formats SET locked_at=NULL WHERE id=?",
                                            format))
                    .isInstanceOf(SQLException.class);
        }
        assertThat(migrate("6").migrationsExecuted).isZero();
        migrate("7");
        try (var c = connect()) {
            var before = snapshot(c);
            var checksums =
                    value(
                            c,
                            "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                + " installed_rank) FROM flyway_schema_history WHERE success");
            assertThat(migrate("8").migrationsExecuted).isEqualTo(1);
            assertThat(snapshot(c)).hasSize(25).containsAllEntriesOf(before);
            assertThat(
                            value(
                                    c,
                                    "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                        + " installed_rank) FROM flyway_schema_history WHERE"
                                        + " success AND version<>'8'"))
                    .isEqualTo(checksums);
        }
        assertThat(migrate("8").migrationsExecuted).isZero();
        try (var c = connect()) {
            UUID event = UUID.randomUUID(), home = UUID.randomUUID(), away = UUID.randomUUID();
            UUID homeTeam = UUID.randomUUID(), awayTeam = UUID.randomUUID();
            UUID season =
                    UUID.fromString(value(c, "SELECT id FROM seasons WHERE name='Past season'"));
            execute(
                    c,
                    "INSERT INTO teams(id,sport_id,name,is_club_team) VALUES"
                        + " (?,?,'Home',true),(?,?,'Away',false)",
                    homeTeam,
                    sport,
                    awayTeam,
                    sport);
            execute(
                    c,
                    "INSERT INTO team_seasons(id,team_id,season_id,display_name) VALUES"
                        + " (?,?,?,'Home'),(?,?,?,'Away')",
                    home,
                    homeTeam,
                    season,
                    away,
                    awayTeam,
                    season);
            execute(
                    c,
                    """
                    INSERT INTO events(id,season_id,type,title,starts_at,ends_at,status,created_by)
                    VALUES (?,?,'MATCH','Historic match',TIMESTAMPTZ '2024-04-05 16:00Z',TIMESTAMPTZ '2024-04-05 17:00Z','COMPLETED',?)
                    """,
                    event,
                    season,
                    admin);
            execute(
                    c,
                    "INSERT INTO event_teams(event_id,team_season_id) VALUES (?,?)",
                    event,
                    home);
            execute(
                    c,
                    "INSERT INTO"
                        + " matches(event_id,match_format_id,home_team_season_id,away_team_season_id)"
                        + " VALUES (?,?,?,?)",
                    event,
                    format,
                    home,
                    away);
            var before = snapshot(c);
            var checksums =
                    value(
                            c,
                            "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                + " installed_rank) FROM flyway_schema_history WHERE success");
            assertThat(migrate("9").migrationsExecuted).isEqualTo(1);
            assertThat(snapshot(c))
                    .hasSize(28)
                    .containsEntry("events", before.get("events"))
                    .containsKeys(
                            "match_result_revisions", "match_periods", "match_result_players");
            assertThat(
                            value(
                                    c,
                                    "SELECT count(*) FROM matches WHERE active_result_revision_id"
                                        + " IS NULL"))
                    .isEqualTo("1");
            assertThat(value(c, "SELECT count(*) FROM match_result_revisions")).isEqualTo("0");
            assertThat(
                            value(
                                    c,
                                    "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                        + " installed_rank) FROM flyway_schema_history WHERE"
                                        + " success AND version<>'9'"))
                    .isEqualTo(checksums);
        }
        assertThat(migrate("9").migrationsExecuted).isZero();
        try (var c = connect()) {
            var original = snapshot(c);
            assertThat(migrate("10").migrationsExecuted).isEqualTo(1);
            assertThat(snapshot(c))
                    .hasSize(30)
                    .containsAllEntriesOf(original)
                    .containsKeys("competition_tie_decisions", "competition_tie_decision_entries");
        }
        try (var c = connect()) {
            var original = snapshot(c);
            assertThat(migrate("11").migrationsExecuted).isEqualTo(1);
            assertThat(snapshot(c))
                    .hasSize(33)
                    .containsAllEntriesOf(original)
                    .containsKeys(
                            "statistic_definitions",
                            "statistic_definition_versions",
                            "player_match_statistics");
        }
        try (var c = connect()) {
            UUID notice = UUID.randomUUID();
            execute(
                    c,
                    """
                    INSERT INTO notifications(id,type,event_id,title,body,deduplication_key,created_at)
                    SELECT ?,'EVENT_CREATED',id,'Historic match','Original body','p7-upgrade-check',CURRENT_TIMESTAMP FROM events
                    """,
                    notice);
            execute(
                    c,
                    "INSERT INTO notification_deliveries(notification_id,recipient_id,delivered_at)"
                        + " VALUES (?,?,CURRENT_TIMESTAMP)",
                    notice,
                    admin);
            var original = snapshot(c);
            String oldNotice = original.remove("notifications");
            String checksums =
                    value(
                            c,
                            "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                + " installed_rank) FROM flyway_schema_history WHERE success");
            assertThat(migrate("12").migrationsExecuted).isEqualTo(1);
            assertThat(snapshot(c))
                    .hasSize(35)
                    .containsAllEntriesOf(original)
                    .containsKeys("fee_assessments", "fee_payments");
            assertThat(
                            value(
                                    c,
                                    "SELECT jsonb_agg(to_jsonb(n)-'fee_assessment_id')::text FROM"
                                        + " notifications n"))
                    .isEqualTo(oldNotice);
            assertThat(
                            value(
                                    c,
                                    "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                        + " installed_rank) FROM flyway_schema_history WHERE"
                                        + " success AND version<>'12'"))
                    .isEqualTo(checksums);
        }
        assertThat(migrate("12").migrationsExecuted).isZero();
        try (var c = connect()) {
            UUID fee = UUID.randomUUID();
            execute(
                    c,
                    """
                    INSERT INTO fee_assessments(id,person_id,season_id,title,amount,currency,due_on,created_by)
                    SELECT ?,?,s.id,'Existing fee',100.00,'CZK',DATE '2025-01-01',? FROM seasons s
                    """,
                    fee,
                    person,
                    admin);
            execute(
                    c,
                    """
                    INSERT INTO fee_payments(id,fee_assessment_id,amount,paid_on,recorded_at,recorded_by)
                    VALUES (?,?,40.00,DATE '2024-12-01',CURRENT_TIMESTAMP,?)
                    """,
                    UUID.randomUUID(),
                    fee,
                    admin);
            var original = snapshot(c);
            assertThat(migrate("13").migrationsExecuted).isEqualTo(1);
            assertThat(snapshot(c)).isEqualTo(original);
            assertThat(migrate("13").migrationsExecuted).isZero();
            String checksums =
                    value(
                            c,
                            "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                + " installed_rank) FROM flyway_schema_history WHERE success");
            assertThat(migrate("14").migrationsExecuted).isEqualTo(1);
            assertThat(snapshot(c))
                    .hasSize(38)
                    .containsAllEntriesOf(original)
                    .containsKeys("conversations", "conversation_participants", "messages");
            assertThat(
                            value(
                                    c,
                                    "SELECT string_agg(version || ':' || checksum,',' ORDER BY"
                                        + " installed_rank) FROM flyway_schema_history WHERE"
                                        + " success AND version<>'14'"))
                    .isEqualTo(checksums);
        }
        assertThat(migrate("14").migrationsExecuted).isZero();
    }

    private Map<String, String> snapshot(Connection c) throws Exception {
        var result = new LinkedHashMap<String, String>();
        try (var s = c.createStatement();
                var rows =
                        s.executeQuery(
                                "SELECT tablename FROM pg_tables WHERE schemaname='public' AND"
                                    + " tablename<>'flyway_schema_history' ORDER BY tablename")) {
            while (rows.next()) {
                String table = rows.getString(1);
                result.put(
                        table,
                        value(
                                c,
                                "SELECT COALESCE(jsonb_agg(row ORDER BY"
                                    + " row::text),'[]'::jsonb)::text FROM (SELECT to_jsonb(t) row"
                                    + " FROM \""
                                        + table
                                        + "\" t) rows"));
            }
        }
        return result;
    }

    private void execute(Connection c, String sql, Object... args) throws Exception {
        try (var s = c.prepareStatement(sql)) {
            for (int i = 0; i < args.length; i++) {
                s.setObject(i + 1, args[i]);
            }
            s.executeUpdate();
        }
    }

    private String value(Connection c, String sql) throws Exception {
        try (var s = c.createStatement();
                var r = s.executeQuery(sql)) {
            assertThat(r.next()).isTrue();
            return r.getString(1);
        }
    }

    private org.flywaydb.core.api.output.MigrateResult migrate(String version) {
        return Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration")
                .target(MigrationVersion.fromVersion(version))
                .load()
                .migrate();
    }

    private Connection connect() throws Exception {
        return DriverManager.getConnection(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
    }
}
