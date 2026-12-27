package cz.jpmad.springprojecttemplate.service.event;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.security.access.AccessDeniedException;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;

class EventRulesTests {
    private final UUID team = UUID.randomUUID();
    private final Season season = new Season(UUID.randomUUID(), "Podzim",
            LocalDate.of(2026, 9, 1), LocalDate.of(2026, 12, 1), false);
    private final OffsetDateTime start = OffsetDateTime.parse("2026-10-10T10:00:00+02:00");
    private final Participant player = member(Nomination.RESERVE, false);

    private Participant member(Nomination nomination, boolean withdrawn) {
        return new Participant(UUID.randomUUID(), team, "Hráč", "3", Availability.AVAILABLE, null,
                nomination, nomination, null, null, null, withdrawn, false, true);
    }

    private Event event(Type type, Status status) {
        var schedule = new Schedule("Turnaj", null, start, start.plusHours(2), null, null);
        return new Event(UUID.randomUUID(), season.id(), type, status, schedule, "4", null, true);
    }

    private AttendanceRequest attendance(Attendance state, Boolean played, String reason) {
        return new AttendanceRequest("3", state, null, played, reason);
    }

    @Test
    void overnightCampEndsAtExclusiveSeasonBoundary() {
        var end = OffsetDateTime.parse("2026-12-01T00:00+01:00");
        var camp = new Schedule("Soustředění", null, end.minusHours(30), end, null, end.minusHours(30));
        var stored = EventRules.schedule(season, camp);
        assertThat(stored.endsAt().toString()).isEqualTo("2026-11-30T23:00Z");
        assertThat(stored.availabilityDeadline()).isEqualTo(stored.startsAt());
    }

    @Test
    void reschedulingEarlierCannotLeaveDeadlineAfterKickoff() {
        var moved = new Schedule("Zápas", null, start.minusHours(1), start.plusHours(1), null, start);
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> EventRules.schedule(season, moved))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("schedule.availabilityDeadline"));
    }

    @Test
    void differentOffsetsCannotHideZeroDuration() {
        var same = start.withOffsetSameInstant(java.time.ZoneOffset.UTC);
        var invalid = new Schedule("Trénink", null, same, start, null, null);
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> EventRules.schedule(season, invalid))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("schedule.endsAt"));
    }

    private NominationEntry select(Participant member) {
        return new NominationEntry(member.playerId(), member.version(), Nomination.SELECTED);
    }

    private List<NominationEntry> changes(List<Participant> roster, NominationEntry... entries) {
        return EventRules.nominationChanges(roster, new NominationRequest("4", List.of(entries)));
    }

    @Test
    void promotingReserveDoesNotRewriteUnchangedStarters() {
        var starter = member(Nomination.SELECTED, false);
        assertThat(changes(List.of(player, starter), select(starter), select(player)))
                .containsExactly(select(player));
    }

    @Test
    void conflictingRowsForOnePlayerAreNotResolvedByOrder() {
        var bench = new NominationEntry(player.playerId(), "3", Nomination.NOT_SELECTED);
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> changes(List.of(player), select(player), bench))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("entries"));
    }

    @Test
    void staleRowRejectsWholeSelectionEvenWhenValueLooksUnchanged() {
        var other = member(Nomination.SELECTED, false);
        var stale = new NominationEntry(other.playerId(), "2", Nomination.SELECTED);
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> changes(List.of(player, other), select(player), stale))
                .satisfies(e -> assertThat(e.code()).isEqualTo("OPTIMISTIC_LOCK_CONFLICT"));
    }

    @Test
    void participantFromAnotherRosterCannotBeAddedByNomination() {
        var outsider = member(Nomination.RESERVE, false);
        assertThatThrownBy(() -> changes(List.of(player), select(outsider)))
                .isInstanceOf(NoSuchElementException.class);
    }

    @Test
    void withdrawnReserveCannotBePromoted() {
        var withdrawn = member(Nomination.RESERVE, true);
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> changes(List.of(withdrawn), select(withdrawn)))
                .satisfies(e -> assertThat(e.code()).isEqualTo("STATE_CONFLICT"));
    }

    @Test
    void lateSubstituteCanPlayAtKickoffWithoutCorrection() {
        var match = event(Type.MATCH, Status.PUBLISHED);
        assertThat(EventRules.attendanceCorrection(match, player,
                attendance(Attendance.LATE, true, null), start, false)).isNull();
    }

    @Test
    void evenAdminCannotPreFillActualAttendance() {
        var training = event(Type.TRAINING, Status.PUBLISHED);
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> EventRules.attendanceCorrection(
                training, player, attendance(Attendance.PRESENT, null, null), start.minusSeconds(1), true))
                .satisfies(e -> assertThat(e.code()).isEqualTo("STATE_CONFLICT"));
    }

    @ParameterizedTest
    @EnumSource(value = Status.class, names = {"DRAFT", "CANCELLED"})
    void elapsedStartDoesNotOpenUnpublishedOrCancelledEvent(Status status) {
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> EventRules.attendanceCorrection(
                event(Type.TRAINING, status), player, attendance(Attendance.PRESENT, null, null), start, true))
                .satisfies(e -> assertThat(e.code()).isEqualTo("STATE_CONFLICT"));
    }

    @Test
    void excusedPlayerCannotHavePlayed() {
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> EventRules.attendanceCorrection(
                event(Type.MATCH, Status.PUBLISHED), player, attendance(Attendance.EXCUSED, true, null), start, false))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("played"));
    }

    @Test
    void trainingRequiresOmittingPlayedEvenWhenFalse() {
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> EventRules.attendanceCorrection(
                event(Type.TRAINING, Status.PUBLISHED), player, attendance(Attendance.ABSENT, false, null), start, false))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("played"));
    }

    @Test
    void coachCannotCorrectClosedAttendanceEvenWithReason() {
        assertThatThrownBy(() -> correct("Chyba zápisu", false)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void blankCorrectionReasonIsRejected() {
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> correct("  ", true))
                .satisfies(e -> assertThat(e.fieldErrors().get(0).field()).isEqualTo("reason"));
    }

    @Test
    void adminCorrectionKeepsTrimmedReason() {
        assertThat(correct("  Ověřeno podle zápisu  ", true)).isEqualTo("Ověřeno podle zápisu");
    }

    private String correct(String reason, boolean admin) {
        return EventRules.attendanceCorrection(event(Type.MATCH, Status.COMPLETED), player,
                attendance(Attendance.PRESENT, false, reason), start.plusDays(1), admin);
    }
}
