package cz.jpmad.springprojecttemplate.service.result;

import static cz.jpmad.springprojecttemplate.service.PageValidation.validatePage;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.FieldErrorResponse;
import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos;
import cz.jpmad.springprojecttemplate.api.competition.dto.MatchFormatDtos;
import cz.jpmad.springprojecttemplate.api.event.EventDtos;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.*;
import cz.jpmad.springprojecttemplate.model.user.enums.Role;
import cz.jpmad.springprojecttemplate.repository.AuditRepository;
import cz.jpmad.springprojecttemplate.repository.ClubRepository;
import cz.jpmad.springprojecttemplate.repository.CompetitionRepository;
import cz.jpmad.springprojecttemplate.repository.EventRepository;
import cz.jpmad.springprojecttemplate.repository.MatchFormatRepository;
import cz.jpmad.springprojecttemplate.repository.MatchResultRepository.Match;
import cz.jpmad.springprojecttemplate.repository.MatchResultRepository;
import cz.jpmad.springprojecttemplate.service.statistic.MatchStatistics;
import cz.jpmad.springprojecttemplate.service.user.CurrentAccountService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.NoSuchElementException;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
@Transactional
@RequiredArgsConstructor
public class MatchResultService {
    private static final ZoneId CLUB_ZONE = ZoneId.of("Europe/Prague");
    private final Clock clock;
    private final ClubRepository clubs;
    private final CurrentAccountService accounts;
    private final EventRepository events;
    private final MatchResultRepository results;
    private final MatchFormatRepository formats;
    private final CompetitionRepository competitions;
    private final MatchScoreCalculator calculator;
    private final MatchStatistics statistics;
    private final AuditRepository audit;
    private final JsonMapper json;

    private record Rules(MatchFormatDtos.Configuration format, CompetitionDtos.Configuration competition) {}

    private record Access(
            EventDtos.Event event,
            Match match,
            boolean admin,
            boolean archived,
            OffsetDateTime now) {
        boolean ended() {
            return (event.status() == EventDtos.Status.PUBLISHED
                            || event.status() == EventDtos.Status.COMPLETED)
                    && !now.isBefore(event.schedule().endsAt());
        }
    }

    public ResultHistory history(UUID actor, UUID eventId, int page, int size) {
        Access access = access(actor, eventId, false);
        validatePage(page, size);
        return view(access, page, size);
    }

    public ResultHistory save(UUID actor, UUID eventId, SaveDraft request) {
        Access access = mutation(actor, eventId, request.matchVersion());
        Revision base = results.latestFinal(eventId);
        requireBase(base, request.supersedesRevisionId());
        requireEditable(access, base);
        String reason =
                reason(
                        request.correctionReason(),
                        access.archived()
                                || base != null
                                || request.result().decision() != Decision.REGULAR);
        var format = formats.get(access.match().formatId());
        Rules rules = rules(access.match(), format.configuration());
        Score score = calculator.calculate(request.result(), rules.format(), rules.competition());
        Revision draft = results.draft(eventId);
        UUID id = draft == null ? UUID.randomUUID() : draft.id();
        results.saveDraft(
                eventId,
                id,
                draft,
                base,
                actor,
                access.now(),
                reason,
                score,
                request.result().parts(),
                json.writeValueAsString(rules));
        statistics.stage(
                format.sportId(),
                eventId,
                id,
                date(access.event().schedule().startsAt()),
                score.decision(),
                draft == null ? base : draft,
                request.statistics(),
                actor,
                access.now());
        results.bump(access.match());
        audit.record(actor, "MATCH_RESULT_DRAFT_SAVED", "match_result_revisions", id, reason);
        return viewAfterWrite(access);
    }

