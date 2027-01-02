package cz.jpmad.springprojecttemplate.api.person;

import cz.jpmad.springprojecttemplate.api.person.dto.*;
import cz.jpmad.springprojecttemplate.api.team.dto.TeamDtos.EmptyRequest;
import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.service.person.PersonService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/me")
@RequiredArgsConstructor
public class PersonController {
    private final PersonService people;
    private final cz.jpmad.springprojecttemplate.service.user.SelfSessionRefresher sessions;

    @GetMapping("/person")
    public PersonResponse person(@AuthenticationPrincipal User user) {
        return people.getOwn(user.getId());
    }

    @PostMapping("/person")
    @ResponseStatus(HttpStatus.CREATED)
    public PersonResponse onboard(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody OnboardingRequest request,
            jakarta.servlet.http.HttpServletRequest httpRequest,
            jakarta.servlet.http.HttpServletResponse httpResponse) {
        var result = people.onboard(user.getId(), request);
        sessions.refresh(user.getId(), user.getAuthRevision(), httpRequest, httpResponse);
        return result;
    }

    @GetMapping("/person-link-request")
    public PersonLinkStatus linkStatus(@AuthenticationPrincipal User user) {
        return people.linkStatus(user.getId());
    }

    @PostMapping("/person-link-request")
    public PersonLinkStatus requestLink(
            @AuthenticationPrincipal User user, @RequestBody(required = false) EmptyRequest request) {
        return people.requestLink(user.getId());
    }

    @DeleteMapping("/person-link-request")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void withdrawLink(@AuthenticationPrincipal User user) {
        people.withdrawLink(user.getId());
    }

    @GetMapping("/context")
    public ContextResponse context(@AuthenticationPrincipal User user) {
        return people.context(user.getId());
    }
}
