package cz.jpmad.springprojecttemplate.api.conversation;

import cz.jpmad.springprojecttemplate.api.conversation.ConversationDtos.*;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.UnreadCount;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.service.conversation.ConversationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/conversations")
@RequiredArgsConstructor
public class ConversationController {
    private final ConversationService conversations;

    @GetMapping
    public Page<Conversation> list(
            @AuthenticationPrincipal User user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return conversations.list(user.getId(), page, size);
    }

    @GetMapping("/unread-count")
    public UnreadCount unread(@AuthenticationPrincipal User user) {
        return conversations.unread(user.getId());
    }

    @PostMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void read(@AuthenticationPrincipal User user, @PathVariable UUID id,
                     @Valid @RequestBody ReadMessages request) {
        conversations.read(user.getId(), id, request);
    }

    @GetMapping("/teams")
    public Page<Team> teams(
            @AuthenticationPrincipal User user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return conversations.teams(user.getId(), page, size);
    }

    @GetMapping("/teams/{teamSeasonId}/candidates")
    public Page<Candidate> teamCandidates(
            @AuthenticationPrincipal User user,
            @PathVariable UUID teamSeasonId,
            @RequestParam(required = false) UUID playerId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return conversations.teamCandidates(user.getId(), teamSeasonId, playerId, page, size);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Detail create(@AuthenticationPrincipal User user, @Valid @RequestBody Create request) {
        return conversations.create(user.getId(), request);
    }

    @GetMapping("/{id}")
    public Detail detail(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        return conversations.detail(user.getId(), id);
    }

    @GetMapping("/{id}/candidates")
    public Page<Candidate> candidates(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return conversations.candidates(user.getId(), id, page, size);
    }

    @PostMapping("/{id}/participants")
    @ResponseStatus(HttpStatus.CREATED)
    public Detail add(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody AddParticipant request) {
        return conversations.add(user.getId(), id, request);
    }

    @DeleteMapping("/{id}/participants/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(
            @AuthenticationPrincipal User user, @PathVariable UUID id, @PathVariable UUID userId) {
        conversations.remove(user.getId(), id, userId);
    }

    @GetMapping("/{id}/messages")
    public Page<Message> messages(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) UUID before,
            @RequestParam(required = false) UUID after) {
        return conversations.messages(user.getId(), id, page, size, before, after);
    }

    @PostMapping("/{id}/messages")
    public ResponseEntity<Message> send(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody Send request) {
        var result = conversations.send(user.getId(), id, request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(result.message());
    }
}
