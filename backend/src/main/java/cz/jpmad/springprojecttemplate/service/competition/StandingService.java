package cz.jpmad.springprojecttemplate.service.competition;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos;
import cz.jpmad.springprojecttemplate.api.competition.dto.StandingDtos.*;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.model.user.enums.Role;
import cz.jpmad.springprojecttemplate.repository.*;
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
public class StandingService {
    private static final ZoneId CLUB_ZONE = ZoneId.of("Europe/Prague");
    private final ClubRepository clubs;
    private final CurrentAccountService accounts;
    private final TeamDomainRepository teams;
    private final CompetitionRepository competitions;
    private final StandingRepository results;
    private final EventRepository events;
    private final StandingCalculator calculator;
    private final AuditRepository audit;
    private final Clock clock;

    private record Snapshot(CompetitionDtos.SeasonSummary season, CompetitionDtos.Configuration config,
                            List<CompetitionDtos.EntryResponse> entries, StandingCalculator.Ranking ranking,
                            Map<Set<UUID>,TieDecision> decisions, boolean hasOfficialResults) { }

    public Standings table(UUID actor, UUID seasonId) {
        var access = reader(actor, seasonId);
        return view(snapshot(seasonId), access.getRole() == Role.ADMIN);
    }

    public Page<CompetitionMatch> matches(UUID actor, UUID seasonId, int page, int size) {
        var access = reader(actor, seasonId);
        checkPage(page, size);
        return events.competitionMatches(access, today(), seasonId, page, size);
    }

    public CompetitionDtos.Page<TeamCompetition> teamCompetitions(UUID actor, UUID teamId, int page, int size) {
        clubs.lockForRead();
        var user = accounts.requireComplete(actor);
        if (user.getRole() == Role.ADMIN) {
            teams.teamSeason(teamId);
        } else if (!teams.canReadTeam(teamId,user.getId(),user.getPersonId(),today())) {
            throw new NoSuchElementException();
        }
        checkPage(page,size);
        return competitions.teamCompetitions(teamId,page,size);
    }

    public Page<TieDecision> history(UUID actor, UUID seasonId, int page, int size) {
        clubs.lockForRead();
        accounts.requireAdmin(actor);
        competitions.season(seasonId);
        checkPage(page,size);
        return results.history(seasonId,page,size);
    }

    public Standings decide(UUID actor, UUID seasonId, Decide request) {
        clubs.lockForWrite();
        accounts.requireAdmin(actor);
        var season = competitions.season(seasonId);
        if (!season.resultsRevision().equals(request.resultsRevision())) {
            throw conflict("OPTIMISTIC_LOCK_CONFLICT","Výsledky ročníku se změnily. Načtěte aktuální pořadí.");
        }
        Snapshot snapshot = snapshot(season);
        if (!snapshot.hasOfficialResults()) {
            throw conflict("STATE_CONFLICT","Rozhodnutí vyžaduje alespoň jeden dokončený potvrzený zápas.");
        }
        Set<UUID> requested = new HashSet<>(request.teamSeasonIds());
        if (requested.size() != request.teamSeasonIds().size()) {
            throw ApiException.invalidField("teamSeasonIds","Každý tým uveďte právě jednou.");
        }
        boolean fullTie = snapshot.ranking().groups().stream().anyMatch(group -> group.size() == requested.size()
                && requested.containsAll(group));
        if (!fullTie) {
            throw conflict("TIE_GROUP_CONFLICT","Rozhodnutí musí obsahovat celou skupinu se shodným pořadím.");
        }
        TieDecision previous = snapshot.decisions().get(requested);
        if (!Objects.equals(previous == null ? null : previous.id(),request.supersedesDecisionId())) {
            throw conflict("TIE_GROUP_CONFLICT","Rozhodnutí této skupiny bylo mezitím změněno.");
        }
        var decision = new TieDecision(UUID.randomUUID(),request.resultsRevision(),request.supersedesDecisionId(),
                request.reason().strip(),clock.instant().atOffset(ZoneOffset.UTC),request.teamSeasonIds());
        results.insert(seasonId,decision,actor);
        audit.record(actor,"COMPETITION_TIE_DECIDED","competition_tie_decisions",decision.id(),decision.reason());
        snapshot.decisions().put(requested,decision);
        return view(snapshot,true);
    }

    private User reader(UUID actor, UUID seasonId) {
        clubs.lockForRead();
        var user = accounts.requireComplete(actor);
        if (user.getRole() != Role.ADMIN && !competitions.hasEntryIn(seasonId,
                teams.currentTeamIds(user.getId(),user.getPersonId(),today()))) {
            throw new NoSuchElementException();
        }
        competitions.season(seasonId);
        return user;
    }

    private Snapshot snapshot(UUID seasonId) {
        return snapshot(competitions.season(seasonId));
    }

    private Snapshot snapshot(CompetitionDtos.SeasonSummary season) {
        UUID id = season.id();
        var entries = competitions.allEntries(id);
        var config = competitions.configuration(id);
        var matches = results.officialMatches(id);
        Map<Set<UUID>,TieDecision> decisions = new HashMap<>();
        for (TieDecision decision : results.activeDecisions(id,season.resultsRevision())) {
            decisions.put(Set.copyOf(decision.teamSeasonIds()),decision);
        }
        return new Snapshot(season,config,entries,calculator.calculate(entries,matches,config),decisions,!matches.isEmpty());
    }

    private Standings view(Snapshot snapshot, boolean admin) {
        Map<UUID,CompetitionDtos.EntryResponse> entries = new HashMap<>();
        for (var entry : snapshot.entries()) entries.put(entry.teamSeasonId(),entry);
        List<Row> rows = new ArrayList<>();
        List<Tie> ties = new ArrayList<>();
        for (List<UUID> group : snapshot.ranking().groups()) {
            int place = rows.size()+1;
            TieDecision decision = snapshot.decisions().get(Set.copyOf(group));
            List<UUID> order = decision == null ? group : decision.teamSeasonIds();
            for (UUID id : order) {
                rows.add(snapshot.ranking().totals().get(id).row(entries.get(id),place));
                if (decision != null) place++;
            }
            if (group.size() > 1) ties.add(new Tie(order,decision == null ? null : decision.id()));
        }
        var season = snapshot.season();
        var config = snapshot.config();
        return new Standings(season.id(),season.competitionName(),season.seasonName(),season.resultsRevision(),
                config.rankingCriteria(),config.headToHeadMissingPolicy(),config.headToHeadMeetingsPerPair(),
                config.restartHeadToHeadOnSubgroup(),admin && snapshot.hasOfficialResults(),rows,ties,snapshot.ranking().steps());
    }

    private LocalDate today() { return LocalDate.ofInstant(clock.instant(), CLUB_ZONE); }

    private static void checkPage(int page, int size) {
        if (page < 0) throw ApiException.invalidField("page","Stránka nesmí být záporná.");
        if (size < 1 || size > 100) throw ApiException.invalidField("size","Velikost stránky musí být 1–100.");
    }

    private static ApiException conflict(String code, String message) {
        return new ApiException(HttpStatus.CONFLICT,code,message);
    }
}
