package cz.jpmad.springprojecttemplate.api.fee;

import cz.jpmad.springprojecttemplate.api.fee.FeeDtos.*;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.service.fee.FeeService;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class FeeController {
    private final FeeService service;

    @GetMapping("/fees")
    public Overview list(@AuthenticationPrincipal User user, @RequestParam(defaultValue = "0") int page,
                         @RequestParam(defaultValue = "20") int size) {
        return service.overview(user.getId(), page, size);
    }

    @GetMapping("/me/fees")
    public Overview own(@AuthenticationPrincipal User user, @RequestParam(defaultValue = "0") int page,
                        @RequestParam(defaultValue = "20") int size) {
        return service.own(user.getId(), page, size);
    }

    @GetMapping("/me/children/{playerId}/fees")
    public Overview child(@AuthenticationPrincipal User user, @PathVariable UUID playerId,
                          @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return service.child(user.getId(), playerId, page, size);
    }

    @PostMapping("/fees/search")
    public Overview search(@AuthenticationPrincipal User user, @Valid @RequestBody Search search) {
        return service.search(user.getId(), search);
    }

    @PostMapping("/me/coached/fees/search")
    public Overview coached(@AuthenticationPrincipal User user, @Valid @RequestBody Search search) {
        return service.searchCoached(user.getId(), search);
    }

    @PostMapping("/me/fees/search")
    public Overview searchOwn(@AuthenticationPrincipal User user, @Valid @RequestBody Search search) {
        return service.searchMember(user.getId(), null, search);
    }

    @PostMapping("/me/children/{playerId}/fees/search")
    public Overview searchChild(@AuthenticationPrincipal User user, @PathVariable UUID playerId,
                                @Valid @RequestBody Search search) {
        return service.searchMember(user.getId(), playerId, search);
    }

    @GetMapping("/fees/{id}")
    public Detail detail(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        return service.detail(user.getId(), id);
    }

    @PostMapping("/fees")
    @ResponseStatus(HttpStatus.CREATED)
    public Assessment create(@AuthenticationPrincipal User user, @Valid @RequestBody AssessmentRequest request) {
        return service.create(user.getId(), request);
    }

    @PutMapping("/fees/{id}")
    public Assessment edit(@AuthenticationPrincipal User user, @PathVariable UUID id, @Valid @RequestBody EditRequest request) {
        return service.edit(user.getId(), id, request);
    }

    @PostMapping("/fees/{id}/cancel")
    public Assessment cancel(@AuthenticationPrincipal User user, @PathVariable UUID id, @Valid @RequestBody VersionRequest request) {
        return service.cancel(user.getId(), id, request);
    }

    @GetMapping("/payments/{id}")
    public Payment payment(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        return service.payment(user.getId(), id);
    }

    @PostMapping("/fees/{id}/payments")
    @ApiResponse(responseCode = "201", description = "Payment recorded")
    @ApiResponse(responseCode = "200", description = "Matching payment already recorded")
    @ApiResponse(responseCode = "409", description = "Payment ID, version or balance conflict")
    public ResponseEntity<Payment> record(@AuthenticationPrincipal User user, @PathVariable UUID id,
                                          @Valid @RequestBody PaymentRequest request) {
        var result = service.record(user.getId(), id, request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.payment());
    }

    @PostMapping("/payments/{id}/cancel")
    public Payment cancelPayment(@AuthenticationPrincipal User user, @PathVariable UUID id,
                                 @Valid @RequestBody CancelPaymentRequest request) {
        return service.cancelPayment(user.getId(), id, request);
    }
}
