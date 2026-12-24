package cz.jpmad.springprojecttemplate.service.event;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;

import java.time.*;
import java.util.*;

final class EventRules {
    private static final ZoneId CLUB_ZONE = ZoneId.of("Europe/Prague");

    private EventRules() {}

    static LocalDate date(OffsetDateTime time) {
        return time.atZoneSameInstant(CLUB_ZONE).toLocalDate();
    }

    static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, "STATE_CONFLICT", message);
    }

    static void version(String received, String actual) {
        if (!received.equals(actual)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "OPTIMISTIC_LOCK_CONFLICT",
                    "Záznam byl mezitím změněn. Obnovte údaje.");
        }
    }

    static void allowed(boolean condition) {
        if (!condition) {
            throw new AccessDeniedException("Access denied");
        }
    }

    static String clean(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    static String reason(String value) {
        if (clean(value) == null) {
            throw ApiException.invalidField("reason", "Uveďte důvod opravy.");
        }
        return value.strip();
    }

    static Schedule schedule(Season season, Schedule value) {
        if (season.archived()) {
            throw conflict("Sezóna je archivovaná.");
        }
        OffsetDateTime start = value.startsAt().withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime end = value.endsAt().withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime deadline =
                value.availabilityDeadline() == null
                        ? null
                        : value.availabilityDeadline().withOffsetSameInstant(ZoneOffset.UTC);
        if (!end.isAfter(start)) {
            throw ApiException.invalidField("schedule.endsAt", "Konec musí následovat po začátku.");
        }
        if (start.isBefore(season.startsOn().atStartOfDay(CLUB_ZONE).toOffsetDateTime())
                || end.isAfter(season.endsOn().atStartOfDay(CLUB_ZONE).toOffsetDateTime())) {
            throw ApiException.invalidField(
                    "schedule.startsAt", "Celý termín musí být uvnitř vybrané sezóny.");
        }
        if (deadline != null && deadline.isAfter(start)) {
            throw ApiException.invalidField(
                    "schedule.availabilityDeadline",
                    "Uzávěrka může být nejpozději při začátku akce.");
        }
        return new Schedule(
                value.title().strip(),
                clean(value.description()),
                start,
                end,
                clean(value.location()),
                deadline);
    }

    static List<NominationEntry> nominationChanges(List<Participant> participants, NominationRequest request) {
        var visible = new HashMap<UUID, Participant>();
        for (Participant p : participants) {
            visible.put(p.playerId(), p);
        }
        var seen = new HashSet<UUID>();
        var changed = new ArrayList<NominationEntry>();
        for (NominationEntry entry : request.entries()) {
            if (!seen.add(entry.playerId())) {
                throw ApiException.invalidField(
                        "entries", "Každý hráč smí být v požadavku jen jednou.");
            }
            Participant p =
                    Optional.ofNullable(visible.get(entry.playerId()))
                            .orElseThrow(NoSuchElementException::new);
            version(entry.version(), p.version());
            if (p.withdrawn()) {
                throw conflict("Vyřazeného hráče nelze nominovat.");
            }
            if (entry.nomination() != p.nomination()) {
                changed.add(entry);
            }
        }
        return changed;
    }

    static String attendanceCorrection(Event e, Participant p, AttendanceRequest request, OffsetDateTime now, boolean admin) {
        if (p.withdrawn()
                || (e.status() != Status.PUBLISHED && e.status() != Status.COMPLETED)
                || now.isBefore(e.schedule().startsAt())) {
            throw conflict(
                    "Docházku lze zapsat až od začátku zveřejněné akce pro aktivní účastníky.");
        }
        String correction = null;
        if (e.status() == Status.COMPLETED) {
            allowed(admin);
            correction = reason(request.reason());
        }
        if (request.played() != null && e.type() != Type.MATCH) {
            throw ApiException.invalidField("played", "Nastoupení lze nastavit pouze pro zápas.");
        }
        if (Boolean.TRUE.equals(request.played())
                && request.attendance() != Attendance.PRESENT
                && request.attendance() != Attendance.LATE) {
            throw ApiException.invalidField(
                    "played", "Nastoupení vyžaduje přítomnost nebo pozdní příchod.");
        }
        return correction;
    }
}
