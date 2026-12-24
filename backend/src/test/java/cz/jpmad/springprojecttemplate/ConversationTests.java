package cz.jpmad.springprojecttemplate;

import cz.jpmad.springprojecttemplate.service.conversation.ConversationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.*;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "server.servlet.session.cookie.secure=false")
@Testcontainers
class ConversationTests {
    @Container static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:16-alpine");

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @TestConfiguration
    static class TestTime {
        @Bean
        @Primary
        ConversationClock conversationClock() {
            return new ConversationClock();
        }
    }

    static final class ConversationClock extends Clock {
        private volatile Instant now = Instant.now();

        void at(Instant value) {
            now = value;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return Clock.fixed(now, zone);
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private static final String PASSWORD = "conversation-test-password";
    private static final Map<String, String> REASON = Map.of("reason", "Testovací změna vztahu");
    private static final ZoneId PRAGUE = ZoneId.of("Europe/Prague");
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired JsonMapper json;
    @Autowired PasswordEncoder encoder;
    @Autowired ConversationClock clock;
    @Autowired ConversationService service;
    private UUID season;
    private UUID team;
    private LocalDate today;
    private Browser admin;
    private Browser coach;

    @BeforeEach
    void setup() throws Exception {
        clock.at(Instant.now());
        today = LocalDate.now(clock.withZone(PRAGUE));
        jdbc.execute("TRUNCATE users,persons,club,audit_log,seasons,sports CASCADE");
        jdbc.update("INSERT INTO club(id,name) VALUES (1,'Test club')");
        admin = account(person("Správce"), "ADMIN", "STANDARD");
        coach = account(person("Trenér"), "USER", "STANDARD");
        season =
                id(
                        "INSERT INTO seasons(id,name,starts_on,ends_on) VALUES (?,'Test',?,?)",
                        today.minusDays(7),
                        today.plusDays(7));
        UUID sport = id("INSERT INTO sports(id,code,name) VALUES (?,'TEST','Test')");
        UUID clubTeam =
                id(
                        "INSERT INTO teams(id,sport_id,name,is_club_team) VALUES (?,?,'Test',true)",
                        sport);
        team =
                id(
                        "INSERT INTO team_seasons(id,team_id,season_id,display_name) VALUES"
                            + " (?,?,?,'Test')",
                        clubTeam,
                        season);
        id(
                "INSERT INTO coach_team_memberships(id,team_season_id,coach_user_id,valid_from)"
                    + " VALUES (?,?,?,?)",
                team,
                coach.id,
                today.minusDays(7));
    }

    @Test
    void rosterTitleShowsTheOtherMemberInListAndDetail() throws Exception {
        Browser player = account(person("Hráč"), "USER", "STANDARD");
        player(player.person, today.minusDays(7), null);
        var created = coach.post("/conversations", Map.of("teamSeasonId", team, "participantIds",
                List.of(player.id), "title", "Soukromá konverzace", "rosterTitle", true), 201).path("conversation");
        assertThat(created.path("title").asText()).isEqualTo("Testovací Hráč");
        String path = "/conversations/" + created.path("id").asText();
        assertThat(player.get(path, 200).path("conversation").path("title").asText()).isEqualTo("Testovací Trenér");
        assertThat(player.get("/conversations", 200).path("items").get(0).path("title").asText())
                .isEqualTo("Testovací Trenér");
        String custom = create(coach, List.of(player.id));
        assertThat(player.get(custom, 200).path("conversation").path("title").asText()).isEqualTo("Týmová domluva");
    }

    @Test
    void unreadMessagesArePerRecipientAndLimitedToDisplayedIdsAndCurrentParticipation() throws Exception {
        Browser player = account(person("Hráč"), "USER", "STANDARD");
        player(player.person, today.minusDays(7), null);
        assertThat(coach.get("/me/context", 200).path("teamContexts").get(0).path("coach").asBoolean()).isTrue();
        assertThat(player.get("/me/context", 200).path("teamContexts").get(0).path("coach").asBoolean()).isFalse();
        String path = create(coach, List.of(player.id));
        String count = "/conversations/unread-count";
        var first = coach.post(path + "/messages", Map.of("body", "První"), 201).path("id").asText();
        assertThat(jdbc.queryForObject("SELECT body FROM messages WHERE id=?::uuid", String.class, first))
                .startsWith("g1:").doesNotContain("První");
        var read = Map.of("messageIds", List.of(first));
        player.post(path + "/messages", Map.of("body", "Vlastní"), 201);
        var last = coach.post(path + "/messages", Map.of("body", "Další"), 201).path("id").asText();
        for (String cursor : List.of("after=" + first, "before=" + last)) {
            var result = player.get(path + "/messages?size=1&" + cursor, 200);
            assertThat(result.path("items").get(0).path("body").asText()).isEqualTo("Vlastní");
            assertThat(result.path("totalElements").asText()).isEqualTo("2");
        }
        player.get(path + "/messages?before=" + last + "&after=" + first, 400);
        player.get(path + "/messages?before=" + UUID.randomUUID(), 404);
        assertThat(player.get(count, 200).path("count").asInt()).isEqualTo(2);
        assertThat(player.get(path + "/messages", 200).path("items").get(0).path("unread").asBoolean()).isTrue();
        assertThat(admin.get(count, 200).path("count").asInt()).isZero();
        admin.post(path + "/read", read, 404);
        player.send("POST", path + "/read", read, false, 403);
        player.post(path + "/read", read, 204);
        player.post(path + "/read", read, 204);
        assertThat(player.get(count, 200).path("count").asInt()).isOne();
        assertThat(player.get("/conversations", 200).path("items").get(0).path("unreadCount").asInt()).isOne();
        assertThat(coach.get(count, 200).path("count").asInt()).isOne();
        player.delete(path + "/participants/" + player.id, 204);
        assertThat(player.get(count, 200).path("count").asInt()).isZero();
        player.post(path + "/read", read, 404);
        coach.post(path + "/participants", Map.of("userId", player.id), 201);
        assertThat(player.get(count, 200).path("count").asInt()).isZero();
    }

    @Test
    void reportsInvalidPaginationFieldsAndAcceptsBoundarySizes() throws Exception {
        var invalidPage = coach.get("/conversations?page=-1", 400);
        assertThat(invalidPage.path("code").asText()).isEqualTo("VALIDATION_ERROR");
        assertThat(invalidPage.path("fieldErrors").valueStream()
                        .map(error -> error.path("field").asText()))
                .containsExactly("page");

        var invalidSize = coach.get("/conversations/teams?size=101", 400);
        assertThat(invalidSize.path("code").asText()).isEqualTo("VALIDATION_ERROR");
        assertThat(invalidSize.path("fieldErrors").valueStream()
                        .map(error -> error.path("field").asText()))
                .containsExactly("size");

        assertThat(coach.get("/conversations?page=0&size=1", 200).path("size").asInt())
                .isEqualTo(1);
        assertThat(coach.get("/conversations/teams?page=0&size=100", 200).path("size").asInt())
                .isEqualTo(100);
    }

    @Test
    void restrictsReadsWritesAndPageCountsToEligibleParticipantsAndTheirJoinTimes()
            throws Exception {
        UUID childPerson = person("Dítě");
        UUID childPlayer = player(childPerson, today.minusDays(7), null);
        Browser parent = account(person("Rodič"), "USER", "STANDARD");
        grant(parent, childPlayer);
        Browser child = account(childPerson, "USER", "CHILD");
        Browser other = account(person("Hráč"), "USER", "STANDARD");
        player(other.person, today.minusDays(7), null);
        Browser foreign = account(person("Cizí rodič"), "USER", "STANDARD");
        grant(
                foreign,
                id(
                        "INSERT INTO player_profiles(id,person_id) VALUES (?,?)",
                        person("Hráč mimo tým")));
        assertThat(coach.get("/conversations/teams", 200).path("totalElements").asText())
                .isEqualTo("1");
        assertThat(
                        coach.get("/conversations/teams/" + team + "/candidates?size=1", 200)
                                .path("totalElements")
                                .asText())
                .isEqualTo("3");
        String byPlayer = "/conversations/teams/" + team + "/candidates?playerId=" + childPlayer;
        assertThat(coach.get(byPlayer, 200).path("items").size()).isEqualTo(1);
        assertThat(child.get(byPlayer, 200).path("items").size()).isZero();
        foreign.get(byPlayer, 404);
        foreign.get("/conversations/teams/" + team + "/candidates", 404);
        admin.get("/conversations/teams/" + team + "/candidates", 404);
        coach.post("/conversations", createPayload(List.of()), 400);
        coach.post("/conversations", createPayload(List.of(coach.id)), 400);
        coach.post("/conversations", createPayload(List.of(child.id, foreign.id)), 404);
        assertThat(coach.get("/conversations", 200).path("totalElements").asText()).isEqualTo("0");

        String path = create(coach, List.of(child.id, parent.id));
        foreign.get(path, 404);
        admin.get(path, 404);
        admin.get(path + "/messages", 404);
        admin.post(path + "/messages", Map.of("body", "Cizí zápis"), 404);
        admin.post(path + "/participants", Map.of("userId", admin.id), 404);
        assertThat(admin.get("/conversations", 200).path("totalElements").asText()).isEqualTo("0");
        assertThat(parent.get("/conversations?size=1", 200).path("totalElements").asText())
                .isEqualTo("1");
        assertThat(child.get(path, 200).path("participants").size()).isEqualTo(3);
        child.get("/me/fees", 403);
        parent.get(path + "/candidates", 403);
        parent.delete(path + "/participants/" + child.id, 403);
        coach.post(path + "/participants", Map.of("userId", foreign.id), 404);
        assertThat(coach.get(path + "/candidates", 200).path("totalElements").asText())
                .isEqualTo("1");

        coach.send("POST", path + "/messages", Map.of("body", "Bez CSRF"), false, 403);
        coach.post(path + "/messages", Map.of("body", " \n\t "), 400);
        coach.post(path + "/messages", Map.of("body", "x".repeat(5001)), 400);
        coach.post(path + "/messages", Map.of("body", 3), 400);
        coach.post(path + "/messages", Map.of("body", "Podvrh", "authorId", parent.id), 400);
        var old = coach.post(path + "/messages", Map.of("body", "Před připojením"), 201);
        assertThat(old.path("authorId").asText()).isEqualTo(coach.id.toString());
        coach.post(path + "/participants", Map.of("userId", other.id), 201);
        assertThat(other.get(path + "/messages", 200).path("totalElements").asText())
                .isEqualTo("0");
        child.post(path + "/messages", Map.of("body", "Píše hráč"), 201);
        parent.post(path + "/messages", Map.of("body", "Píše rodič"), 201);
        assertMessagePage(other, path, 0, "2", "Píše rodič");
        assertMessagePage(other, path, 1, "2", "Píše hráč");
        assertMessagePage(coach, path, 2, "3", "Před připojením");

        child.delete(path + "/participants/" + child.id, 204);
        child.get(path, 404);
        assertThat(
                        jdbc.queryForObject(
                                """
                                SELECT p.left_at>=m.sent_at FROM conversation_participants p JOIN messages m
                                    ON m.conversation_id=p.conversation_id AND m.author_id=p.user_id WHERE p.user_id=?
                                """,
                                Boolean.class,
                                child.id))
                .isTrue();
        coach.post(path + "/participants", Map.of("userId", child.id), 201);
        assertThat(child.get(path + "/messages", 200).path("totalElements").asText()).isEqualTo("0");
        coach.delete(path + "/participants/" + other.id, 204);
        other.get(path + "/messages", 404);
        assertMessagePage(parent, path, 1, "3", "Píše hráč");
        assertThatThrownBy(
                        () ->
                                jdbc.update(
                                        "UPDATE messages SET body='Změna' WHERE id=?",
                                        UUID.fromString(old.path("id").asText())))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void invitedReturningMemberStartsNewHistoryAfterMembershipGapAndVoluntaryLeave() throws Exception {
        Browser returning = account(person("Navrátilec"), "USER", "STANDARD");
        UUID player = player(returning.person, today, today.plusDays(1));
        member(player, today.plusDays(2), null);
        Instant start = today.atTime(12, 0).atZone(PRAGUE).toInstant();
        clock.at(start);
        String path = create(coach, List.of(returning.id));
        String messages = path + "/messages";
        String participants = path + "/participants";
        var old = returning.post(messages, Map.of("body", "Původní zpráva"), 201);
        var invitation = Map.of("userId", returning.id);

        clock.at(start.plus(Duration.ofDays(1)));
        returning.get(messages, 404);
        coach.post(participants, invitation, 404);
        coach.post(messages, Map.of("body", "Zpráva během přerušení"), 201);
        clock.at(start.plus(Duration.ofDays(2)));
        returning.get(messages, 404);
        assertThat(coach.get(path + "/candidates", 200).path("items").get(0)
                        .path("userId").asText()).isEqualTo(returning.id.toString());
        coach.post(participants, invitation, 201);
        coach.post(participants, invitation, 409);
        assertThat(returning.get(messages, 200).path("totalElements").asText()).isEqualTo("0");
        var resumed = returning.post(messages, Map.of("body", "Zpráva po návratu"), 201);
        assertMessagePage(returning, path, 0, "1", "Zpráva po návratu");

        returning.delete(participants + "/" + returning.id, 204);
        coach.post(participants, invitation, 201);
        assertThat(returning.get(messages, 200).path("totalElements").asText()).isEqualTo("0");
        assertThat(coach.get(messages, 200).path("items").get(0).path("id").asText()).isEqualTo(resumed.path("id").asText());
        var originalMessage = coach.get(messages + "?page=2&size=1", 200).path("items").get(0);
        assertThat(originalMessage.path("id").asText()).isEqualTo(old.path("id").asText());
        assertThat(originalMessage.path("authorId").asText()).isEqualTo(returning.id.toString());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM conversation_participation_periods WHERE user_id=?",
                        Long.class, returning.id)).isEqualTo(2);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM conversation_participation_periods WHERE user_id=?", returning.id))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void endsParticipationWhenLastContextIsLostEvenWhenNobodyReadBeforeRegrant() throws Exception {
        Browser parent = account(person("Rodič"), "USER", "STANDARD");
        UUID first = player(person("První dítě"), today.minusDays(3), null);
        UUID second = player(person("Druhé dítě"), today.minusDays(3), null);
        grant(parent, first);
        String path = create(parent, List.of(coach.id));
        grant(parent, second);
        revoke(parent, first);
        assertThat(parent.get(path, 200).path("canManageParticipants").asBoolean()).isTrue();
        parent.post(path + "/messages", Map.of("body", "Druhá vazba stále platí."), 201);
        revoke(parent, second);
        assertThat(
                        jdbc.queryForObject(
                                """
                                SELECT count(*) FROM conversation_participants WHERE user_id=? AND left_at IS NOT NULL
                                """,
                                Integer.class,
                                parent.id))
                .isEqualTo(1);
        grant(parent, second);
        parent.get(path, 404);
        parent.get(path + "/messages", 404);
        parent.post(path + "/messages", Map.of("body", "Po obnově"), 404);
        assertThat(parent.get("/conversations", 200).path("totalElements").asText()).isEqualTo("0");
        assertThat(coach.get(path + "/messages", 200).path("totalElements").asText())
                .isEqualTo("1");
        String newPath = create(parent, List.of(coach.id));
        assertThat(newPath).isNotEqualTo(path);

        admin.send(
                "PATCH",
                "/admin/users/" + parent.id + "/enabled",
                Map.of("enabled", false, "reason", "Testovací pozastavení"),
                true,
                200);
        admin.send(
                "PATCH",
                "/admin/users/" + parent.id + "/enabled",
                Map.of("enabled", true, "reason", "Testovací obnovení"),
                true,
                200);
        parent.get(newPath, 401);
        parent.login();
        parent.get(newPath, 404);
    }

