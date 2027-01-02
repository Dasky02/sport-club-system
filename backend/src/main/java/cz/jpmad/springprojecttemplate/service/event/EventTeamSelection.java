package cz.jpmad.springprojecttemplate.service.event;

import static cz.jpmad.springprojecttemplate.service.event.EventRules.allowed;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.*;
import cz.jpmad.springprojecttemplate.repository.EventRepository;
import cz.jpmad.springprojecttemplate.service.event.EventService.Access;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.*;

@Component
@RequiredArgsConstructor
class EventTeamSelection {
    private final EventRepository data;

    private Team team(UUID id, UUID season) {
        Team team = data.team(id).orElseThrow(NoSuchElementException::new);
        if (!team.seasonId().equals(season)) {
            throw ApiException.invalidField(
                    "teamSeasonIds", "Všechny týmy musí patřit vybrané sezóně.");
        }
        return team;
    }

    private Set<UUID> validateTeamSelection(Access a, List<UUID> teams) {
        if (teams == null) {
            throw ApiException.invalidField("teamSeasonIds", "Vyberte alespoň jeden klubový tým.");
        }
        var assigned = new HashSet<>(teams);
        if (assigned.size() != teams.size()) {
            throw ApiException.invalidField("teamSeasonIds", "Každý tým vyberte jednou.");
        }
        if (!a.admin()) {
            allowed(!assigned.isEmpty());
            for (UUID id : assigned) {
                allowed(data.coaches(a.user(), a.day(), id));
            }
        }
        return assigned;
    }

    void validateNonMatch(Access a, Create request) {
        var assigned = validateTeamSelection(a, request.teamSeasonIds());
        for (UUID id : assigned) {
            if (!team(id, request.seasonId()).clubTeam()) {
                throw ApiException.invalidField(
                        "teamSeasonIds", "Součástí akce mohou být pouze klubové týmy.");
            }
        }
        if (request.match() != null) {
            throw ApiException.invalidField("match", "Údaje o zápasu patří pouze k zápasu.");
        }
        if (assigned.isEmpty()) {
            throw ApiException.invalidField("teamSeasonIds", "Vyberte alespoň jeden klubový tým.");
        }
    }

    Create resolveMatch(Access a, Create request) {
        MatchInput match = request.match();
        if (match == null) {
            throw ApiException.invalidField("match", "Vyberte strany zápasu.");
        }
        if (match.homeTeamSeasonId().equals(match.awayTeamSeasonId())) {
            throw ApiException.invalidField(
                    "match.awayTeamSeasonId", "Domácí a hostující tým musí být různé.");
        }
        Team home = team(match.homeTeamSeasonId(), request.seasonId());
        Team away = team(match.awayTeamSeasonId(), request.seasonId());
        List<UUID> clubSides =
                List.of(home, away).stream().filter(Team::clubTeam).map(Team::id).toList();
        List<UUID> selection =
                request.teamSeasonIds() == null ? clubSides : request.teamSeasonIds();
        Set<UUID> assigned = validateTeamSelection(a, selection);
        if (assigned.size() != clubSides.size() || !assigned.containsAll(clubSides)) {
            throw ApiException.invalidField(
                    "teamSeasonIds", "Týmy akce musí odpovídat klubovým stranám zápasu.");
        }
        if (!home.sportId().equals(away.sportId())) {
            throw ApiException.invalidField(
                    "match.awayTeamSeasonId", "Strany musí hrát stejný sport.");
        }
        UUID format = resolveMatchFormat(match, request.seasonId(), home.sportId());
        return new Create(
                request.seasonId(),
                request.type(),
                request.schedule(),
                clubSides,
                new MatchInput(match.competitionSeasonId(), format, home.id(), away.id()));
    }

    private UUID resolveMatchFormat(MatchInput match, UUID season, UUID sport) {
        UUID requested = match.matchFormatId();
        if (requested != null && data.formatSport(requested).filter(sport::equals).isEmpty()) {
            throw ApiException.invalidField(
                    "match.matchFormatId", "Formát musí patřit sportu zápasu.");
        }
        if (match.competitionSeasonId() != null) {
            return data.competitionMatchFormat(match, season)
                    .filter(format -> requested == null || requested.equals(format))
                    .orElseThrow(
                            () -> ApiException.invalidField(
                                    "match.competitionSeasonId",
                                    "Vyberte ročník s oběma týmy a jeho formátem."));
        }
        if (requested == null) {
            throw ApiException.invalidField(
                    "match.matchFormatId", "Vyberte formát přátelského zápasu.");
        }
        return requested;
    }
}
