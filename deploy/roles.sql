\set ON_ERROR_STOP on
\getenv app APP_DB_PASSWORD
\getenv migration MIGRATION_DB_PASSWORD
BEGIN;
DO $$
BEGIN
    IF current_user IN ('club_app', 'club_migration') OR EXISTS (
        SELECT FROM pg_roles WHERE rolname IN ('club_app', 'club_migration')
            AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
    ) THEN
        RAISE EXCEPTION 'Reserved application role conflicts with a privileged account';
    END IF;
    IF EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace
            AND relname='flyway_schema_history' AND pg_get_userbyid(relowner)<>'club_migration') THEN
        RAISE EXCEPTION 'Migrate ownership on an isolated copy before enabling split roles';
    END IF;
END $$;
SET LOCAL log_statement = 'none';
SET LOCAL log_min_error_statement = 'panic';
\getenv admin PGPASSWORD
SELECT :'app' <> :'migration' AND :'admin' <> :'app' AND :'admin' <> :'migration' AS distinct_passwords \gset
\if :distinct_passwords
\else
    DO $$ BEGIN RAISE EXCEPTION 'Use distinct secrets for all three database roles'; END $$;
\endif
SELECT 'CREATE ROLE club_migration LOGIN' WHERE NOT EXISTS
    (SELECT FROM pg_roles WHERE rolname='club_migration') \gexec
SELECT 'CREATE ROLE club_app LOGIN' WHERE NOT EXISTS
    (SELECT FROM pg_roles WHERE rolname='club_app') \gexec
ALTER ROLE club_migration NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'migration';
ALTER ROLE club_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'app';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO club_migration;
GRANT USAGE ON SCHEMA public TO club_app;
CREATE EXTENSION IF NOT EXISTS btree_gist;
COMMIT;
