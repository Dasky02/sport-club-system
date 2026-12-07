package cz.jpmad.springprojecttemplate.api.statistic;

import cz.jpmad.springprojecttemplate.api.event.EventDtos.Page;
import cz.jpmad.springprojecttemplate.api.statistic.StatisticDtos.*;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.service.statistic.StatisticService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Tag(name = "Sportovní statistiky")
public class StatisticController {
    private final StatisticService statistics;

    @GetMapping("/statistic-definitions")
    @Operation(summary = "Vypíše definice a jejich aktuální verze pro ADMIN")
    public Page<Definition> definitions(
            @AuthenticationPrincipal User user,
            @RequestParam(required = false) UUID sportId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return statistics.definitions(user.getId(), sportId, page, size);
    }

    @PostMapping("/statistic-definitions")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(
            summary = "Založí definici statistiky a její první verzi",
            description = "Pouze ADMIN s CSRF.")
    public Definition create(
            @AuthenticationPrincipal User user, @Valid @RequestBody CreateDefinition input) {
        return statistics.create(user.getId(), input);
    }

    @GetMapping("/statistic-definitions/{id}/versions")
    @Operation(summary = "Vrátí historii definice pro ADMIN")
    public Page<DefinitionVersion> versions(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return statistics.versions(user.getId(), id, page, size);
    }

    @PostMapping("/statistic-definitions/{id}/versions")
    @Operation(
            summary = "Přidá novou verzi definice",
            description = "ADMIN, očekávaná verze a CSRF. Použitý význam definice je uzamčen.")
    public Definition append(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody AppendDefinitionVersion input) {
        return statistics.append(user.getId(), id, input);
    }

    @PatchMapping("/statistic-definitions/{id}/active")
    @Operation(
            summary = "Změní dostupnost definice pro nový zápis",
            description = "Pouze ADMIN s CSRF a očekávanou verzí.")
    public Definition active(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody Activation input) {
        return statistics.activate(user.getId(), id, input);
    }

    @GetMapping("/players/{id}/statistics")
    @Operation(
            summary = "Vrátí povolené agregace hráče a skutečné starty",
            description =
                    "ADMIN, vlastní hráč, schválený zástupce nebo aktuální trenér v rozsahu"
                        + " svěřených týmů.")
    public Statistics player(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @RequestParam(required = false) UUID seasonId) {
        return statistics.player(user.getId(), id, seasonId);
    }

    @GetMapping("/team-seasons/{id}/statistics")
    @Operation(
            summary =
                    "Vrátí týmové výsledkové součty a agregace hráčských statistik dostupného týmu")
    public Statistics team(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        return statistics.team(user.getId(), id);
    }
}
