package cz.jpmad.springprojecttemplate.api.competition;

import cz.jpmad.springprojecttemplate.api.competition.dto.StandingDtos.*;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.service.competition.StandingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Tag(name = "Soutěžní pořadí")
public class StandingController {
    private final StandingService standings;

    @Operation(
            summary = "Vypočítá pořadí z aktivních potvrzených výsledků dokončených zápasů",
            description = "Pro správce a účty s aktuální vazbou k přihlášenému týmu ročníku.")
    @GetMapping("/competition-seasons/{id}/standings")
    public Standings table(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        return standings.table(user.getId(), id);
    }

    @Operation(summary = "Vrátí stránku zápasů ročníku v rozsahu kalendáře účtu")
    @GetMapping("/competition-seasons/{id}/matches")
    public Page<CompetitionMatch> matches(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return standings.matches(user.getId(), id, page, size);
    }

    @Operation(summary = "Vypíše ročníky, do kterých je dostupný sezónní tým přihlášený")
    @GetMapping("/team-seasons/{id}/competitions")
    public cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.Page<TeamCompetition>
            teamCompetitions(
                    @AuthenticationPrincipal User user,
                    @PathVariable UUID id,
                    @RequestParam(defaultValue = "0") int page,
                    @RequestParam(defaultValue = "20") int size) {
        return standings.teamCompetitions(user.getId(), id, page, size);
    }

    @Operation(
            summary = "Rozhodne celou shodnou skupinu pro konkrétní výsledkovou revizi",
            description =
                    "Pouze ADMIN. Požadavek vyžaduje CSRF, důvod a úplné pořadí týmů shodné"
                        + " skupiny.")
    @PostMapping("/competition-seasons/{id}/standings/tie-decisions")
    public Standings decide(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody Decide request) {
        return standings.decide(user.getId(), id, request);
    }

    @Operation(summary = "Vrátí historii rozhodnutí shodných skupin pro ADMIN")
    @GetMapping("/competition-seasons/{id}/standings/tie-decisions")
    public Page<TieDecision> history(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return standings.history(user.getId(), id, page, size);
    }
}
