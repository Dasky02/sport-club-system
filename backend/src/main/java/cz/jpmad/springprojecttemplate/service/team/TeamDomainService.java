package cz.jpmad.springprojecttemplate.service.team;

import cz.jpmad.springprojecttemplate.service.ClubTime;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.person.dto.PersonRequest;
import cz.jpmad.springprojecttemplate.api.person.dto.PersonResponse;
import cz.jpmad.springprojecttemplate.api.team.dto.TeamDtos.*;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.model.user.enums.Role;
import cz.jpmad.springprojecttemplate.repository.*;
import cz.jpmad.springprojecttemplate.service.user.ClubAccessService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.NoSuchElementException;
import java.util.List;
import java.util.UUID;

import static cz.jpmad.springprojecttemplate.service.PageValidation.validatePage;

@Service
@Transactional
@RequiredArgsConstructor
public class TeamDomainService {
    private final ClubAccessService access;
    private final TeamDomainRepository data;
    private final AuditRepository audit;
    private final StatisticRepository statistics;
    private final Clock clock;

    private LocalDate today() {
        return ClubTime.date(clock.instant());
    }

    private boolean admin(User u) {
        return u.getRole() == Role.ADMIN;
    }

    private String name(String value, String field) {
        if (value == null || value.isBlank()) {
            throw ApiException.invalidField(field, "Vyplňte název.");
        }
        return value.strip();
    }

    private void conflict(String code, String message) {
        throw new ApiException(HttpStatus.CONFLICT, code, message);
    }

    private void open(SeasonResponse s) {
        if (s.archived()) {
            conflict("CONFIGURATION_LOCKED", "Sezóna je archivovaná.");
        }
    }

    private void open(TeamSeasonResponse ts) {
        if (ts.archived()) {
            conflict("CONFIGURATION_LOCKED", "Sezóna je archivovaná.");
        }
    }

    private void activeSport(UUID id) {
        if (!data.sportActive(id)) {
            conflict("STATE_CONFLICT", "Sport není aktivní.");
        }
    }

    private void dates(LocalDate from, LocalDate to) {
        if (from == null || to == null || !to.isAfter(from)) {
            throw ApiException.invalidField("endsOn", "Konec musí následovat po začátku.");
        }
    }

    public Page<SeasonResponse> seasons(UUID actor, int page, int size) {
        access.requireAdminForRead(actor);
        validatePage(page, size);
        return data.seasons(page, size);
    }

    public SeasonResponse createSeason(UUID actor, SeasonRequest r) {
        access.requireAdminForWrite(actor);
        dates(r.startsOn(), r.endsOn());
        UUID id = UUID.randomUUID();
        String n = name(r.name(), "name");
        if (data.seasonNameUsed(n, id)) {
            conflict("DUPLICATE_RESOURCE", "Název sezóny už existuje.");
        }
        data.insertSeason(id, n, r.startsOn(), r.endsOn());
        audit.record(actor, "SEASON_CREATED", "seasons", id);
        return data.season(id);
    }

    public SeasonResponse updateSeason(UUID actor, UUID id, SeasonPatch r) {
        access.requireAdminForWrite(actor);
        var old = data.season(id);
        open(old);
        LocalDate from = r.startsOn() == null ? old.startsOn() : r.startsOn(),
                to = r.endsOn() == null ? old.endsOn() : r.endsOn();
        dates(from, to);
        if ((!from.equals(old.startsOn()) || !to.equals(old.endsOn())) && data.seasonUsed(id)) {
            conflict("CONFIGURATION_LOCKED", "Hranice používané sezóny nelze měnit.");
        }
        String n = r.name() == null ? old.name() : name(r.name(), "name");
        if (data.seasonNameUsed(n, id)) {
            conflict("DUPLICATE_RESOURCE", "Název sezóny už existuje.");
        }
        data.updateSeason(id, n, from, to);
        audit.record(actor, "SEASON_UPDATED", "seasons", id);
        return data.season(id);
    }

    public Page<ArchiveBlocker> archiveBlockers(UUID actor, UUID id, int page, int size) {
        access.requireAdminForRead(actor);
        validatePage(page, size);
        data.season(id);
        return data.archiveBlockers(id, page, size);
    }

    public SeasonResponse archiveSeason(UUID actor, UUID id) {
        access.requireAdminForWrite(actor);
        var old = data.season(id);
        if (!old.archived()) {
            if (data.hasArchiveBlockers(id)) {
                conflict("SEASON_HAS_OPEN_EVENTS", "Před archivací uzavřete rozpracované akce sezóny.");
            }
            data.archiveSeason(id);
            audit.record(actor, "SEASON_ARCHIVED", "seasons", id);
        }
        return data.season(id);
    }

