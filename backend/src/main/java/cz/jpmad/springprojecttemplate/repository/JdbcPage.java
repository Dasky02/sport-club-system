package cz.jpmad.springprojecttemplate.repository;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.util.List;
import java.util.Objects;

record JdbcPage<T>(List<T> items, String totalElements, int totalPages) {
    // Both queries use the same permission scope. Only repository SQL supplies the order.
    static <T> JdbcPage<T> fetch(
            NamedParameterJdbcTemplate jdbc,
            String sql,
            MapSqlParameterSource params,
            String order,
            int page,
            int size,
            RowMapper<T> mapper) {
        long count = Objects.requireNonNull(jdbc.queryForObject(
                "SELECT count(*) FROM (" + sql + ") scoped", params, Long.class));
        var bounds = new MapSqlParameterSource(params.getValues())
                .addValue("limit", size)
                .addValue("offset", (long) page * size);
        var items = jdbc.query(sql + " ORDER BY " + order + " LIMIT :limit OFFSET :offset", bounds, mapper);
        return new JdbcPage<>(items, Long.toString(count), (int) ((count + size - 1) / size));
    }
}
