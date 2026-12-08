package cz.jpmad.springprojecttemplate.service.user;

import cz.jpmad.springprojecttemplate.model.user.User;
import cz.jpmad.springprojecttemplate.repository.ClubRepository;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.UUID;

/** Locks the club in the caller's transaction before checking the current account. */
@Service
@RequiredArgsConstructor
public class ClubAccessService {
    private final ClubRepository clubs;
    private final CurrentAccountService accounts;

    public void requireAdminForRead(UUID id) {
        clubs.lockForRead();
        accounts.requireAdmin(id);
    }

    public void requireAdminForWrite(UUID id) {
        clubs.lockForWrite();
        accounts.requireAdmin(id);
    }

    public User requireCompleteForRead(UUID id) {
        clubs.lockForRead();
        return accounts.requireComplete(id);
    }

    public User requireCompleteForWrite(UUID id) {
        clubs.lockForWrite();
        return accounts.requireComplete(id);
    }
}
