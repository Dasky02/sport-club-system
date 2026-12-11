ALTER TABLE users ADD COLUMN person_link_request_state VARCHAR(12);
ALTER TABLE users ADD CONSTRAINT ck_users_person_link_request_state CHECK (
    person_link_request_state IS NULL OR (
        person_id IS NULL AND account_type='STANDARD' AND person_link_request_state IN ('REQUESTED','DECLINED')
    )
);
