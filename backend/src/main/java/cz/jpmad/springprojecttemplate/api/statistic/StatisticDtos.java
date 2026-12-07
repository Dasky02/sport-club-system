package cz.jpmad.springprojecttemplate.api.statistic;

import cz.jpmad.springprojecttemplate.api.event.EventDtos.EligiblePlayer;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class StatisticDtos {
    private StatisticDtos() {}

    public enum ValueType {
        INTEGER,
        DECIMAL,
        BOOLEAN,
        TEXT
    }

    public enum Aggregation {
        SUM,
        AVG,
        MIN,
        MAX,
        COUNT,
        COUNT_TRUE,
        NONE
    }

    public record Specification(
            @NotBlank @Size(max = 120) String name,
            @NotNull ValueType valueType,
            @NotNull Aggregation aggregation,
            @Size(max = 40) String unit,
            @Size(max = 22) String minValue,
            @Size(max = 22) String maxValue) {}

    public record DefinitionVersion(UUID id, int revision, Specification specification) {}

    public record Definition(
            UUID id,
            UUID sportId,
            String sportName,
            String version,
            boolean active,
            OffsetDateTime lockedAt,
            DefinitionVersion current) {}

    public record CreateDefinition(
            @NotNull UUID sportId, @NotNull @Valid Specification specification) {}

    public record AppendDefinitionVersion(
            @NotNull @Pattern(regexp = "0|[1-9][0-9]{0,18}") String version,
            @NotNull @Valid Specification specification) {}

    public record Activation(
            @NotNull @Pattern(regexp = "0|[1-9][0-9]{0,18}") String version,
            @NotNull Boolean active) {}

    public record Input(
            @NotNull UUID playerId,
            @NotNull UUID statisticDefinitionId,
            @NotNull UUID statisticDefinitionVersionId,
            @Size(max = 20) String integerValue,
            @Size(max = 22) String decimalValue,
            Boolean booleanValue,
            @Size(max = 1000) String textValue) {}

    public record Recorded(
            Input value, String playerName, String name, ValueType valueType, String unit) {}

    public record DraftOptions(List<Definition> definitions, List<EligiblePlayer> players) {}

    public record Aggregate(
            UUID definitionId,
            String name,
            String sportName,
            ValueType valueType,
            Aggregation aggregation,
            String unit,
            String value,
            String sampleCount) {}

    public record TeamTotals(
            String wins, String draws, String losses, String scoreFor, String scoreAgainst) {}

    public record StatisticSeason(UUID id, String name) {}

    public record Statistics(
            String played,
            TeamTotals teamTotals,
            List<Aggregate> values,
            List<StatisticSeason> seasons) {}
}
