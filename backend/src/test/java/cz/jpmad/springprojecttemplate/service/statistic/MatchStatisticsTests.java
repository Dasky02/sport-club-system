package cz.jpmad.springprojecttemplate.service.statistic;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.EligiblePlayer;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.*;
import cz.jpmad.springprojecttemplate.api.statistic.StatisticDtos.*;
import cz.jpmad.springprojecttemplate.repository.MatchResultRepository;
import cz.jpmad.springprojecttemplate.repository.StatisticRepository;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class MatchStatisticsTests {
    private final StatisticRepository data = mock(StatisticRepository.class);
    private final MatchResultRepository results = mock(MatchResultRepository.class);
    private final MatchStatistics service = new MatchStatistics(data, results);
    private final UUID sport = UUID.randomUUID();
    private final UUID event = UUID.randomUUID();
    private final UUID actor = UUID.randomUUID();
    private final UUID revision = UUID.randomUUID();
    private final UUID definition = UUID.randomUUID();
    private final UUID version = UUID.randomUUID();
    private final UUID player = UUID.randomUUID();
    private final UUID teammate = UUID.randomUUID();
    private final LocalDate day = LocalDate.of(2026, 8, 15);
    private final OffsetDateTime now = OffsetDateTime.parse("2026-08-16T10:00Z");
    private final Specification goals = new Specification("Góly", ValueType.INTEGER, Aggregation.SUM, null, "0", "10");
    private final Input goal = value(player, "1");

    private Input value(UUID who, String count) {
        return new Input(who, definition, version, count, null, null, null);
    }

    private void roster() {
        when(data.eligible(event, day)).thenReturn(List.of(
                new EligiblePlayer(player, "Hráč"), new EligiblePlayer(teammate, "Spoluhráč")));
    }

    private void active() {
        roster();
        var current = new DefinitionVersion(version, 1, goals);
        when(data.activeForSport(sport)).thenReturn(List.of(
                new Definition(definition, sport, "Fotbal", "1", true, null, current)));
    }

    private Revision previous() {
        var recorded = new Recorded(goal, "Hráč", "Góly", ValueType.INTEGER, null);
        var previous = new Revision(UUID.randomUUID(), 1, Status.CONFIRMED, null, null,
                List.of(), now.minusHours(2), now.minusHours(1), null, List.of(recorded));
        when(data.recorded(previous.id())).thenReturn(previous.statistics());
        return previous;
    }

    private void stage(Decision decision, Revision prior, List<Input> requested) {
        service.stage(sport, event, revision, day, decision, prior, requested, actor, now);
    }

    private void rejected(Decision decision, Revision prior, List<Input> requested) {
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> stage(decision, prior, requested))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("statistics"));
        verify(data, never()).clear(any());
        verify(data, never()).write(any(), any(), any(), any());
        verifyNoInteractions(results);
    }

    @Test
    void sameDefinitionBelongsToTwoDifferentPlayersIncludingExplicitZero() {
        active();
        var inputs = List.of(goal, value(teammate, "0"));
        stage(Decision.REGULAR, null, inputs);
        verify(data).write(revision, inputs, actor, now);
    }

    @Test
    void duplicateInLastRowDoesNotEraseDraft() {
        active();
        rejected(Decision.REGULAR, null, List.of(goal, value(teammate, "1"), value(player, "2")));
    }

    @Test
    void omittedStatisticsCarryOverRetiredDefinitionOnScoreCorrection() {
        roster();
        when(data.version(definition, version)).thenReturn(Optional.of(goals));
        stage(Decision.REGULAR, previous(), null);
        verify(data).write(revision, List.of(goal), actor, now);
    }

    @Test
    void explicitEmptyListClearsPreviousStatisticsButKeepsParticipationSnapshot() {
        stage(Decision.REGULAR, previous(), List.of());
        verify(data).clear(revision);
        verify(results).replaceSnapshot(event, revision);
        verify(data).write(revision, List.of(), actor, now);
    }

    @Test
    void historicalDefinitionCannotBeTransferredToAnotherPlayer() {
        roster();
        rejected(Decision.REGULAR, previous(), List.of(value(teammate, "1")));
    }

    @Test
    void correctingHistoricalValueStillEnforcesItsOriginalMaximum() {
        roster();
        when(data.version(definition, version)).thenReturn(Optional.of(goals));
        rejected(Decision.REGULAR, previous(), List.of(value(player, "11")));
    }

    @Test
    void convertingResultToForfeitDoesNotCarryGoalsForward() {
        stage(Decision.FORFEIT_AWAY, previous(), null);
        verify(data).write(revision, List.of(), actor, now);
    }

    @Test
    void explicitGoalsOnForfeitAreRejectedInsteadOfSilentlyDiscarded() {
        rejected(Decision.FORFEIT_HOME, null, List.of(goal));
    }

    @Test
    void changedAttendanceBlocksConfirmationBeforeReplacingSnapshot() {
        var draft = draft();
        when(data.eligible(event, day)).thenReturn(List.of(new EligiblePlayer(teammate, "Spoluhráč")));
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> service.prepareConfirmation(event, draft, day))
                .satisfies(e -> assertThat(e.code()).isEqualTo("RESULT_ATTENDANCE_INCOMPLETE"));
        verifyNoInteractions(results);
    }

    @Test
    void newlyEligibleTeammateDoesNotInvalidateExistingStatistics() {
        roster();
        service.prepareConfirmation(event, draft(), day);
        verify(results).replaceSnapshot(event, revision);
    }

    private Revision draft() {
        return new Revision(revision, 1, Status.DRAFT, null, null, List.of(), now, null, null,
                List.of(new Recorded(goal, "Hráč", "Góly", ValueType.INTEGER, null)));
    }
}
