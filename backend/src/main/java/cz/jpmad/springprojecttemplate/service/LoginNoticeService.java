package cz.jpmad.springprojecttemplate.service;

import cz.jpmad.springprojecttemplate.repository.*;
import cz.jpmad.springprojecttemplate.service.user.CurrentAccountService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class LoginNoticeService {
    private final ClubRepository clubs;
    private final CurrentAccountService accounts;
    private final AuditRepository audit;
    private final JdbcTemplate jdbc;

    public String read() {
        return jdbc.queryForObject("SELECT login_notice FROM club WHERE id=1", String.class);
    }

    @Transactional
    public String publish(UUID actor, String text) {
        clubs.lockForWrite();
        accounts.requireAdmin(actor);
        jdbc.update("UPDATE club SET login_notice=? WHERE id=1", text.strip());
        audit.record(actor, "LOGIN_NOTICE_UPDATED", "club", 1);
        return text.strip();
    }
}
