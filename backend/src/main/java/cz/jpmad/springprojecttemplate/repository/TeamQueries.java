package cz.jpmad.springprojecttemplate.repository;

import cz.jpmad.springprojecttemplate.api.team.dto.TeamDtos.Page;

import lombok.RequiredArgsConstructor;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.NoSuchElementException;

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
        var result = JdbcPage.fetch(jdbc, sql, p, order, page, size, mapper);
        return new Page<>(result.items(), page, size, result.totalElements(), result.totalPages());
    }

    boolean exists(String sql, MapSqlParameterSource p) {
        Long n = jdbc.queryForObject(sql, p, Long.class);
        return n != null && n > 0;
    }
}
