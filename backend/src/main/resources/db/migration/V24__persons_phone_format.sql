-- Keep unrecognised legacy numbers for manual correction.
WITH cleaned AS (
    SELECT id, nullif(translate(phone, ' ' || chr(160) || chr(8239), ''), '') AS value
    FROM persons WHERE phone IS NOT NULL
)
UPDATE persons p SET phone = c.value
FROM cleaned c WHERE p.id = c.id AND p.phone IS DISTINCT FROM c.value
    AND (c.value IS NULL OR (c.value ~ '^[+][1-9][0-9]{6,14}$'
        AND (c.value NOT LIKE '+420%' OR length(c.value) = 13)));

ALTER TABLE persons ADD CONSTRAINT persons_phone_format CHECK (
    phone IS NULL OR (phone ~ '^[+][1-9][0-9]{6,14}$'
        AND (phone NOT LIKE '+420%' OR length(phone) = 13))
) NOT VALID;

DO $$
BEGIN
    ALTER TABLE persons VALIDATE CONSTRAINT persons_phone_format;
EXCEPTION WHEN check_violation THEN
    RAISE WARNING 'Legacy phone numbers need correction before validating persons_phone_format';
END $$;