    public Page<TeamResponse> teams(UUID actor, UUID sport, int page, int size) {
        access.requireAdminForRead(actor);
        validatePage(page, size);
        return data.teams(sport, page, size);
    }

    public TeamResponse createTeam(UUID actor, TeamRequest r) {
        access.requireAdminForWrite(actor);
        activeSport(r.sportId());
        UUID id = UUID.randomUUID();
        data.insertTeam(id, r.sportId(), name(r.name(), "name"), r.isClubTeam());
        audit.record(actor, "TEAM_CREATED", "teams", id);
        return data.team(id);
    }

    public TeamResponse updateTeam(UUID actor, UUID id, TeamPatch r) {
        access.requireAdminForWrite(actor);
        var old = data.team(id);
        UUID sport = r.sportId() == null ? old.sportId() : r.sportId();
        boolean club = r.isClubTeam() == null ? old.isClubTeam() : r.isClubTeam();
        boolean changed = !sport.equals(old.sportId()) || club != old.isClubTeam();
        if (changed && data.teamUsed(id)) {
            conflict("CONFIGURATION_LOCKED", "Sport ani příslušnost používaného týmu nelze měnit.");
        }
        if (!sport.equals(old.sportId())) {
            activeSport(sport);
        }
        data.updateTeam(id, sport, r.name() == null ? old.name() : name(r.name(), "name"), club);
        audit.record(actor, "TEAM_UPDATED", "teams", id);
        return data.team(id);
    }

    public Page<TeamSeasonResponse> teamSeasons(
            UUID actor, UUID season, UUID sport, int page, int size) {
        var u = access.requireCompleteForRead(actor);
        validatePage(page, size);
        LocalDate day = today();
        if (!admin(u) && !data.hasTeams(u.getId(), u.getPersonId(), day)) {
            throw new AccessDeniedException("Access denied");
        }
        return data.teamSeasons(
                u.getId(), u.getPersonId(), day, admin(u), season, sport, page, size);
    }

    private TeamSeasonResponse readableTeam(User u, UUID id, LocalDate day) {
        if (!admin(u) && !data.canReadTeam(id, u.getId(), u.getPersonId(), day)) {
            throw new NoSuchElementException();
        }
        return data.teamSeason(id);
    }

    public TeamSeasonResponse teamSeason(UUID actor, UUID id) {
        return readableTeam(access.requireCompleteForRead(actor), id, today());
    }

    public TeamSeasonResponse createTeamSeason(UUID actor, TeamSeasonRequest r) {
        access.requireAdminForWrite(actor);
        var season = data.season(r.seasonId());
        open(season);
        var team = data.team(r.teamId());
        activeSport(team.sportId());
        if (data.pairUsed(r.teamId(), r.seasonId())) {
            conflict("DUPLICATE_RESOURCE", "Tým je v sezóně už založen.");
        }
        UUID id = UUID.randomUUID();
        data.insertTeamSeason(id, r.teamId(), r.seasonId(), name(r.displayName(), "displayName"));
        audit.record(actor, "TEAM_SEASON_CREATED", "team_seasons", id);
        return data.teamSeason(id);
    }

    public TeamSeasonResponse updateTeamSeason(UUID actor, UUID id, TeamSeasonPatch r) {
        access.requireAdminForWrite(actor);
        open(data.teamSeason(id));
        data.renameTeamSeason(id, name(r.displayName(), "displayName"));
        audit.record(actor, "TEAM_SEASON_UPDATED", "team_seasons", id);
        return data.teamSeason(id);
    }

    public RosterProfile rosterProfile(UUID actor, UUID team, UUID player) {
        LocalDate day = today();
        var current = requireRosterPlayer(actor, team, player, day);
        var scope = new StatisticRepository.Scope(player, team, null, null);
        var values = statistics.aggregate(scope, List.of(current.sportId())).stream()
                .filter(row -> !"0".equals(row.sampleCount())).toList();
        return new RosterProfile(data.periods(team, player, day), values);
    }

    public List<RosterPerformance> performance(UUID actor, UUID team, UUID player) {
        requireRosterPlayer(actor, team, player, today());
        return data.performance(team, player);
    }

    private TeamSeasonResponse requireRosterPlayer(UUID actor, UUID team, UUID player, LocalDate day) {
        var user = access.requireCompleteForRead(actor);
        var current = readableTeam(user, team, day);
        if (!data.onRoster(team, player, day)) throw new NoSuchElementException();
        return current;
    }

