-- Only for a newly restored, disposable DemoExport database.
BEGIN;
DO $$
BEGIN
    IF current_database() <> 'demo' OR (SELECT count(*) FROM fee_assessments) <> 80
       OR (SELECT count(*) FROM player_profiles) <> 60 THEN
        RAISE EXCEPTION 'Expected a fresh demo';
    END IF;
END $$;
WITH inserted AS (
    INSERT INTO persons(id,first_name,last_name,birth_date)
    SELECT gen_random_uuid(), 'Test', 'Hráč ' || i, DATE '2001-06-01'
    FROM generate_series(1,940) i RETURNING id
)
INSERT INTO player_profiles(id,person_id) SELECT gen_random_uuid(),id FROM inserted;

INSERT INTO fee_assessments(id,person_id,season_id,title,amount,currency,due_on,created_by)
SELECT gen_random_uuid(), p.person_id, s.id, 'Tréninky ' || i, 500, 'CZK', current_date+15, u.id
FROM (SELECT person_id FROM player_profiles ORDER BY id LIMIT 984) p
CROSS JOIN generate_series(1,5) i
JOIN seasons s ON s.name='Klubová sezóna'
JOIN users u ON u.username IN ('podlesi-spravce','demo-spravce');

WITH thread AS (
    SELECT conversation_id,author_id,max(sent_at) AS latest FROM messages
    GROUP BY conversation_id,author_id HAVING count(*)=110
)
INSERT INTO messages(id,conversation_id,author_id,body,sent_at)
SELECT gen_random_uuid(),conversation_id,author_id,'Trénink ' || i, latest + i*interval '1 second'
FROM thread CROSS JOIN generate_series(1,190) i;

WITH target AS (
    SELECT starts_at, season_id, created_by, et.team_season_id
    FROM events e JOIN event_teams et ON et.event_id=e.id
    WHERE e.type='TRAINING'
    AND date_trunc('month',e.starts_at AT TIME ZONE 'Europe/Prague')=(
        SELECT date_trunc('month',starts_at AT TIME ZONE 'Europe/Prague')
        FROM events GROUP BY 1 HAVING count(*)=61)
    LIMIT 1
), added AS (
    INSERT INTO events(id,season_id,type,title,starts_at,ends_at,created_by)
    SELECT gen_random_uuid(),season_id,'TRAINING','Trénink ' || i, starts_at, starts_at+interval '1 hour',created_by
    FROM target CROSS JOIN generate_series(1,60) i RETURNING id
)
INSERT INTO event_teams SELECT added.id, target.team_season_id FROM added CROSS JOIN target;
COMMIT;
