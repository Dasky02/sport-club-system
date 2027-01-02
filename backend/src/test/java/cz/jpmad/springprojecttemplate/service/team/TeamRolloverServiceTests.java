package cz.jpmad.springprojecttemplate.service.team;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.team.dto.TeamDtos.*;
import cz.jpmad.springprojecttemplate.repository.TeamDomainRepository;
import cz.jpmad.springprojecttemplate.repository.TeamMembershipRepository;
import cz.jpmad.springprojecttemplate.service.user.ClubAccessService;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class TeamRolloverServiceTests {
    private final TeamDomainRepository teams = mock(TeamDomainRepository.class);
    private final TeamMembershipRepository memberships = mock(TeamMembershipRepository.class);
    private final TeamDomainService creation = mock(TeamDomainService.class);
    private final TeamMembershipService assignments = mock(TeamMembershipService.class);
    private final TeamRolloverService service = new TeamRolloverService(
            mock(ClubAccessService.class), teams, memberships, creation, assignments);
    private final UUID actor = UUID.randomUUID();
    private final UUID source = UUID.randomUUID();
    private final UUID team = UUID.randomUUID();
    private final UUID target = UUID.randomUUID();
    private final UUID player = UUID.randomUUID();
    private final UUID coach = UUID.randomUUID();
    private final LocalDate end = LocalDate.of(2027, 7, 1);
    private final LocalDate selection = end.minusMonths(1);

    private TeamSeasonResponse squad(UUID id, LocalDate from, boolean club) {
        return new TeamSeasonResponse(id, team, UUID.randomUUID(), UUID.randomUUID(), "Fotbal",
                "Junioři", "Junioři", club, "Sezóna", from, from.plusYears(1), from.isBefore(end));
    }

    private void prepare(LocalDate nextStart) {
        when(teams.teamSeason(source)).thenReturn(squad(source, end.minusYears(1), true));
        when(teams.season(target)).thenReturn(new SeasonResponse(target, "Nová", nextStart, nextStart.plusYears(1), false));
        when(memberships.playersOn(source, selection)).thenReturn(List.of(
                new PlayerMembershipResponse(UUID.randomUUID(), source, player, "Jan", "Hráč", selection, end)));
        when(memberships.eligibleCoachesOn(source, selection)).thenReturn(List.of(
                new CoachMembershipResponse(UUID.randomUUID(), source, coach, "trener", "Jan", "Trenér", selection, end)));
    }

    @Test
    void defaultPreviewUsesLastIncludedDayEvenForArchivedSource() {
        prepare(end);
        var preview = service.options(actor, source, null);
        assertThat(preview.sourceOn()).isEqualTo(end.minusDays(1));
        verify(memberships).playersOn(source, preview.sourceOn());
        verify(memberships).eligibleCoachesOn(source, preview.sourceOn());
    }

    @Test
    void firstDayOfNextSeasonCannotSelectFormerRoster() {
        prepare(end);
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> service.options(actor, source, end))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("sourceOn"));
        verifyNoInteractions(memberships);
    }

    @Test
    void externalOpponentHasNoRosterToTransfer() {
        when(teams.teamSeason(source)).thenReturn(squad(source, end.minusYears(1), false));
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> service.options(actor, source, selection))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("source"));
        verifyNoInteractions(memberships);
    }

    @Test
    void summerBreakDoesNotStartMembershipsBeforeTargetSeason() {
        var start = end.plusMonths(2);
        prepare(start);
        var created = squad(UUID.randomUUID(), start, true);
        when(creation.createTeamSeason(actor, new TeamSeasonRequest(team, target, "Junioři"))).thenReturn(created);
        service.create(actor, source, request(List.of(player), List.of(coach)));
        verify(assignments).createPlayerMembership(actor, created.id(), new PlayerMembershipRequest(player, start, null));
        verify(assignments).createCoachMembership(actor, created.id(), new CoachMembershipRequest(coach, start, null));
        verifyNoMoreInteractions(assignments);
    }

    @Test
    void consecutiveSeasonsAllowTakingOnlyCoach() {
        prepare(end);
        var created = squad(UUID.randomUUID(), end, true);
        when(creation.createTeamSeason(actor, new TeamSeasonRequest(team, target, "Junioři"))).thenReturn(created);
        service.create(actor, source, request(List.of(), List.of(coach)));
        verify(assignments).createCoachMembership(actor, created.id(), new CoachMembershipRequest(coach, end, null));
        verifyNoMoreInteractions(assignments);
    }

    @Test
    void oneDayOverlapRejectsEvenAnEmptyTransfer() {
        prepare(end.minusDays(1));
        reject(request(List.of(), List.of()), "seasonId");
    }

    @Test
    void duplicatePlayerSelectionCannotCreatePartialTeam() {
        prepare(end);
        reject(request(List.of(player, player), List.of(coach)), "playerIds");
    }

    @Test
    void coachNoLongerEligibleBlocksTransferBeforeAddingValidPlayers() {
        prepare(end);
        reject(request(List.of(player), List.of(UUID.randomUUID())), "coachUserIds");
    }

    private RolloverRequest request(List<UUID> players, List<UUID> coaches) {
        return new RolloverRequest(target, selection, "Junioři", players, coaches);
    }

    private void reject(RolloverRequest request, String field) {
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> service.create(actor, source, request))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo(field));
        verifyNoInteractions(creation, assignments);
    }
}
