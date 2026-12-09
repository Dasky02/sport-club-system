package cz.jpmad.springprojecttemplate.service.competition;

import cz.jpmad.springprojecttemplate.api.competition.dto.CompetitionDtos.*;
import cz.jpmad.springprojecttemplate.api.competition.dto.StandingDtos.*;
import org.springframework.stereotype.Component;

import java.math.BigInteger;
import java.util.*;

@Component
public class StandingCalculator {
    public record Ranking(Map<UUID, Totals> totals, List<List<UUID>> groups, List<Step> steps) {}

    public static final class Totals {
        private int wins;
        private int draws;
        private int losses;
        private long points;
        private long scored;
        private long conceded;
        private long scoredParts;
        private long concededParts;

        private void add(
                int order,
                int points,
                int scored,
                int conceded,
                long scoredParts,
                long concededParts) {
            if (order > 0) {
                wins++;
            } else if (order == 0) {
                draws++;
            } else {
                losses++;
            }
            this.points += points;
            this.scored += scored;
            this.conceded += conceded;
            this.scoredParts += scoredParts;
            this.concededParts += concededParts;
        }

        public Row row(EntryResponse entry, int rank) {
            return new Row(
                    entry.teamSeasonId(),
                    entry.displayName(),
                    rank,
                    wins + draws + losses,
                    wins,
                    draws,
                    losses,
                    Long.toString(points),
                    Long.toString(scored),
                    Long.toString(conceded));
        }
    }

    private record Game(OfficialMatch match, CompetitionScoring.Points points) {}

    private record Work(List<UUID> teams, int criterion) {}

    private record Pair(UUID first, UUID second) {
        static Pair of(UUID a, UUID b) {
            return a.compareTo(b) < 0 ? new Pair(a, b) : new Pair(b, a);
        }
    }

    public Ranking calculate(
            List<EntryResponse> entries, List<OfficialMatch> results, Configuration config) {
        var ids = entries.stream().map(EntryResponse::teamSeasonId).sorted().toList();
        var criteria =
                config.rankingCriteria().stream()
                        .sorted(Comparator.comparing(RankingCriterion::priority))
                        .toList();
        var games =
                results.stream()
                        .map(
                                match ->
                                        new Game(
                                                match,
                                                CompetitionScoring.points(match.score(), config)))
                        .toList();
        var totals = totals(ids, games);
        if (ids.isEmpty()) {
            return new Ranking(totals, List.of(), List.of());
        }

        int firstHead = 0;
        while (firstHead < criteria.size() && !headToHead(criteria.get(firstHead).metric())) {
            firstHead++;
        }
        int afterHead = firstHead;
        while (afterHead < criteria.size() && headToHead(criteria.get(afterHead).metric())) {
            afterHead++;
        }

        var pending = new ArrayDeque<Work>();
        var output = new ArrayList<List<UUID>>();
        var trace = new ArrayList<Step>();
        pending.add(new Work(ids, 0));
        while (!pending.isEmpty()) {
            Work work = pending.removeFirst();
            List<UUID> group = work.teams();
            int index = work.criterion();
            if (group.size() == 1 || index == criteria.size()) {
                output.add(group);
                continue;
            }
            RankingCriterion criterion = criteria.get(index);
            boolean head = headToHead(criterion.metric());
            Map<UUID, Totals> values = totals;
            if (head) {
                Set<UUID> scope = new HashSet<>(group);
                List<Game> miniGames =
                        games.stream()
                                .filter(
                                        g ->
                                                scope.contains(g.match().home())
                                                        && scope.contains(g.match().away()))
                                .toList();
                if (config.headToHeadMissingPolicy() == MissingPolicy.REQUIRE_COMPLETE
                        && !complete(group, miniGames, config.headToHeadMeetingsPerPair())) {
                    trace.add(new Step(criterion.metric(), Evaluation.SKIPPED_INCOMPLETE, group));
                    pending.addFirst(new Work(group, afterHead));
                    continue;
                }
                values = totals(group, miniGames);
            }
            List<List<UUID>> split = partition(group, values, criterion);
            if (split.size() > 1) {
                trace.add(new Step(criterion.metric(), Evaluation.SPLIT, group));
            }
            int next =
                    head && config.restartHeadToHeadOnSubgroup() && split.size() > 1
                            ? firstHead
                            : index + 1;
            for (int i = split.size() - 1; i >= 0; i--) {
                pending.addFirst(new Work(split.get(i), next));
            }
        }
        return new Ranking(totals, output, trace);
    }

