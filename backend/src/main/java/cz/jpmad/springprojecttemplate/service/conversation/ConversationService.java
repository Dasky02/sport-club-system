package cz.jpmad.springprojecttemplate.service.conversation;

import static cz.jpmad.springprojecttemplate.service.PageValidation.validatePage;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.conversation.ConversationDtos.*;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.UnreadCount;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.repository.ClubRepository;
import cz.jpmad.springprojecttemplate.repository.ConversationRepository;
import cz.jpmad.springprojecttemplate.service.user.CurrentAccountService;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class ConversationService {
    private static final ZoneId CLUB_ZONE = ZoneId.of("Europe/Prague");
    private final ClubRepository clubs;
    private final CurrentAccountService accounts;
    private final ConversationRepository conversations;
    private final Clock clock;

    private record Access(UUID actor, LocalDate today, OffsetDateTime now) {}

    private Access access(UUID actor, boolean write) {
        if (write) clubs.lockForWrite();
        else clubs.lockForRead();
        accounts.requireComplete(actor);
        var now = clock.instant();
        return new Access(actor,now.atZone(CLUB_ZONE).toLocalDate(),now.atOffset(ZoneOffset.UTC));
    }

    public Page<Team> teams(UUID actor, int page, int size) {
        var scope = access(actor,false);
        validatePage(page, size);
        return conversations.teams(actor,scope.today(),page,size);
    }

    public Page<Candidate> teamCandidates(UUID actor, UUID team, UUID playerId, int page, int size) {
        var scope = access(actor,false);
        requireOpenTeam(scope,team);
        validatePage(page, size);
        return conversations.candidates(actor,team,null,playerId,scope.today(),page,size);
    }

    public Page<Conversation> list(UUID actor, int page, int size) {
        var scope = access(actor,false);
        validatePage(page, size);
        return conversations.list(actor,scope.today(),page,size);
    }

    public UnreadCount unread(UUID actor) {
        var scope = access(actor, false);
        return new UnreadCount(conversations.unread(actor, scope.today()));
    }

    public void read(UUID actor, UUID id, ReadMessages request) {
        var scope = access(actor, true);
        accessible(scope, id);
        conversations.read(actor, id, request.messageIds());
    }

    public Detail detail(UUID actor, UUID id) {
        return detail(access(actor,false),id);
    }

    public Detail create(UUID actor, Create request) {
        var scope = access(actor,true);
        requireOpenTeam(scope,request.teamSeasonId());
        var invitees = new HashSet<>(request.participantIds());
        if (invitees.contains(actor) || invitees.size()!=request.participantIds().size()) {
            throw ApiException.invalidField("participantIds","Vyberte různé účastníky mimo svůj vlastní účet.");
        }
        if (!conversations.eligibleInvitees(actor,request.teamSeasonId(),invitees,scope.today())) {
            throw new NoSuchElementException();
        }
        UUID id = UUID.randomUUID();
        conversations.create(id,request,actor,scope.now(),scope.today());
        return detail(scope,id);
    }

    public Page<Candidate> candidates(UUID actor, UUID id, int page, int size) {
        var scope = access(actor,false);
        Conversation conversation = managed(scope,id);
        validatePage(page, size);
        return conversations.candidates(actor,conversation.team().teamSeasonId(),id,null,scope.today(),page,size);
    }

    public Detail add(UUID actor, UUID id, AddParticipant request) {
        var scope = access(actor,true);
        Conversation conversation = managed(scope,id);
        if (!conversations.eligibleInvitees(actor,conversation.team().teamSeasonId(),List.of(request.userId()),scope.today())) {
            throw new NoSuchElementException();
        }
        conversations.reconcileParticipant(scope.now(), conversation.team().teamSeasonId(), request.userId());
        if (!conversations.join(id,request.userId(),scope.now(),scope.today())) {
            throw new ApiException(HttpStatus.CONFLICT,"CONVERSATION_PARTICIPATION_EXISTS",
                    "Tento účet je již účastníkem konverzace.");
        }
        return detail(scope,id);
    }

    public void remove(UUID actor, UUID id, UUID userId) {
        var scope = access(actor,true);
        if (actor.equals(userId)) accessible(scope,id);
        else managed(scope,id);
        if (!conversations.leave(id,userId,scope.now(),scope.today())) throw new NoSuchElementException();
    }

    public Page<Message> messages(UUID actor, UUID id, int page, int size, UUID before, UUID after) {
        var scope = access(actor,false);
        accessible(scope,id);
        validatePage(page, size);
        if (before != null && after != null || page != 0 && (before != null || after != null)) {
            throw ApiException.invalidField("page", "Použijte buď stránku, nebo jeden kurzor zpráv.");
        }
        return conversations.messages(actor, id, scope.today(), page, size, before, after);
    }

    public SendResult send(UUID actor, UUID id, Send request) {
        var scope = access(actor,true);
        var conversation = accessible(scope,id);
        String body = request.body().strip();
        if (request.id() != null) {
            var existing = conversations.sentMessage(actor, id, request.id());
            if (existing.isPresent()) {
                if (!existing.get().body().equals(body)) throw messageIdConflict();
                return new SendResult(existing.get(), false);
            }
        }
        requireWritable(conversation);
        UUID message = request.id() == null ? UUID.randomUUID() : request.id();
        return new SendResult(
                conversations.send(actor, id, message, body, scope.now())
                        .orElseThrow(ConversationService::messageIdConflict),
                true);
    }

    private static ApiException messageIdConflict() {
        return new ApiException(HttpStatus.CONFLICT, "MESSAGE_ID_CONFLICT",
                "Identifikátor zprávy už byl použit.");
    }

    private void requireOpenTeam(Access scope, UUID team) {
        if (!conversations.teamEligible(scope.actor(),team,scope.today())) throw new NoSuchElementException();
        if (!conversations.teamOpen(team,scope.today())) throw readOnly();
    }

    private Conversation accessible(Access scope, UUID id) {
        return conversations.accessible(scope.actor(),id,scope.today());
    }

    private Conversation managed(Access scope, UUID id) {
        Conversation conversation = accessible(scope,id);
        if (!scope.actor().equals(conversation.createdBy())) throw new AccessDeniedException("Access denied");
        requireWritable(conversation);
        return conversation;
    }

    private Detail detail(Access scope, UUID id) {
        Conversation conversation = accessible(scope,id);
        return new Detail(conversation,conversations.participants(id,scope.today()),
                !conversation.readOnly() && scope.actor().equals(conversation.createdBy()));
    }

    private static void requireWritable(Conversation conversation) {
        if (conversation.readOnly()) throw readOnly();
    }

    private static ApiException readOnly() {
        return new ApiException(HttpStatus.CONFLICT,"CONVERSATION_READ_ONLY","Konverzace sezóny je pouze ke čtení.");
    }

    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(initialDelayString = "PT1H", fixedDelayString = "PT1H")
    public void reconcileElapsedMemberships() {
        clubs.lockForWrite();
        conversations.reconcile(clock.instant().atOffset(ZoneOffset.UTC));
    }
}
