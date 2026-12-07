CREATE TABLE conversations (
    id uuid PRIMARY KEY,
    title varchar(160) NOT NULL CHECK (title ~ '[^[:space:]]'),
    team_season_id uuid NOT NULL REFERENCES team_seasons(id),
    created_by uuid NOT NULL REFERENCES users(id),
    created_at timestamptz NOT NULL
);
CREATE INDEX ix_conversations_team ON conversations(team_season_id);

CREATE TABLE conversation_participants (
    conversation_id uuid NOT NULL REFERENCES conversations(id),
    user_id uuid NOT NULL REFERENCES users(id),
    joined_at timestamptz NOT NULL,
    left_at timestamptz,
    context_checked_on date NOT NULL,
    PRIMARY KEY (conversation_id, user_id),
    CHECK (left_at IS NULL OR left_at >= joined_at)
);
CREATE INDEX ix_conversation_active_user ON conversation_participants(user_id, conversation_id) WHERE left_at IS NULL;

CREATE TABLE messages (
    id uuid PRIMARY KEY,
    conversation_id uuid NOT NULL,
    author_id uuid NOT NULL,
    body varchar(5000) NOT NULL CHECK (body ~ '[^[:space:]]'),
    sent_at timestamptz NOT NULL,
    FOREIGN KEY (conversation_id, author_id) REFERENCES conversation_participants(conversation_id, user_id)
);
CREATE INDEX ix_messages_conversation_time ON messages(conversation_id, sent_at, id);

-- Adjacent or overlapping memberships may supply the same continuous team access.
-- For an ended season check through its last day, with current account and guardian status.
CREATE FUNCTION p8_team_access(actor uuid, team_season uuid, today date, checked_on date)
RETURNS boolean LANGUAGE sql STABLE AS $$
    WITH eligible AS (
        SELECT u.id, u.person_id, u.account_type, s.starts_on, s.ends_on, least(today, s.ends_on - 1) AS through_day
        FROM users u CROSS JOIN team_seasons ts
        JOIN seasons s ON s.id=ts.season_id JOIN teams t ON t.id=ts.team_id
        WHERE u.id=actor AND u.enabled AND u.person_id IS NOT NULL AND ts.id=team_season
            AND t.is_club_team AND today>=s.starts_on
            AND (u.account_type='STANDARD' OR (u.role='USER' AND p3_has_active_guardian(u.person_id)))
    ), coverage AS (
        SELECT daterange(greatest(e.starts_on,m.valid_from), least(e.ends_on,coalesce(m.valid_to,e.ends_on)), '[)') AS days
        FROM eligible e JOIN coach_team_memberships m ON m.coach_user_id=e.id
        WHERE e.account_type='STANDARD' AND m.team_season_id=team_season
        UNION ALL
        SELECT daterange(greatest(e.starts_on,m.valid_from), least(e.ends_on,coalesce(m.valid_to,e.ends_on)), '[)')
        FROM eligible e JOIN player_profiles p ON p.person_id=e.person_id
        JOIN player_team_memberships m ON m.player_id=p.id WHERE m.team_season_id=team_season
        UNION ALL
        SELECT daterange(greatest(m.valid_from,(g.granted_at AT TIME ZONE 'Europe/Prague')::date),
                         least(e.ends_on,coalesce(m.valid_to,e.ends_on)), '[)')
        FROM eligible e JOIN guardian_links g ON g.guardian_person_id=e.person_id
        JOIN player_team_memberships m ON m.player_id=g.player_id
        WHERE e.account_type='STANDARD' AND g.revoked_at IS NULL AND m.team_season_id=team_season
            AND (g.granted_at AT TIME ZONE 'Europe/Prague')::date < least(e.ends_on,coalesce(m.valid_to,e.ends_on))
    )
    SELECT coalesce((SELECT (SELECT range_agg(days) FROM coverage)
        @> daterange(least(checked_on,e.through_day), e.through_day + 1, '[)') FROM eligible e), false)
$$;

-- Check the old context before a change and the new context after it. A still-valid
-- alternative can carry today's access forward without rewriting yesterday's evidence.
CREATE FUNCTION p8_reconcile_participants(as_of timestamptz, only_team uuid, only_user uuid, after_change boolean)
RETURNS void LANGUAGE sql VOLATILE AS $$
    WITH reference AS (
        SELECT (as_of AT TIME ZONE 'Europe/Prague')::date AS today
    ), checked AS MATERIALIZED (
        SELECT p.conversation_id, p.user_id, d.today,
               p8_team_access(p.user_id,c.team_season_id,d.today,
                   CASE WHEN after_change THEN d.today ELSE p.context_checked_on END) AS eligible
        FROM conversation_participants p JOIN conversations c ON c.id=p.conversation_id CROSS JOIN reference d
        WHERE p.left_at IS NULL AND (only_team IS NULL OR c.team_season_id=only_team)
            AND (only_user IS NULL OR p.user_id=only_user)
    )
    UPDATE conversation_participants p
        SET left_at=CASE WHEN x.eligible THEN NULL ELSE greatest(as_of,p.joined_at,(
                SELECT max(m.sent_at) FROM messages m
                WHERE m.conversation_id=p.conversation_id AND m.author_id=p.user_id
            )) END,
            context_checked_on=CASE WHEN x.eligible THEN greatest(x.today,p.context_checked_on) ELSE p.context_checked_on END
    FROM checked x
    WHERE (p.conversation_id,p.user_id)=(x.conversation_id,x.user_id) AND p.left_at IS NULL
        AND (NOT x.eligible OR x.today>p.context_checked_on)
