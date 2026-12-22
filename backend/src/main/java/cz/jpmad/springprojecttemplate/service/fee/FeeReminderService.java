package cz.jpmad.springprojecttemplate.service.fee;

import cz.jpmad.springprojecttemplate.repository.ClubRepository;
import cz.jpmad.springprojecttemplate.repository.FeeRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.ZoneId;
import java.time.ZoneOffset;

@Slf4j
@Service
@RequiredArgsConstructor
public class FeeReminderService {
    private static final ZoneId CLUB_ZONE = ZoneId.of("Europe/Prague");
    private static final int NOTICE_DAYS = 7;
    private final ClubRepository clubs;
    private final FeeRepository fees;
    private final Clock clock;

    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(initialDelayString = "PT1H", fixedDelayString = "PT1H")
    @Transactional
    public void deliver() {
        clubs.lockForWrite();
        var now = clock.instant();
        var today = now.atZone(CLUB_ZONE).toLocalDate();
        fees.deliverReminders(today, today.plusDays(NOTICE_DAYS), now.atOffset(ZoneOffset.UTC));
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                log.info("Fee reminder delivery committed");
            }
        });
    }
}
