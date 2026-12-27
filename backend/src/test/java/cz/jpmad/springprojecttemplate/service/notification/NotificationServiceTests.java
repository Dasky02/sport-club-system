package cz.jpmad.springprojecttemplate.service.notification;

import cz.jpmad.springprojecttemplate.api.event.EventDtos.Notification;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.NotificationType;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.repository.NotificationRepository;
import cz.jpmad.springprojecttemplate.service.user.ClubAccessService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class NotificationServiceTests {
    private final UUID recipient = UUID.randomUUID();
    private final UUID id = UUID.randomUUID();
    private final User user = mock(User.class);
    private final ClubAccessService access = mock(ClubAccessService.class);
    private final NotificationRepository inbox = mock(NotificationRepository.class);
    private final OffsetDateTime now = OffsetDateTime.parse("2026-06-30T22:00:04Z");
    private final LocalDate today = LocalDate.of(2026, 7, 1);
    private final NotificationService service = new NotificationService(
            access, inbox, Clock.fixed(now.toInstant(), ZoneOffset.UTC));

    @BeforeEach
    void signedIn() {
        when(access.requireCompleteForWrite(recipient)).thenReturn(user);
    }

    @Test
    void delayedBulkDeleteKeepsOriginalCutoffButChecksMembershipOnNewDay() {
        var beforeMidnight = now.minusSeconds(10);
        service.delete(recipient, null, beforeMidnight);
        verify(inbox).delete(user, today, null, beforeMidnight);
    }

    @Test
    void staleTabCannotDeleteNoticeAfterLosingVisibility() {
        when(inbox.notification(user, today, id)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.delete(recipient, id, null))
                .isInstanceOf(NoSuchElementException.class);
        verify(inbox, never()).delete(any(), any(), any(), any());
    }

    @Test
    void readFromStaleTabCannotRecreateReceiptForRemovedNotice() {
        when(inbox.notification(user, today, id)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.markRead(recipient, id))
                .isInstanceOf(NoSuchElementException.class);
        verify(inbox, never()).read(any(), any(), any());
    }

    @Test
    void readingYesterdayNoticeUsesCurrentVisibilityAndActualReadInstant() {
        var notice = new Notification(id, NotificationType.EVENT_CHANGED, UUID.randomUUID(), null,
                "Změna tréninku", "Nový čas začátku", now.minusHours(1), null);
        when(inbox.notification(user, today, id)).thenReturn(Optional.of(notice));
        service.markRead(recipient, id);
        verify(inbox).read(recipient, id, now);
    }
}