$$;

CREATE FUNCTION p8_context_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE affected_team uuid; affected_user uuid; changed_at timestamptz := statement_timestamp();
BEGIN
    IF TG_TABLE_NAME='users' THEN
        affected_user := NEW.id;
    ELSIF TG_TABLE_NAME='guardian_links' THEN
        SELECT id INTO affected_user FROM users WHERE person_id=coalesce(NEW.guardian_person_id,OLD.guardian_person_id);
        IF NOT FOUND THEN RETURN coalesce(NEW,OLD); END IF;
    ELSE
        affected_team := coalesce(NEW.team_season_id,OLD.team_season_id);
        IF TG_TABLE_NAME='coach_team_memberships' THEN
            affected_user := coalesce(NEW.coach_user_id,OLD.coach_user_id);
        END IF;
    END IF;
    PERFORM p8_reconcile_participants(changed_at, affected_team, affected_user, TG_WHEN='AFTER');
    RETURN coalesce(NEW,OLD);
END $$;

CREATE TRIGGER p8_before_player_context BEFORE INSERT OR UPDATE OR DELETE ON player_team_memberships
    FOR EACH ROW EXECUTE FUNCTION p8_context_changed();
CREATE TRIGGER p8_after_player_context AFTER INSERT OR UPDATE OR DELETE ON player_team_memberships
    FOR EACH ROW EXECUTE FUNCTION p8_context_changed();
CREATE TRIGGER p8_before_coach_context BEFORE INSERT OR UPDATE OR DELETE ON coach_team_memberships
    FOR EACH ROW EXECUTE FUNCTION p8_context_changed();
CREATE TRIGGER p8_after_coach_context AFTER INSERT OR UPDATE OR DELETE ON coach_team_memberships
    FOR EACH ROW EXECUTE FUNCTION p8_context_changed();
CREATE TRIGGER p8_before_guardian_context BEFORE INSERT OR UPDATE OR DELETE ON guardian_links
    FOR EACH ROW EXECUTE FUNCTION p8_context_changed();
CREATE TRIGGER p8_after_guardian_context AFTER INSERT OR UPDATE OR DELETE ON guardian_links
    FOR EACH ROW EXECUTE FUNCTION p8_context_changed();
CREATE TRIGGER p8_before_account_context BEFORE UPDATE OF enabled, account_type, person_id, role ON users
    FOR EACH ROW WHEN ((OLD.enabled,OLD.account_type,OLD.person_id,OLD.role)
        IS DISTINCT FROM (NEW.enabled,NEW.account_type,NEW.person_id,NEW.role)) EXECUTE FUNCTION p8_context_changed();
CREATE TRIGGER p8_after_account_context AFTER UPDATE OF enabled, account_type, person_id, role ON users
    FOR EACH ROW WHEN ((OLD.enabled,OLD.account_type,OLD.person_id,OLD.role)
        IS DISTINCT FROM (NEW.enabled,NEW.account_type,NEW.person_id,NEW.role)) EXECUTE FUNCTION p8_context_changed();

CREATE FUNCTION p8_participant_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='DELETE' OR OLD.left_at IS NOT NULL
        OR (NEW.conversation_id,NEW.user_id,NEW.joined_at) IS DISTINCT FROM (OLD.conversation_id,OLD.user_id,OLD.joined_at)
        OR NEW.context_checked_on<OLD.context_checked_on THEN
        RAISE EXCEPTION 'Conversation participation history is protected' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER p8_participant_history BEFORE UPDATE OR DELETE ON conversation_participants
    FOR EACH ROW EXECUTE FUNCTION p8_participant_guard();

CREATE FUNCTION p8_message_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP<>'INSERT' OR NOT EXISTS (
        SELECT 1 FROM conversation_participants p WHERE p.conversation_id=NEW.conversation_id
            AND p.user_id=NEW.author_id AND p.left_at IS NULL AND p.joined_at<=NEW.sent_at
    ) THEN
        RAISE EXCEPTION 'Conversation message history is protected' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER p8_message_history BEFORE INSERT OR UPDATE OR DELETE ON messages
    FOR EACH ROW EXECUTE FUNCTION p8_message_guard();