    @Test
    void detectsMembershipGapsAndAllowsOnlyUninterruptedArchivedReadsAndLeaving() throws Exception {
        Browser withGap = account(person("Přerušení"), "USER", "STANDARD");
        UUID player = player(withGap.person, today, today.plusDays(1));
        member(player, today.plusDays(2), null);
        Browser uninterrupted = account(person("Navazující členství"), "USER", "STANDARD");
        UUID continuousPlayer = player(uninterrupted.person, today, today.plusDays(1));
        member(continuousPlayer, today.plusDays(1), null);
        String path = create(coach, List.of(withGap.id, uninterrupted.id));
        coach.post(path + "/messages", Map.of("body", "Před přerušením"), 201);
        clock.at(clock.instant().plus(Duration.ofDays(3)));
        withGap.get(path, 404);
        assertThat(uninterrupted.get(path + "/messages", 200).path("totalElements").asText())
                .isEqualTo("1");
        service.reconcileElapsedMemberships();
        assertThat(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM conversation_participants WHERE user_id=? AND"
                                    + " left_at IS NOT NULL",
                                Integer.class,
                                withGap.id))
                .isEqualTo(1);

        admin.post("/seasons/" + season + "/archive", Map.of(), 200);
        clock.at(clock.instant().plus(Duration.ofDays(8)));
        assertThat(uninterrupted.get(path, 200).path("conversation").path("readOnly").asBoolean())
                .isTrue();
        assertThat(uninterrupted.get(path + "/messages", 200).path("totalElements").asText())
                .isEqualTo("1");
        assertThat(
                        coach.post(path + "/messages", Map.of("body", "Po archivaci"), 409)
                                .path("code")
                                .asText())
                .isEqualTo("CONVERSATION_READ_ONLY");
        coach.post("/conversations", createPayload(List.of(uninterrupted.id)), 409);
        coach.post(path + "/participants", Map.of("userId", withGap.id), 409);
        coach.delete(path + "/participants/" + uninterrupted.id, 409);
        uninterrupted.delete(path + "/participants/" + uninterrupted.id, 204);
        uninterrupted.get(path, 404);
    }

