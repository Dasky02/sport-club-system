package cz.jpmad.springprojecttemplate.service.team;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.team.dto.TeamDtos.PlayerMembershipRequest;
import cz.jpmad.springprojecttemplate.api.team.dto.TeamDtos.TeamSeasonResponse;
import cz.jpmad.springprojecttemplate.repository.AuditRepository;
import cz.jpmad.springprojecttemplate.repository.ClubRepository;
import cz.jpmad.springprojecttemplate.repository.TeamDomainRepository;
import cz.jpmad.springprojecttemplate.repository.TeamMembershipRepository;
import cz.jpmad.springprojecttemplate.service.user.ClubAccessService;
import cz.jpmad.springprojecttemplate.service.user.CurrentAccountService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.LocalDate;
import java.util.UUID;

class TeamMembershipServiceTests {
    private final ClubRepository clubs = mock(ClubRepository.class);
    private final CurrentAccountService accounts = mock(CurrentAccountService.class);
    private final TeamDomainRepository teams = mock(TeamDomainRepository.class);
    private final TeamMembershipRepository memberships = mock(TeamMembershipRepository.class);
    private final TeamMembershipService service =
            new TeamMembershipService(
                    new ClubAccessService(clubs, accounts),
                    teams,
                    memberships,
                    mock(AuditRepository.class),
                    Clock.systemUTC());
    private final UUID actor = UUID.randomUUID(),
            ts = UUID.randomUUID(),
            player = UUID.randomUUID();

    @BeforeEach
    void setup() {
        when(teams.teamSeason(ts))
                .thenReturn(
                        new TeamSeasonResponse(
                                ts,
                                UUID.randomUUID(),
                                UUID.randomUUID(),
                                UUID.randomUUID(),
                                "Sport",
                                "Team",
                                "Season team",
                                true,
                                "Season",
                                LocalDate.parse("2026-09-01"),
                                LocalDate.parse("2027-07-01"),
                                false));
    }

    @Test
    void intervalCannotStartAtExclusiveEndOrBeforeSeason() {
        assertThatThrownBy(
                        () ->
                                service.createPlayerMembership(
                                        actor,
                                        ts,
                                        new PlayerMembershipRequest(
                                                player, LocalDate.parse("2027-07-01"), null)))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(
                        () ->
                                service.createPlayerMembership(
                                        actor,
                                        ts,
                                        new PlayerMembershipRequest(
                                                player, LocalDate.parse("2026-08-31"), null)))
                .isInstanceOf(ApiException.class);
        verify(memberships, never()).insertPlayerMembership(any(), any(), any(), any(), any());
    }

    @Test
    void intervalMayEndExactlyAtExclusiveSeasonEnd() {
        service.createPlayerMembership(
                actor,
                ts,
                new PlayerMembershipRequest(
                        player, LocalDate.parse("2026-09-01"), LocalDate.parse("2027-07-01")));
        var order = inOrder(clubs, accounts, memberships);
        order.verify(clubs).lockForWrite();
        order.verify(accounts).requireAdmin(actor);
        order.verify(memberships)
                .insertPlayerMembership(
                        any(),
                        eq(ts),
                        eq(player),
                        eq(LocalDate.parse("2026-09-01")),
                        eq(LocalDate.parse("2027-07-01")));
    }

    @Test
    void archivedSeasonStopsMutationBeforeMembershipInsert() {
        var old = teams.teamSeason(ts);
        when(teams.teamSeason(ts))
                .thenReturn(
                        new TeamSeasonResponse(
                                old.id(),
                                old.teamId(),
                                old.seasonId(),
                                old.sportId(),
                                old.sportName(),
                                old.teamName(),
                                old.displayName(),
                                old.isClubTeam(),
                                old.seasonName(),
                                old.startsOn(),
                                old.endsOn(),
                                true));
        assertThatThrownBy(
                        () ->
                                service.createPlayerMembership(
                                        actor,
                                        ts,
                                        new PlayerMembershipRequest(
                                                player, LocalDate.parse("2026-09-01"), null)))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).code())
                .isEqualTo("CONFIGURATION_LOCKED");
        verify(memberships, never()).insertPlayerMembership(any(), any(), any(), any(), any());
    }
}
