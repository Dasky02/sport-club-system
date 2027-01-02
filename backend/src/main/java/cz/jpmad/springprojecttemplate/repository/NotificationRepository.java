package cz.jpmad.springprojecttemplate.repository;

import static cz.jpmad.springprojecttemplate.repository.EventRepository.CAN_READ;
import static cz.jpmad.springprojecttemplate.repository.EventRepository.scope;

import cz.jpmad.springprojecttemplate.api.event.EventDtos.Notification;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.NotificationType;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.model.user.User;

import lombok.RequiredArgsConstructor;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

@Repository
@RequiredArgsConstructor
public class NotificationRepository {
    private final NamedParameterJdbcTemplate jdbc;

    private static final String NOTIFICATIONS =
            """
            FROM notification_deliveries d JOIN notifications n ON n.id=d.notification_id
            JOIN users u ON u.id=d.recipient_id
            LEFT JOIN events e ON e.id=n.event_id
            LEFT JOIN fee_assessments f ON f.id=n.fee_assessment_id
            WHERE d.recipient_id=:actor AND d.deleted_at IS NULL AND (
                (e.id IS NOT NULL AND (%s))
                OR (f.id IS NOT NULL AND :standard AND
                    (:admin OR (n.type IN ('FEE_DUE_SOON','FEE_OVERDUE') AND (%s))))
            )
            """
                    .formatted(CAN_READ, FeeRepository.MEMBER_OR_GUARDIAN);
    private static final RowMapper<Notification> NOTICE =
            (r, i) ->
                    new Notification(
                            r.getObject("id", UUID.class),
                            NotificationType.valueOf(r.getString("type")),
                            r.getObject("event_id", UUID.class),
                            r.getObject("fee_assessment_id", UUID.class),
                            r.getString("title"),
                            r.getString("body"),
                            r.getObject("delivered_at", OffsetDateTime.class),
                            r.getObject("read_at", OffsetDateTime.class));

    public Page<Notification> notifications(User user, LocalDate today, int page, int size) {
        var p = scope(user, today).addValue("size", size).addValue("offset", (long) page * size);
        long total = jdbc.queryForObject("SELECT count(*) " + NOTIFICATIONS, p, Long.class);
        var rows =
                jdbc.query(
                        "SELECT n.*,d.delivered_at,d.read_at "
                                + NOTIFICATIONS
                                + " ORDER BY d.delivered_at DESC,n.id LIMIT :size OFFSET :offset",
                        p,
                        NOTICE);
        return new Page<>(rows, page, size, total);
    }

    public long unread(User user, LocalDate today) {
        return jdbc.queryForObject(
                "SELECT count(*) " + NOTIFICATIONS + " AND d.read_at IS NULL",
                scope(user, today),
                Long.class);
    }

    public Optional<Notification> notification(User user, LocalDate today, UUID id) {
        return jdbc
                .query(
                        "SELECT n.*,d.delivered_at,d.read_at " + NOTIFICATIONS + " AND n.id=:id",
                        scope(user, today).addValue("id", id),
                        NOTICE)
                .stream()
                .findFirst();
    }

    public void delete(User user, LocalDate today, UUID id, OffsetDateTime through) {
        jdbc.update("""
                UPDATE notification_deliveries SET deleted_at=CURRENT_TIMESTAMP
                WHERE recipient_id=:actor AND notification_id IN (
                    SELECT d.notification_id
                """ + NOTIFICATIONS + (through == null ? "" : " AND d.delivered_at<=:through")
                    + (id == null ? ")" : " AND n.id=:id)"),
                scope(user, today).addValue("id", id).addValue("through", through));
    }

    public void readAll(User user, LocalDate today, OffsetDateTime now) {
        jdbc.update(
                """
                UPDATE notification_deliveries SET read_at=GREATEST(:now,delivered_at)
                WHERE recipient_id=:actor AND read_at IS NULL AND notification_id IN (
                    SELECT d.notification_id
                """ + NOTIFICATIONS + ")",
                scope(user, today).addValue("now", now));
    }

    public void read(UUID user, UUID id, OffsetDateTime now) {
        jdbc.update(
                """
                UPDATE notification_deliveries SET read_at=GREATEST(:now,delivered_at)
                WHERE notification_id=:id AND recipient_id=:actor AND read_at IS NULL AND deleted_at IS NULL
                """,
                new MapSqlParameterSource("id", id).addValue("actor", user).addValue("now", now));
    }
}