    @Test
    void ordersPagedConversationsByEachParticipantsVisibleActivity() throws Exception {
        Browser original = account(person("Původní účastník"), "USER", "STANDARD");
        player(original.person, today, null);
        Browser newcomer = account(person("Nový účastník"), "USER", "STANDARD");
        player(newcomer.person, today, null);
        Instant start = today.atTime(12, 0).atZone(PRAGUE).toInstant();
        clock.at(start);
        String old = create(coach, List.of(original.id));
        clock.at(start.plusSeconds(10));
        String newer = create(coach, List.of(original.id, newcomer.id));
        clock.at(start.plusSeconds(20));
        coach.post(old + "/messages", Map.of("body", "Před připojením"), 201);
        clock.at(start.plusSeconds(30));
        coach.post(old + "/participants", Map.of("userId", newcomer.id), 201);
        String newcomerOnly = create(coach, List.of(newcomer.id));

        assertConversationPage(original, 0, old, "2");
        assertConversationPage(original, 1, newer, "2");
        assertConversationPage(newcomer, 0, newcomerOnly, "3");
        assertConversationPage(newcomer, 1, newer, "3");
        assertConversationPage(newcomer, 2, old, "3");

        clock.at(start.plusSeconds(40));
        coach.post(old + "/messages", Map.of("body", "Po připojení"), 201);
        assertConversationPage(newcomer, 0, old, "3");
        assertConversationPage(newcomer, 1, newcomerOnly, "3");
        assertConversationPage(newcomer, 2, newer, "3");
    }

