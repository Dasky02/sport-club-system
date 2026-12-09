package cz.jpmad.springprojecttemplate.api.result;

import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.*;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.service.result.MatchResultService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/matches/{eventId}/result-revisions")
@RequiredArgsConstructor
@Tag(name = "Výsledky zápasů")
public class MatchResultController {
    private final MatchResultService results;

    @GetMapping
    @Operation(
            summary = "Vrátí aktivní výsledek a stránku historie viditelného zápasu",
            description = "V rozsahu kalendáře. Editační stav a návrh vidí jen správce akce.")
    public ResultHistory history(
            @AuthenticationPrincipal User user,
            @PathVariable UUID eventId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return results.history(user.getId(), eventId, page, size);
    }

    @PutMapping("/draft")
    @Operation(
            summary = "Uloží návrh výsledku s očekávanou verzí zápasu",
            description =
                    "Vyžaduje oprávnění ke správě zápasu a CSRF. Oprava navazuje na poslední"
                        + " konečnou revizi.")
    public ResultHistory save(
            @AuthenticationPrincipal User user,
            @PathVariable UUID eventId,
            @Valid @RequestBody SaveDraft request) {
        return results.save(user.getId(), eventId, request);
    }

    @PostMapping("/{revisionId}/confirm")
    @Operation(
            summary = "Potvrdí návrh a uloží neměnný snímek účasti",
            description = "Vyžaduje oprávnění ke správě zápasu, aktuální verzi a CSRF.")
    public ResultHistory confirm(
            @AuthenticationPrincipal User user,
            @PathVariable UUID eventId,
            @PathVariable UUID revisionId,
            @Valid @RequestBody MatchVersion request) {
        return results.confirm(user.getId(), eventId, revisionId, request);
    }

    @DeleteMapping("/{revisionId}")
    @Operation(
            summary = "Zahodí návrh výsledku",
            description = "Vyžaduje oprávnění ke správě zápasu, aktuální verzi v JSON těle a CSRF.")
    public ResultHistory discard(
            @AuthenticationPrincipal User user,
            @PathVariable UUID eventId,
            @PathVariable UUID revisionId,
            @Valid @RequestBody MatchVersion request) {
        return results.discard(user.getId(), eventId, revisionId, request);
    }

    @PostMapping("/annul")
    @Operation(
            summary = "Anuluje aktivní výsledek novou revizí",
            description = "Vyžaduje oprávnění ke správě zápasu, důvod, aktuální verzi a CSRF.")
    public ResultHistory annul(
            @AuthenticationPrincipal User user,
            @PathVariable UUID eventId,
            @Valid @RequestBody Annul request) {
        return results.annul(user.getId(), eventId, request);
    }
}
