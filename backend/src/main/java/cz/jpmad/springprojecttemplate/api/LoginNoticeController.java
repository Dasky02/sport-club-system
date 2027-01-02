package cz.jpmad.springprojecttemplate.api;

import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.service.LoginNoticeService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class LoginNoticeController {
    private final LoginNoticeService service;
    public record Notice(@NotNull @Size(max=500) String text) {}

    @GetMapping("/info/login-notice")
    public Notice read() {
        return new Notice(service.read());
    }

    @PostMapping("/admin/login-notice")
    public Notice publish(@AuthenticationPrincipal User user, @Valid @RequestBody Notice notice) {
        return new Notice(service.publish(user.getId(), notice.text()));
    }
}
