package cz.jpmad.springprojecttemplate;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Testcontainers
class ResultRulesMigrationTests {
    @Container static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:16-alpine");

    private record Match(UUID round, UUID format, UUID revision) {}

    @Test
    void releasesDraftOnlyLocksAndRetainsConfirmedAndAnnulledHistory() {
        migrate("14");
        var db = new JdbcTemplate(new DriverManagerDataSource(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword()));
        UUID sport = insert(db, "INSERT INTO sports(id,code,name) VALUES (?,'TEST','Test')");
        UUID actor = insert(db, """
                INSERT INTO users(id,username,password_hash,role,created_at,updated_at)
                VALUES (?,'rules-migration','fixture','USER',now(),now())
                """);
        UUID season = insert(db, """
                INSERT INTO seasons(id,name,starts_on,ends_on)
                VALUES (?,'Test',DATE '2026-01-01',DATE '2027-01-01')
                """);
        Match draft = match(db, sport, actor, season, "Draft", false);
        Match official = match(db, sport, actor, season, "Official", true);

        migrate("15");

        assertThat(db.queryForObject("SELECT version FROM match_formats WHERE id=?", Long.class, draft.format())).isEqualTo(2);
        assertThat(db.queryForObject("SELECT locked_at IS NULL FROM match_formats WHERE id=?", Boolean.class, draft.format())).isTrue();
        assertThat(db.queryForObject("SELECT locked_at IS NULL FROM competition_seasons WHERE id=?", Boolean.class, draft.round())).isTrue();
        assertThat(db.queryForObject("SELECT status FROM match_result_revisions WHERE id=?", String.class, draft.revision())).isEqualTo("DRAFT");
        assertThat(db.queryForObject("SELECT locked_at IS NOT NULL FROM match_formats WHERE id=?", Boolean.class, official.format())).isTrue();
        assertThat(db.queryForObject("SELECT locked_at IS NOT NULL FROM competition_seasons WHERE id=?", Boolean.class, official.round())).isTrue();
        assertThat(db.queryForObject("SELECT status FROM match_result_revisions WHERE id=?", String.class, official.revision())).isEqualTo("CONFIRMED");
        assertThat(db.queryForObject("SELECT status FROM match_result_revisions WHERE supersedes_revision_id=?",
                String.class, official.revision())).isEqualTo("ANNULLED");
        assertThatThrownBy(() -> db.update("UPDATE match_formats SET locked_at=NULL WHERE id=?", official.format()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> db.update("UPDATE competition_seasons SET locked_at=NULL WHERE id=?", official.round()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private Match match(JdbcTemplate db, UUID sport, UUID actor, UUID season, String name, boolean finalized) {
        UUID format = insert(db, """
                INSERT INTO match_formats(id,sport_id,name,score_mode,allow_draw,period_label,locked_at,version)
                VALUES (?, ?, ?, 'SUM_SCORE',true,'Period',now(),1)
                """, sport, name);
        UUID competition = insert(db, "INSERT INTO competitions(id,sport_id,name) VALUES (?,?,?)", sport, name);
        UUID round = insert(db, """
                INSERT INTO competition_seasons(id,competition_id,season_id,match_format_id) VALUES (?,?,?,?)
                """, competition, season, format);
        UUID home = externalTeam(db, sport, season, name + " home");
        UUID away = externalTeam(db, sport, season, name + " away");
        db.update("INSERT INTO competition_entries VALUES (?,?),(?,?)", round, home, round, away);
        UUID event = insert(db, """
                INSERT INTO events(id,season_id,type,title,starts_at,ends_at,created_by)
                VALUES (?,?,'MATCH',?,TIMESTAMPTZ '2026-06-02 12:00Z',TIMESTAMPTZ '2026-06-02 13:00Z',?)
                """, season, name, actor);
        db.update("INSERT INTO matches(event_id,competition_season_id,match_format_id,home_team_season_id,away_team_season_id) VALUES (?,?,?,?,?)",
                event, round, format, home, away);
        UUID revision = insert(db, """
                INSERT INTO match_result_revisions(id,event_id,revision,created_by,created_at,decision,ending,home_score,away_score)
                VALUES (?,?,1,?,now(),'REGULAR','REGULATION',2,1)
                """, event, actor);
        if (finalized) {
            db.update("UPDATE match_result_revisions SET status='CONFIRMED',confirmed_by=?,confirmed_at=now() WHERE id=?", actor, revision);
            insert(db, """
                    INSERT INTO match_result_revisions(id,event_id,revision,status,supersedes_revision_id,created_by,
                        created_at,confirmed_by,confirmed_at,correction_reason)
                    VALUES (?,?,2,'ANNULLED',?,?,now(),?,now(),'Fixture')
                    """, event, revision, actor, actor);
        }
        db.update("UPDATE competition_seasons SET locked_at=now(),version=1 WHERE id=?", round);
        return new Match(round, format, revision);
    }

    private UUID externalTeam(JdbcTemplate db, UUID sport, UUID season, String name) {
        UUID team = insert(db, "INSERT INTO teams(id,sport_id,name,is_club_team) VALUES (?,?,?,false)", sport, name);
        return insert(db, "INSERT INTO team_seasons(id,team_id,season_id,display_name) VALUES (?,?,?,?)", team, season, name);
    }

    private UUID insert(JdbcTemplate db, String sql, Object... rest) {
        UUID id = UUID.randomUUID();
        Object[] args = new Object[rest.length + 1];
        args[0] = id;
        System.arraycopy(rest, 0, args, 1, rest.length);
        db.update(sql, args);
        return id;
    }

    private void migrate(String version) {
        Flyway.configure().dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .target(version).load().migrate();
    }
}
