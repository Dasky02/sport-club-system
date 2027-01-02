package cz.jpmad.springprojecttemplate.api.conversation;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class ConversationDtos {
    private ConversationDtos() {}

    public record Create(
            @NotNull UUID teamSeasonId,
            @NotBlank @Size(max = 160) String title,
            Boolean rosterTitle,
            @NotNull @Size(min = 1) List<@NotNull UUID> participantIds) {}

    public record AddParticipant(@NotNull UUID userId) {}

    public record ReadMessages(@NotNull @Size(min = 1, max = 100) List<@NotNull UUID> messageIds) {}

    public record Send(
            UUID id,
            @NotBlank @Size(max = 5000) @JsonDeserialize(using = MessageText.class) String body) {}

    public record SendResult(Message message, boolean created) {}

    public static final class MessageText extends ValueDeserializer<String> {
        @Override
        public String deserialize(JsonParser parser, DeserializationContext context) {
            if (!parser.hasToken(JsonToken.VALUE_STRING)) {
                return context.reportInputMismatch(this, "Message body must be text.");
            }
            return parser.getString();
        }
    }

    public record Team(UUID teamSeasonId, String name, String seasonName) {}

    public record Candidate(UUID userId, String displayName) {}

    public record Participant(UUID userId, String displayName, OffsetDateTime joinedAt) {}

    public record Conversation(
            UUID id,
            String title,
            Team team,
            UUID createdBy,
            OffsetDateTime createdAt,
            boolean readOnly,
            long unreadCount) {}

    public record Detail(
            Conversation conversation,
            List<Participant> participants,
            boolean canManageParticipants) {}

    public record Message(
            UUID id, UUID authorId, String authorName, OffsetDateTime sentAt, String body, boolean unread) {}
}
