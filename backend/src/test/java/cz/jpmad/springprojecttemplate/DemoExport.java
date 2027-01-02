package cz.jpmad.springprojecttemplate;

import cz.jpmad.springprojecttemplate.service.fee.FeeReminderService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

// Explicit -Dtest=DemoExport only. The application under test has no external data source.
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"server.servlet.session.cookie.secure=false", "server.address=127.0.0.1"})
@Testcontainers
class DemoExport {
    @Container static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:16-alpine");
    static final String setup = UUID.randomUUID().toString();
    static final Path output = Path.of("../.verification/demo-" + UUID.randomUUID()).toAbsolutePath().normalize();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("app.club.setup-token", () -> setup);
    }

    @TestConfiguration
    static class TestTime {
        @Bean @Primary Clock demoClock() {
            return new Clock() {
                public ZoneId getZone() { return ZoneOffset.UTC; }
                public Clock withZone(ZoneId zone) { return Clock.fixed(instant(), zone); }
                public Instant instant() {
                    Path date = output.resolve("instant");
                    try {
                        return Files.exists(date) ? Instant.parse(Files.readString(date)) : Instant.now();
                    } catch (IOException error) {
                        throw new UncheckedIOException(error);
                    }
                }
            };
        }
    }

    @LocalServerPort int port;
    @Autowired FeeReminderService reminders;

    private String sql(String database, String query) throws Exception {
        var result = postgres.execInContainer("psql", "-U", postgres.getUsername(), "-d", database,
                "-XAt", "-v", "ON_ERROR_STOP=1", "-c", query);
        assertThat(result.getExitCode()).as(result.getStderr()).isZero();
        return result.getStdout();
    }

    @Test
    void generateAndRestore() throws Exception {
        Files.createDirectories(output);
        var command = new ProcessBuilder(System.getProperty("demo.python", "python3"),
                "../scripts/demo.py", Integer.toString(port), output.toString());
        command.environment().put("DEMO_SETUP", setup);
        command.environment().put("PYTHONUTF8", "1");
        command.redirectErrorStream(true).redirectOutput(output.resolve("progress.log").toFile());
        System.out.println("Demo output " + output);
        assertThat(command.start().waitFor()).as(output.resolve("progress.log").toString()).isZero();
        reminders.deliver();
        String source = postgres.getDatabaseName();
        var copy = postgres.execInContainer("pg_dump", "-U", postgres.getUsername(), "-Fc", "-f", "/tmp/demo.dump", source);
        assertThat(copy.getExitCode()).as(copy.getStderr()).isZero();
        sql(source, "CREATE DATABASE restored");
        var restore = postgres.execInContainer("pg_restore", "-U", postgres.getUsername(),
                "--exit-on-error", "--no-owner", "--no-privileges", "-d", "restored", "/tmp/demo.dump");
        assertThat(restore.getExitCode()).as(restore.getStderr()).isZero();
        String tables = sql(source, "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1");
        assertThat(sql("restored", "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1")).isEqualTo(tables);
        String query = tables.lines().map(table -> "SELECT '" + table
                + "',count(*),md5(string_agg(to_jsonb(t)::text, '' ORDER BY to_jsonb(t)::text)) FROM " + table + " t")
                .collect(java.util.stream.Collectors.joining(" UNION ALL ")) + " ORDER BY 1";
        assertThat(sql("restored", query)).isEqualTo(sql(source, query));
        postgres.copyFileFromContainer("/tmp/demo.dump", output.resolve("demo.dump").toString());
        Files.writeString(output.resolve("counts.txt"), sql("restored", query));
    }
}
