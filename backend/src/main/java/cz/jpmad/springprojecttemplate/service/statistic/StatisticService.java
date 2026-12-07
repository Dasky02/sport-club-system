package cz.jpmad.springprojecttemplate.service.statistic;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.api.statistic.StatisticDtos.*;
import cz.jpmad.springprojecttemplate.model.user.enums.Role;
import cz.jpmad.springprojecttemplate.repository.*;
import cz.jpmad.springprojecttemplate.repository.StatisticRepository.Scope;
import cz.jpmad.springprojecttemplate.service.user.CurrentAccountService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.*;

@Service
@Transactional
@RequiredArgsConstructor
public class StatisticService {
    private static final ZoneId CLUB_ZONE = ZoneId.of("Europe/Prague");
    private final ClubRepository clubs;
    private final CurrentAccountService accounts;
    private final SportRepository sports;
    private final TeamDomainRepository teams;
    private final StatisticRepository data;
    private final AuditRepository audit;
    private final Clock clock;

    public Page<Definition> definitions(UUID actor, UUID sport, int page, int size) {
        admin(actor, false);
        checkPage(page, size);
        return data.list(sport, page, size);
    }

    public Page<DefinitionVersion> versions(UUID actor, UUID id, int page, int size) {
        admin(actor, false);
        data.get(id);
        checkPage(page, size);
        return data.versions(id, page, size);
    }

    public Definition create(UUID actor, CreateDefinition input) {
        admin(actor, true);
        var sport = sports.findById(input.sportId()).orElseThrow(NoSuchElementException::new);
        if (!sport.isActive()) {
            throw conflict("STATE_CONFLICT", "Sport není aktivní.");
        }
        var specification = StatisticValues.normalize(input.specification());
        UUID id = UUID.randomUUID();
        data.create(id, input.sportId());
        data.append(id, 1, specification, actor, now());
        audit.record(actor, "STATISTIC_DEFINITION_CREATED", "statistic_definitions", id);
        return data.get(id);
    }

    public Definition append(UUID actor, UUID id, AppendDefinitionVersion input) {
        admin(actor, true);
        var definition = data.get(id);
        version(definition, input.version());
        var specification = StatisticValues.normalize(input.specification());
        var old = definition.current().specification();
        if (old.equals(specification)) {
            return definition;
        }
        if (definition.lockedAt() != null && !StatisticValues.sameMeaning(old, specification)) {
            throw conflict(
                    "CONFIGURATION_LOCKED",
                    "U použité statistiky lze změnit jen název nebo její aktivitu.");
        }
        data.append(
                id,
                Math.incrementExact(definition.current().revision()),
                specification,
                actor,
                now());
        data.activate(id, definition.active());
        audit.record(actor, "STATISTIC_DEFINITION_VERSION_ADDED", "statistic_definitions", id);
        return data.get(id);
    }

    public Definition activate(UUID actor, UUID id, Activation request) {
        admin(actor, true);
        var definition = data.get(id);
        version(definition, request.version());
        if (definition.active() == request.active()) {
            return definition;
        }
        data.activate(id, request.active());
        audit.record(actor, "STATISTIC_DEFINITION_ACTIVITY_CHANGED", "statistic_definitions", id);
        return data.get(id);
    }

    public Statistics player(UUID actor, UUID playerId, UUID season) {
        clubs.lockForRead();
        var user = accounts.requireComplete(actor);
        var player = teams.player(playerId);
        LocalDate day = today();
        List<UUID> allowed = null;
        if (user.getRole() != Role.ADMIN
                && !player.personId().equals(user.getPersonId())
                && !teams.parentCanReadPlayer(playerId, user.getPersonId())) {
            if (!teams.coachCanReadPlayer(playerId, actor, day)) {
                throw new NoSuchElementException();
            }
            allowed = teams.currentCoachTeamIds(actor, day);
            if (allowed.isEmpty()) {
                throw new NoSuchElementException();
            }
        }
        var scope = new Scope(playerId, null, season, allowed);
        return new Statistics(
                data.played(scope),
                null,
                data.aggregate(scope, data.playerSports(scope)),
                data.playerSeasons(new Scope(playerId, null, null, allowed)));
    }

    public Statistics team(UUID actor, UUID teamId) {
        clubs.lockForRead();
        var user = accounts.requireComplete(actor);
        if (user.getRole() != Role.ADMIN
                && !teams.canReadTeam(teamId, actor, user.getPersonId(), today())) {
            throw new NoSuchElementException();
        }
        var team = teams.teamSeason(teamId);
        var values = data.aggregate(new Scope(null, teamId, null, null), List.of(team.sportId()));
        return data.teamTotals(teamId, values);
    }

    private void admin(UUID actor, boolean write) {
        if (write) {
            clubs.lockForWrite();
        } else {
            clubs.lockForRead();
        }
        accounts.requireAdmin(actor);
    }

    private static void version(Definition definition, String expected) {
        if (!definition.version().equals(expected)) {
            throw conflict("OPTIMISTIC_LOCK_CONFLICT", "Definice byla mezitím změněna.");
        }
        if (Long.toString(Long.MAX_VALUE).equals(expected)) {
            throw conflict("STATE_CONFLICT", "Verzi definice již nelze zvýšit.");
        }
    }

    private static void checkPage(int page, int size) {
        if (page < 0) {
            throw ApiException.invalidField("page", "Stránka nesmí být záporná.");
        }
        if (size < 1 || size > 100) {
            throw ApiException.invalidField("size", "Velikost stránky musí být 1–100.");
        }
    }

    private LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), CLUB_ZONE);
    }

    private OffsetDateTime now() {
        return clock.instant().atOffset(ZoneOffset.UTC);
    }

    private static ApiException conflict(String code, String message) {
        return new ApiException(HttpStatus.CONFLICT, code, message);
    }
}
