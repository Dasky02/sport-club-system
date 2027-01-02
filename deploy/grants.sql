\set ON_ERROR_STOP on
BEGIN;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM club_app;
GRANT SELECT, INSERT, UPDATE ON
 club, coach_team_memberships, competition_entries, competition_forfeit_rules,
 competition_point_rules, competition_ranking_criteria, competition_seasons,
 competitions, conversation_participants, event_participants, event_teams, events,
 fee_assessments, fee_payments, guardian_links, match_formats, match_periods,
 match_result_players, match_result_revisions, matches, notification_deliveries,
 persons, player_match_statistics, player_profiles, player_team_memberships, seasons,
 sports, statistic_definitions, team_seasons, teams, users TO club_app;
GRANT SELECT, INSERT ON audit_log, competition_tie_decision_entries, competition_tie_decisions,
 conversations, conversation_participation_periods, message_reads, messages, notifications,
 statistic_definition_versions TO club_app;
GRANT DELETE ON competition_entries, competition_forfeit_rules, competition_point_rules,
 competition_ranking_criteria, event_teams, events, match_periods, match_result_players,
 match_result_revisions, matches, notification_deliveries, player_match_statistics TO club_app;
COMMIT;
