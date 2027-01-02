package cz.jpmad.springprojecttemplate.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

public final class ClubTime {
    public static final ZoneId ZONE = ZoneId.of("Europe/Prague");

    private ClubTime() {}

    public static LocalDate date(Instant instant) {
        return LocalDate.ofInstant(instant, ZONE);
    }
}
