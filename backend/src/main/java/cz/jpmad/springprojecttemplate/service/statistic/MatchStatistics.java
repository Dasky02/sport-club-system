package cz.jpmad.springprojecttemplate.service.statistic;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.event.EventDtos.EligiblePlayer;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.Decision;
import cz.jpmad.springprojecttemplate.api.result.MatchResultDtos.Revision;
import cz.jpmad.springprojecttemplate.api.statistic.StatisticDtos.*;
import cz.jpmad.springprojecttemplate.repository.MatchResultRepository;
import cz.jpmad.springprojecttemplate.repository.StatisticRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Called inside the result transaction and its club lock. */
@Component
@RequiredArgsConstructor
public class MatchStatistics {
    private final StatisticRepository data;
    private final MatchResultRepository results;

    private record PlayerStatistic(UUID player, UUID definition) {
        static PlayerStatistic of(Input input) {
            return new PlayerStatistic(input.playerId(), input.statisticDefinitionId());
        }
    }

    public DraftOptions options(UUID sport, UUID event, LocalDate day) {
        return new DraftOptions(data.activeForSport(sport), data.eligible(event, day));
    }

    public void stage(
            UUID sport,
            UUID event,
            UUID revision,
            LocalDate day,
            Decision decision,
            Revision previous,
            List<Input> requested,
            UUID actor,
            OffsetDateTime now) {
        var original = previous == null ? List.<Recorded>of() : data.recorded(previous.id());
        List<Input> values =
                requested == null && decision == Decision.REGULAR
                        ? original.stream().map(Recorded::value).toList()
                        : requested;
        if (values == null || values.isEmpty()) {
            replace(event, revision, List.of(), actor, now);
            return;
        }
        if (decision != Decision.REGULAR) {
            throw invalid("Statistiky lze zapsat jen pro odehraný zápas.");
        }
        Map<UUID, Definition> definitions =
                data.activeForSport(sport).stream()
                        .collect(Collectors.toMap(Definition::id, Function.identity()));
        Map<PlayerStatistic, Input> carried =
                original.stream()
                        .map(Recorded::value)
                        .collect(Collectors.toMap(PlayerStatistic::of, Function.identity()));
        Set<UUID> eligible = eligible(event, day);
        Set<PlayerStatistic> seen = new HashSet<>();
        List<Input> validated = new ArrayList<>();
        for (Input input : values) {
            var key = PlayerStatistic.of(input);
            if (!seen.add(key) || !eligible.contains(input.playerId())) {
                throw invalid(
                        "Statistika musí patřit nastoupivšímu hráči a každá definice se uvádí"
                            + " jednou.");
            }
            Definition definition = definitions.get(input.statisticDefinitionId());
            if (definition != null
                    && definition.current().id().equals(input.statisticDefinitionVersionId())) {
                validated.add(
                        StatisticValues.validate(input, definition.current().specification()));
            } else {
                var carriedValue = carried.get(key);
                if (carriedValue == null
                        || !carriedValue
                                .statisticDefinitionVersionId()
                                .equals(input.statisticDefinitionVersionId())) {
                    throw invalid(
                            "Vyberte aktuální definici sportu zápasu nebo zachovejte původní"
                                + " definici opravy.");
                }
                var spec =
                        data.version(
                                        input.statisticDefinitionId(),
                                        input.statisticDefinitionVersionId())
                                .orElseThrow();
                validated.add(StatisticValues.validate(input, spec));
            }
        }
        replace(event, revision, validated, actor, now);
    }

    public void prepareConfirmation(UUID event, Revision draft, LocalDate day) {
        var values = draft.statistics().stream().map(Recorded::value).toList();
        if (!values.isEmpty()) {
            Set<UUID> eligible = eligible(event, day);
            if (values.stream().anyMatch(value -> !eligible.contains(value.playerId()))) {
                throw new ApiException(
                        HttpStatus.CONFLICT,
                        "RESULT_ATTENDANCE_INCOMPLETE",
                        "Účast u některé statistiky se změnila. Upravte návrh výsledku.");
            }
        }
        results.replaceSnapshot(event, draft.id());
    }

    private void replace(
            UUID event, UUID revision, List<Input> values, UUID actor, OffsetDateTime now) {
        data.clear(revision);
        results.replaceSnapshot(event, revision);
        data.write(revision, values, actor, now);
    }

    private Set<UUID> eligible(UUID event, LocalDate day) {
        return data.eligible(event, day).stream()
                .map(EligiblePlayer::id)
                .collect(Collectors.toSet());
    }

    private static ApiException invalid(String message) {
        return ApiException.invalidField("statistics", message);
    }
}
