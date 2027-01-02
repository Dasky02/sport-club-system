package cz.jpmad.springprojecttemplate.service.notification;

import cz.jpmad.springprojecttemplate.service.ClubTime;

import static cz.jpmad.springprojecttemplate.service.PageValidation.validatePage;

import cz.jpmad.springprojecttemplate.api.event.EventDtos.Notification;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.UnreadCount;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.repository.NotificationRepository;
import cz.jpmad.springprojecttemplate.service.user.ClubAccessService;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.NoSuchElementException;
import java.util.UUID;

@Service
@Transactional
@RequiredArgsConstructor
public class NotificationService {
    private final ClubAccessService access;
    private final NotificationRepository inbox;
    private final Clock clock;

    public Page<Notification> list(UUID userId, int page, int size) {
        User user = access.requireCompleteForRead(userId);
        LocalDate day = ClubTime.date(clock.instant());
        validatePage(page, size);
        return inbox.notifications(user, day, page, size);
    }

    public UnreadCount unread(UUID userId) {
        User user = access.requireCompleteForRead(userId);
        return new UnreadCount(inbox.unread(user, ClubTime.date(clock.instant())));
    }

    public Notification get(UUID userId, UUID id) {
        User user = access.requireCompleteForRead(userId);
        return visibleNotification(user, ClubTime.date(clock.instant()), id);
    }

    public void delete(UUID userId, UUID id, OffsetDateTime through) {
        User user = access.requireCompleteForWrite(userId);
        LocalDate day = ClubTime.date(clock.instant());
        if (id != null) {
            visibleNotification(user, day, id);
        }
        inbox.delete(user, day, id, through);
    }

    public void markAllRead(UUID userId) {
        User user = access.requireCompleteForWrite(userId);
        OffsetDateTime now = clock.instant().atOffset(ZoneOffset.UTC);
        inbox.readAll(user, ClubTime.date(now.toInstant()), now);
    }

    public void markRead(UUID userId, UUID id) {
        User user = access.requireCompleteForWrite(userId);
        OffsetDateTime now = clock.instant().atOffset(ZoneOffset.UTC);
        visibleNotification(user, ClubTime.date(now.toInstant()), id);
        inbox.read(userId, id, now);
    }

    private Notification visibleNotification(User user, LocalDate day, UUID id) {
        return inbox.notification(user, day, id).orElseThrow(NoSuchElementException::new);
    }
}