    public Page<RosterResponse> roster(UUID actor, UUID id, LocalDate on, int page, int size) {
        var u = access.requireCompleteForRead(actor);
        LocalDate day = today();
        readableTeam(u, id, day);
        validatePage(page, size);
        if (on != null && !on.equals(day) && !admin(u)) {
            throw new AccessDeniedException("Access denied");
        }
        return data.roster(id, on == null ? day : on, page, size);
    }

    public Page<PersonResponse> persons(UUID actor, int page, int size) {
        access.requireAdminForRead(actor);
        validatePage(page, size);
        return data.persons(page, size);
    }

    public PersonResponse person(UUID actor, UUID id) {
        access.requireAdminForRead(actor);
        return data.person(id);
    }

    private void personValid(PersonRequest r, boolean requiresDob, LocalDate day) {
        if (requiresDob && r.birthDate() == null) {
            throw ApiException.invalidField("birthDate", "Hráč vyžaduje datum narození.");
        }
        if (r.birthDate() != null && r.birthDate().isAfter(day)) {
            throw ApiException.invalidField("birthDate", "Datum narození nesmí být v budoucnosti.");
        }
    }

    private String optional(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private UUID insertPerson(PersonRequest r, LocalDate day) {
        personValid(r, false, day);
        UUID id = UUID.randomUUID();
        data.insertPerson(
                id,
                name(r.firstName(), "firstName"),
                name(r.lastName(), "lastName"),
                r.birthDate(),
                optional(r.email()),
                cz.jpmad.springprojecttemplate.service.person.Phone.normalize(r.phone()));
        return id;
    }

    public PersonResponse createPerson(UUID actor, PersonRequest r) {
        access.requireAdminForWrite(actor);
        UUID id = insertPerson(r, today());
        audit.record(actor, "PERSON_CREATED", "persons", id);
        return data.person(id);
    }

    public PersonResponse updatePerson(UUID actor, UUID id, PersonRequest r) {
        access.requireAdminForWrite(actor);
        data.person(id);
        personValid(r, data.ownPlayer(id).isPresent(), today());
        data.updatePerson(
                id,
                name(r.firstName(), "firstName"),
                name(r.lastName(), "lastName"),
                r.birthDate(),
                optional(r.email()),
                cz.jpmad.springprojecttemplate.service.person.Phone.normalize(r.phone()));
        audit.record(actor, "PERSON_UPDATED", "persons", id);
        return data.person(id);
    }

    public Page<PlayerResponse> players(UUID actor, int page, int size) {
        access.requireAdminForRead(actor);
        validatePage(page, size);
        return data.players(page, size);
    }

    public PlayerResponse createPlayer(UUID actor, PlayerRequest r) {
        access.requireAdminForWrite(actor);
        LocalDate day = today();
        UUID person;
        if ((r.personId() != null) == (r.person() != null)) {
            throw ApiException.invalidField("personId", "Vyberte právě jednu možnost identity.");
        }
        if (r.person() != null) {
            personValid(r.person(), true, day);
            person = insertPerson(r.person(), day);
            audit.record(actor, "PERSON_CREATED", "persons", person);
        } else {
            person = r.personId();
            if (data.person(person).birthDate() == null) {
                throw ApiException.invalidField("birthDate", "Hráč vyžaduje datum narození.");
            }
        }
        if (data.ownPlayer(person).isPresent()) {
            conflict("DUPLICATE_RESOURCE", "Osoba již má hráčský profil.");
        }
        UUID id = UUID.randomUUID();
        data.insertPlayer(id, person);
        audit.record(actor, "PLAYER_CREATED", "player_profiles", id);
        return data.player(id);
    }

    private PlayerResponse readablePlayer(User u, UUID id, LocalDate day) {
        var p = data.player(id);
        if (!admin(u)
                && !p.personId().equals(u.getPersonId())
                && !data.coachCanReadPlayer(id, u.getId(), day)
                && !data.parentCanReadPlayer(id, u.getPersonId())) {
            throw new NoSuchElementException();
        }
        return p;
    }

    public PlayerBasicResponse player(UUID actor, UUID id) {
        var p = readablePlayer(access.requireCompleteForRead(actor), id, today());
        return new PlayerBasicResponse(p.id(), p.firstName(), p.lastName());
    }

    public Page<PlayerHistoryResponse> playerHistory(UUID actor, UUID id, int page, int size) {
        var u = access.requireCompleteForRead(actor);
        LocalDate day = today();
        var p = readablePlayer(u, id, day);
        validatePage(page, size);
        return data.playerHistory(
                id,
                u.getId(),
                day,
                admin(u)
                        || p.personId().equals(u.getPersonId())
                        || data.parentCanReadPlayer(id, u.getPersonId()),
                page,
                size);
    }
}