    public ResultHistory confirm(UUID actor, UUID eventId, UUID revisionId, MatchVersion request) {
        Access access = mutation(actor, eventId, request.matchVersion());
        Revision base = results.latestFinal(eventId);
        requireEditable(access, base);
        Revision draft = results.complete(requireDraft(eventId, revisionId), true);
        requireBase(base, draft.supersedesRevisionId());
        Rules rules = rules(access.match(), formats.get(access.match().formatId()).configuration());
        if (!results.draftMatchesRules(draft.id(), json.writeValueAsString(rules))) {
            throw conflict("RESULT_RULES_CHANGED", "Zkontrolujte aktuální pravidla a uložte návrh znovu.");
        }
        reason(
                draft.correctionReason(),
                access.archived() || base != null || draft.score().decision() != Decision.REGULAR);
        Score planned = draft.score();
        boolean direct = planned.decision() == Decision.REGULAR && draft.parts().isEmpty();
        var input =
                new ResultInput(
                        planned.decision(),
                        planned.ending(),
                        direct ? planned.homeScore() : null,
                        direct ? planned.awayScore() : null,
                        direct ? planned.shootoutWinnerHome() : null,
                        draft.parts());
        if (!planned.equals(calculator.calculate(input, rules.format(), rules.competition()))) {
            throw conflict("STATE_CONFLICT", "Návrh již neodpovídá pravidlům zápasu.");
        }
        var attendanceIssues = results.attendanceIssues(
                eventId,
                date(access.event().schedule().startsAt()),
                planned.decision() == Decision.REGULAR);
        if (!attendanceIssues.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "RESULT_ATTENDANCE_INCOMPLETE",
                    "Doplňte údaje účastníků před potvrzením výsledku.", attendanceErrors(attendanceIssues));
        }
        statistics.prepareConfirmation(eventId, draft, date(access.event().schedule().startsAt()));
        results.lockConfiguration(access.match(), access.now());
        results.confirm(draft.id(), actor, access.now());
        results.setActive(access.match(), draft.id());
        if (access.event().status() == EventDtos.Status.PUBLISHED && !access.archived()) {
            events.setStatus(eventId, EventDtos.Status.COMPLETED);
            audit.record(actor, "EVENT_COMPLETED", "events", eventId);
        }
        audit.record(
                actor,
                "MATCH_RESULT_CONFIRMED",
                "match_result_revisions",
                draft.id(),
                draft.correctionReason());
        return viewAfterWrite(access);
    }

    public ResultHistory discard(UUID actor, UUID eventId, UUID revisionId, MatchVersion request) {
        Access access = mutation(actor, eventId, request.matchVersion());
        requireEditable(access, results.latestFinal(eventId));
        Revision draft = requireDraft(eventId, revisionId);
        results.discardDraft(draft.id());
        results.bump(access.match());
        audit.record(actor, "MATCH_RESULT_DRAFT_DISCARDED", "match_result_revisions", draft.id());
        return viewAfterWrite(access);
    }

    public ResultHistory annul(UUID actor, UUID eventId, Annul request) {
        Access access = mutation(actor, eventId, request.matchVersion());
        Revision base = results.latestFinal(eventId);
        requireEditable(access, base);
        requireBase(base, request.supersedesRevisionId());
        if (access.match().activeRevisionId() == null || results.draft(eventId) != null) {
            throw conflict(
                    "STATE_CONFLICT", "Anulování vyžaduje platný výsledek a žádný otevřený návrh.");
        }
        String reason = reason(request.correctionReason(), true);
        UUID id = UUID.randomUUID();
        results.annul(eventId, id, base, actor, access.now(), reason);
        results.setActive(access.match(), null);
        audit.record(actor, "MATCH_RESULT_ANNULLED", "match_result_revisions", id, reason);
        return viewAfterWrite(access);
    }

    private Access access(UUID actor, UUID eventId, boolean write) {
        if (write) {
            clubs.lockForWrite();
        } else {
            clubs.lockForRead();
        }
        var user = accounts.requireComplete(actor);
        var now = clock.instant().atOffset(ZoneOffset.UTC);
        var event = events.event(user, date(now), eventId).orElseThrow(NoSuchElementException::new);
        var match = results.match(eventId);
        var season = events.season(event.seasonId()).orElseThrow(NoSuchElementException::new);
        return new Access(event, match, user.getRole() == Role.ADMIN, season.archived(), now);
    }

    private Access mutation(UUID actor, UUID eventId, String version) {
        Access access = access(actor, eventId, true);
        if (!access.event().canManage() || access.archived() && !access.admin()) {
            throw new AccessDeniedException("Access denied");
        }
        if (!access.match().version().equals(version)) {
            throw conflict(
                    "OPTIMISTIC_LOCK_CONFLICT", "Výsledek byl mezitím změněn. Obnovte údaje.");
        }
        if (Long.toString(Long.MAX_VALUE).equals(version)) {
            throw conflict("STATE_CONFLICT", "Verzi výsledku již nelze zvýšit.");
        }
        return access;
    }

    private boolean editable(Access access, Revision base) {
        return access.event().canManage()
                && access.ended()
                && (!access.archived()
                        || access.admin()
                                && (base != null
                                        || access.event().status() == EventDtos.Status.COMPLETED));
    }

    private void requireEditable(Access access, Revision base) {
        if (!editable(access, base)) {
            throw conflict(
                    "STATE_CONFLICT", "Výsledek lze spravovat až po skončení zveřejněného zápasu.");
        }
    }

    private Revision requireDraft(UUID eventId, UUID revisionId) {
        Revision draft = results.draft(eventId);
        if (draft == null || !draft.id().equals(revisionId)) {
            throw new NoSuchElementException();
        }
        return draft;
    }

    private void requireBase(Revision base, UUID expectedId) {
        if (!Objects.equals(base == null ? null : base.id(), expectedId)) {
            throw conflict(
                    "RESULT_BASE_CONFLICT", "Oprava musí navazovat na poslední konečnou revizi.");
        }
    }

    private Rules rules(Match match, MatchFormatDtos.Configuration format) {
        var competition =
                match.competitionId() == null
                        ? null
                        : competitions.configuration(match.competitionId());
        return new Rules(format, competition);
    }

    private ResultHistory viewAfterWrite(Access access) {
        return view(
                new Access(
                        access.event(),
                        results.match(access.match().eventId()),
                        access.admin(),
                        access.archived(),
                        access.now()),
                0,
                20);
    }

    private ResultHistory view(Access access, int page, int size) {
        Match match = access.match();
        boolean staff = access.event().canManage();
        Revision base = results.latestFinal(match.eventId());
        boolean canEdit = editable(access, base);
        Revision draft = staff ? results.complete(results.draft(match.eventId()), true) : null;
        var format = canEdit ? formats.get(match.formatId()) : null;
        return new ResultHistory(
                staff ? match.version() : null,
                staff && base != null ? base.id() : null,
                canEdit,
                canEdit && match.activeRevisionId() != null && draft == null,
                canEdit && (access.archived() || base != null),
                format == null ? null : format.configuration(),
                draft,
                results.active(match, staff),
                results.history(match.eventId(), staff, page, size),
                format == null
                        ? null
                        : statistics.options(
                                format.sportId(),
                                match.eventId(),
                                date(access.event().schedule().startsAt())),
                canEdit && draft != null
                        ? results.attendanceIssues(match.eventId(), date(access.event().schedule().startsAt()),
                                draft.score().decision() == Decision.REGULAR)
                        : List.of());
    }

    private static List<FieldErrorResponse> attendanceErrors(List<AttendanceIssue> issues) {
        var errors = new ArrayList<FieldErrorResponse>();
        for (var issue : issues) {
            String field = "participants." + issue.playerId();
            if (issue.missingAttendance()) {
                errors.add(new FieldErrorResponse(field + ".attendance", "REQUIRED", "Chybí docházka."));
            }
            if (issue.missingPlayed()) {
                errors.add(new FieldErrorResponse(field + ".played", "REQUIRED", "Chybí údaj o nastoupení."));
            }
            if (issue.invalidMembership()) {
                errors.add(new FieldErrorResponse(field + ".membership", "INVALID_VALUE", "Chybí platné členství v týmu ke dni zápasu."));
            }
        }
        return errors;
    }

    private static String reason(String value, boolean required) {
        if (value != null && !value.isBlank()) {
            return value.strip();
        }
        if (required) {
            throw ApiException.invalidField(
                    "correctionReason", "Vyplňte důvod opravy, kontumace nebo anulování.");
        }
        return null;
    }

    private static LocalDate date(OffsetDateTime time) {
        return time.atZoneSameInstant(CLUB_ZONE).toLocalDate();
    }

    private static ApiException conflict(String code, String message) {
        return new ApiException(HttpStatus.CONFLICT, code, message);
    }
}