    @Test
    void ordersConversationsWithEqualActivityByIdAcrossPages() throws Exception {
        Browser player = account(person("Hráč"), "USER", "STANDARD");
        player(player.person, today, null);
        List<String> paths =
                List.of(create(coach, List.of(player.id)), create(coach, List.of(player.id)));
        List<String> sorted = paths.stream().sorted().toList();

        assertConversationPage(player, 0, sorted.get(0), "2");
        assertConversationPage(player, 1, sorted.get(1), "2");
    }

    private void assertConversationPage(Browser actor, int page, String path, String count)
            throws Exception {
        var response = actor.get("/conversations?size=1&page=" + page, 200);
        assertThat(response.path("totalElements").asText()).isEqualTo(count);
        assertThat(response.path("items").size()).isEqualTo(1);
        assertThat("/conversations/" + response.path("items").get(0).path("id").asText())
                .isEqualTo(path);
    }

    @Test
    void ordersConcurrentSendsWithTheSameClockByUniqueStablePositions() throws Exception {
        Browser player = account(person("Hráč"), "USER", "STANDARD");
        player(player.person, today, null);
        String path = create(coach, List.of(player.id));
        var pool = Executors.newFixedThreadPool(2);
        try {
            var first =
                    pool.submit(
                            () ->
                                    coach.post(
                                            path + "/messages",
                                            Map.of("body", "První účastník"),
                                            201));
            var second =
                    pool.submit(
                            () ->
                                    player.post(
                                            path + "/messages",
                                            Map.of("body", "Druhý účastník"),
                                            201));
            String firstId = first.get(15, TimeUnit.SECONDS).path("id").asText();
            String secondId = second.get(15, TimeUnit.SECONDS).path("id").asText();
            var one = coach.get(path + "/messages?size=1&page=0", 200);
            var two = coach.get(path + "/messages?size=1&page=1", 200);
            assertThat(
                            List.of(
                                    one.path("items").get(0).path("id").asText(),
                                    two.path("items").get(0).path("id").asText()))
                    .containsExactlyInAnyOrder(firstId, secondId);
            assertThat(one.path("totalElements").asText()).isEqualTo("2");
            assertThat(two.path("totalElements").asText()).isEqualTo("2");
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void retriesAnAuthorizedMessageWithoutWritingItTwice() throws Exception {
        Browser player = account(person("Hráč"), "USER", "STANDARD");
        player(player.person, today, null);
        String path = create(coach, List.of(player.id));
        String messages = path + "/messages";
        UUID message = UUID.randomUUID();

        var saved = coach.post(messages, Map.of("id", message, "body", "  Trénink platí  "), 201);
        assertThat(coach.post(messages, Map.of("id", message, "body", "Trénink platí"), 200))
                .isEqualTo(saved);
        for (Browser author : List.of(coach, player)) {
            assertThat(author.post(messages, Map.of("id", message, "body", "Jiný text"), 409)
                            .path("code").asText())
                    .isEqualTo("MESSAGE_ID_CONFLICT");
        }
        String other = create(coach, List.of(player.id));
        coach.post(other + "/messages", Map.of("id", message, "body", "Trénink platí"), 409);
        assertThat(coach.get(messages, 200).path("totalElements").asText()).isEqualTo("1");

        player.delete(path + "/participants/" + player.id, 204);
        player.post(messages, Map.of("id", message, "body", "Trénink platí"), 404);
    }

    private void assertMessagePage(
            Browser actor, String path, int page, String count, String expected) throws Exception {
        var response = actor.get(path + "/messages?size=1&page=" + page, 200);
        assertThat(response.path("totalElements").asText()).isEqualTo(count);
        assertThat(response.path("items").get(0).path("body").asText()).isEqualTo(expected);
    }

    private String create(Browser actor, List<UUID> members) throws Exception {
        return "/conversations/"
                + actor.post("/conversations", createPayload(members), 201)
                        .path("conversation")
                        .path("id")
                        .asText();
    }

    private Map<String, Object> createPayload(List<UUID> members) {
        return Map.of("title", "Týmová domluva", "teamSeasonId", team, "participantIds", members);
    }

    private UUID person(String name) {
        return id(
                "INSERT INTO persons(id,first_name,last_name,birth_date) VALUES"
                    + " (?,'Testovací',?,DATE '2010-01-01')",
                name);
    }

    private UUID player(UUID person, LocalDate from, LocalDate to) {
        UUID player = id("INSERT INTO player_profiles(id,person_id) VALUES (?,?)", person);
        member(player, from, to);
        return player;
    }

    private void member(UUID player, LocalDate from, LocalDate to) {
        id(
                "INSERT INTO"
                    + " player_team_memberships(id,team_season_id,player_id,valid_from,valid_to)"
                    + " VALUES (?,?,?,?,?)",
                team,
                player,
                from,
                to);
    }

    private void grant(Browser parent, UUID player) throws Exception {
        admin.send("PUT", "/players/" + player + "/guardians/" + parent.person, REASON, true, 200);
    }

    private void revoke(Browser parent, UUID player) throws Exception {
        admin.post("/players/" + player + "/guardians/" + parent.person + "/revoke", REASON, 200);
    }

    private UUID id(String statement, Object... rest) {
        UUID id = UUID.randomUUID();
        Object[] args = new Object[rest.length + 1];
        args[0] = id;
        System.arraycopy(rest, 0, args, 1, rest.length);
        jdbc.update(statement, args);
        return id;
    }

    private Browser account(UUID person, String role, String type) throws Exception {
        String username = "discussion-" + UUID.randomUUID();
        UUID id =
                id(
                        """
                        INSERT INTO users(id,person_id,username,password_hash,role,account_type,created_at,updated_at)
                        VALUES (?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
                        """,
                        person,
                        username,
                        encoder.encode(PASSWORD),
                        role,
                        type);
        var browser = new Browser(person, id, username);
        browser.login();
        return browser;
    }

    private final class Browser {
        private final UUID person;
        private final UUID id;
        private final String username;
        private final HttpClient client =
                HttpClient.newBuilder()
                        .cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL))
                        .build();

        Browser(UUID person, UUID id, String username) {
            this.person = person;
            this.id = id;
            this.username = username;
        }

        void login() throws Exception {
            post("/auth/login", Map.of("username", username, "password", PASSWORD), 200);
        }

        JsonNode get(String path, int status) throws Exception {
            return send("GET", path, null, false, status);
        }

        JsonNode post(String path, Object body, int status) throws Exception {
            return send("POST", path, body, true, status);
        }

        void delete(String path, int status) throws Exception {
            send("DELETE", path, null, true, status);
        }

        JsonNode send(String method, String path, Object body, boolean csrf, int status)
                throws Exception {
            var request =
                    HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api" + path))
                            .timeout(Duration.ofSeconds(12));
            if (csrf) {
                var token = get("/auth/csrf", 200);
                request.header(token.path("headerName").asText(), token.path("token").asText());
            }
            if (body != null) {
                request.header("Content-Type", "application/json")
                        .method(
                                method,
                                HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
            } else {
                request.method(method, HttpRequest.BodyPublishers.noBody());
            }
            var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode())
                    .as("%s %s: %s", method, path, response.body())
                    .isEqualTo(status);
            return response.body().isEmpty() ? null : json.readTree(response.body());
        }
    }
}
