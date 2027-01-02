package cz.jpmad.springprojecttemplate.service.conversation;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.conversation.ConversationDtos.*;
import cz.jpmad.springprojecttemplate.repository.ClubRepository;
import cz.jpmad.springprojecttemplate.repository.ConversationRepository;
import cz.jpmad.springprojecttemplate.service.user.CurrentAccountService;
import org.junit.jupiter.api.Test;

import java.time.*;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class ConversationServiceTests {
    private final UUID author = UUID.randomUUID();
    private final UUID thread = UUID.randomUUID();
    private final UUID id = UUID.randomUUID();
    private final OffsetDateTime now = OffsetDateTime.parse("2026-06-30T22:05:00Z");
    private final LocalDate today = LocalDate.of(2026, 7, 1);
    private final ConversationRepository messages = mock(ConversationRepository.class);
    private final ConversationService service = new ConversationService(mock(ClubRepository.class),
            mock(CurrentAccountService.class), messages, Clock.fixed(now.toInstant(), ZoneOffset.UTC));

    private void archive() {
        var team = new Team(UUID.randomUUID(), "Junioři", "2025/26");
        var archived = new Conversation(thread, "Odjezd", team, author, now.minusDays(2), true, 0);
        when(messages.accessible(author, thread, today)).thenReturn(archived);
    }

    @Test
    void retryAfterSeasonClosureRecoversReceiptWithoutSendingAgain() {
        archive();
        var original = new Message(id, author, "Trenér", now.minusMinutes(10), "Sraz v osm", false);
        when(messages.sentMessage(author, thread, id)).thenReturn(Optional.of(original));
        var result = service.send(author, thread, new Send(id, "Sraz v osm"));
        assertThat(result).isEqualTo(new SendResult(original, false));
        verify(messages, never()).send(any(), any(), any(), any(), any());
    }

    @Test
    void unsentOfflineMessageCannotBeInsertedAfterSeasonClosure() {
        archive();
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> service.send(author, thread, new Send(id, "Sraz v osm")))
                .satisfies(e -> assertThat(e.code()).isEqualTo("CONVERSATION_READ_ONLY"));
        verify(messages, never()).send(any(), any(), any(), any(), any());
    }

    @Test
    void olderMessageCursorCannotBeCombinedWithPageOffset() {
        archive();
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> service.messages(author, thread, 1, 20, id, null))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("page"));
        verify(messages, never()).messages(any(), any(), any(), anyInt(), anyInt(), any(), any());
    }

    @Test
    void archivedHistoryCanStillLoadEarlierMessagesAtPragueSeasonBoundary() {
        archive();
        service.messages(author, thread, 0, 20, id, null);
        verify(messages).messages(author, thread, today, 0, 20, id, null);
    }
}