    private static Map<UUID, Totals> totals(List<UUID> teams, List<Game> games) {
        Map<UUID, Totals> result = new HashMap<>();
        for (UUID team : teams) {
            result.put(team, new Totals());
        }
        for (Game game : games) {
            var match = game.match();
            var points = game.points();
            result.get(match.home())
                    .add(
                            points.order(),
                            points.home(),
                            match.score().homeScore(),
                            match.score().awayScore(),
                            match.homeParts(),
                            match.awayParts());
            result.get(match.away())
                    .add(
                            -points.order(),
                            points.away(),
                            match.score().awayScore(),
                            match.score().homeScore(),
                            match.awayParts(),
                            match.homeParts());
        }
        return result;
    }

    private static boolean complete(List<UUID> group, List<Game> games, int minimum) {
        if ((long) group.size() * (group.size() - 1) / 2 > games.size() / minimum) {
            return false;
        }
        Map<Pair, Integer> scheduled = new HashMap<>();
        for (Game game : games) {
            scheduled.merge(Pair.of(game.match().home(), game.match().away()), 1, Integer::sum);
        }
        for (int i = 0; i < group.size(); i++) {
            for (int j = i + 1; j < group.size(); j++) {
                if (scheduled.getOrDefault(Pair.of(group.get(i), group.get(j)), 0) < minimum) {
                    return false;
                }
            }
        }
        return true;
    }

    private static List<List<UUID>> partition(
            List<UUID> group, Map<UUID, Totals> values, RankingCriterion criterion) {
        Comparator<UUID> metric =
                (a, b) -> compare(values.get(a), values.get(b), criterion.metric());
        if (criterion.direction() == Direction.DESC) {
            metric = metric.reversed();
        }
        List<UUID> sorted =
                group.stream().sorted(metric.thenComparing(Comparator.naturalOrder())).toList();
        List<List<UUID>> partitions = new ArrayList<>();
        int from = 0;
        for (int to = 1; to < sorted.size(); to++) {
            if (metric.compare(sorted.get(from), sorted.get(to)) != 0) {
                partitions.add(sorted.subList(from, to));
                from = to;
            }
        }
        partitions.add(sorted.subList(from, sorted.size()));
        return partitions;
    }

    private static int compare(Totals a, Totals b, Metric metric) {
        return switch (metric) {
            case POINTS, HEAD_TO_HEAD_POINTS -> Long.compare(a.points, b.points);
            case WINS -> Integer.compare(a.wins, b.wins);
            case SCORE_DIFFERENCE, HEAD_TO_HEAD_SCORE_DIFFERENCE ->
                    Long.compare(a.scored - a.conceded, b.scored - b.conceded);
            case SCORE_FOR, HEAD_TO_HEAD_SCORE_FOR -> Long.compare(a.scored, b.scored);
            case SCORE_RATIO -> ratio(a.scored, a.conceded, b.scored, b.conceded);
            case PART_SCORE_DIFFERENCE ->
                    Long.compare(a.scoredParts - a.concededParts, b.scoredParts - b.concededParts);
            case PART_SCORE_RATIO ->
                    ratio(a.scoredParts, a.concededParts, b.scoredParts, b.concededParts);
        };
    }

    private static int ratio(long a, long b, long c, long d) {
        boolean infiniteA = a > 0 && b == 0;
        boolean infiniteB = c > 0 && d == 0;
        if (infiniteA || infiniteB) {
            return Boolean.compare(infiniteA, infiniteB);
        }
        return BigInteger.valueOf(a)
                .multiply(BigInteger.valueOf(Math.max(1, d)))
                .compareTo(BigInteger.valueOf(c).multiply(BigInteger.valueOf(Math.max(1, b))));
    }

    private static boolean headToHead(Metric metric) {
        return switch (metric) {
            case HEAD_TO_HEAD_POINTS, HEAD_TO_HEAD_SCORE_DIFFERENCE, HEAD_TO_HEAD_SCORE_FOR -> true;
            default -> false;
        };
    }
}
