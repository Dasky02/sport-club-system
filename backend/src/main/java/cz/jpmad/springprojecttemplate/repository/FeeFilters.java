package cz.jpmad.springprojecttemplate.repository;

import cz.jpmad.springprojecttemplate.api.fee.FeeDtos.Search;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;

import java.time.LocalDate;

final class FeeFilters {
    private FeeFilters() {}

    private static String moneyTerm(String value) {
        if (value == null) return null;
        return value.replaceAll("(?U)\\s+", " ").strip()
                .replaceAll("(?<=\\d) (?=\\d)", "").replace('.', ',');
    }

    private static String folded(String expression) {
        return "translate(lower(" + expression + "), 'áčďéěíňóřšťúůýž', 'acdeeinorstuuyz')";
    }

    // Only fixed SQL expressions enter the query. A percent sign in a name is literal.
    private static void contains(StringBuilder where, MapSqlParameterSource params,
                                 String key, String expression, String value) {
        if (value == null || value.isBlank()) return;
        params.addValue(key, value.strip());
        where.append(" AND strpos(").append(folded(expression)).append(", ")
                .append(folded(":" + key)).append(") > 0");
    }

    static String where(Search search, LocalDate today, MapSqlParameterSource params) {
        var where = new StringBuilder(" WHERE true");
        if (Boolean.TRUE.equals(search.overdue())) {
            where.append(" AND due_on < :today AND balance > 0");
            params.addValue("today", today);
        }
        String name = "person_name || ' ' || season_name";
        String date = "to_char(due_on, 'FMDD. FMMM. YYYY')";
        String amount = "replace(amount::text, '.', ',') || ' ' || currency";
        String paid = "replace(paid::text, '.', ',') || ' ' || currency";
        String balance = "replace(balance::text, '.', ',') || ' ' || currency";
        var filters = search.filters();
        if (filters != null) {
            contains(where, params, "title", "title", filters.title());
            contains(where, params, "personName", name, filters.person());
            contains(where, params, "due", date, filters.dueOn());
            contains(where, params, "amount", amount, moneyTerm(filters.amount()));
            contains(where, params, "paid", paid, moneyTerm(filters.paid()));
            contains(where, params, "balance", balance, moneyTerm(filters.balance()));
            if (filters.status() != null) {
                where.append(" AND status=:status");
                params.addValue("status", filters.status().name());
            }
        }
        if (search.query() != null && !search.query().isBlank()) {
            String status = "CASE status WHEN 'PAID' THEN 'Zaplaceno' WHEN 'UNPAID' THEN 'Nezaplaceno' "
                    + "WHEN 'PARTIALLY_PAID' THEN 'Částečně zaplaceno' ELSE 'Zrušeno' END";
            String all = "concat_ws(' ', title, " + String.join(", ", name, date, amount, paid, balance, status, "amount::text", "paid::text", "balance::text") + ")";
            int index = 0;
            for (String term : search.query().strip().split("(?U)\\s+")) {
                contains(where, params, "word" + index++, all, term);
            }
        }
        return where.toString();
    }
}
