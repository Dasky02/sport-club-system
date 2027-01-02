-- Maintenance for a verified case only. Defaults to a dry run.
-- Do not apply to a current member, player, guardian, payer or linked account.
\set ON_ERROR_STOP on
\if :{?apply}
\else
\set apply false
\endif
BEGIN;
SELECT id FROM club WHERE id=1 FOR UPDATE;
WITH changed AS (
    UPDATE persons p SET first_name='Bývalý', last_name='Člen',
        email=NULL, phone=NULL, birth_date=NULL
    WHERE p.id=:'person_id'::uuid
      AND NOT EXISTS (SELECT FROM users WHERE person_id=p.id)
      AND NOT EXISTS (SELECT FROM player_profiles WHERE person_id=p.id)
      AND NOT EXISTS (SELECT FROM guardian_links WHERE guardian_person_id=p.id)
      AND NOT EXISTS (SELECT FROM fee_assessments WHERE person_id=p.id)
      AND (first_name <> 'Bývalý' OR last_name <> 'Člen'
           OR email IS NOT NULL OR phone IS NOT NULL OR birth_date IS NOT NULL)
    RETURNING id
)
INSERT INTO audit_log(id, occurred_at, action, entity_type, entity_key, reason)
SELECT gen_random_uuid(), now(), 'PERSON_MINIMIZED', 'persons', jsonb_build_object('id',id),
       'Approved data minimization' FROM changed;
\if :apply
COMMIT;
\else
ROLLBACK;
\endif
