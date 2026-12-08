package cz.jpmad.springprojecttemplate.repository;

import cz.jpmad.springprojecttemplate.api.team.dto.TeamDtos.Page;

import lombok.RequiredArgsConstructor;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.NoSuchElementException;
import java.util.Objects;

@Component
@RequiredArgsConstructor
class TeamQueries {
    private final NamedParameterJdbcTemplate jdbc;

    <T> T one(String sql, MapSqlParameterSource p, RowMapper<T> mapper) {
        return jdbc.query(sql, p, mapper).stream()
                .findFirst()
                .orElseThrow(NoSuchElementException::new);
    }

    <T> Page<T> page(
            String sql,
            MapSqlParameterSource p,
            String order,
            int page,
            int size,
            RowMapper<T> mapper) {
        long count =
                Objects.requireNonNull(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM (" + sql + ") scoped", p, Long.class));
        p.addValue("limit", size).addValue("offset", (long) page * size);
        return new Page<>(
                jdbc.query(sql + " ORDER BY " + order + " LIMIT :limit OFFSET :offset", p, mapper),
                page,
                size,
                Long.toString(count),
                (int) ((count + size - 1) / size));
    }

    boolean exists(String sql, MapSqlParameterSource p) {
        Long n = jdbc.queryForObject(sql, p, Long.class);
        return n != null && n > 0;
    }
}
