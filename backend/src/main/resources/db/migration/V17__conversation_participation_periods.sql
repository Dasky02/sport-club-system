CREATE TABLE conversation_participation_periods (
    conversation_id uuid NOT NULL,
    user_id uuid NOT NULL,
    joined_at timestamptz NOT NULL,
    left_at timestamptz NOT NULL,
    context_checked_on date NOT NULL,
    PRIMARY KEY (conversation_id, user_id, joined_at),
    FOREIGN KEY (conversation_id, user_id) REFERENCES conversation_participants(conversation_id, user_id),
    CHECK (left_at >= joined_at)
);

CREATE FUNCTION p17_closed_participation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Closed conversation participation is immutable' USING ERRCODE='23514';
END $$;

CREATE TRIGGER p17_closed_participation_guard BEFORE UPDATE OR DELETE ON conversation_participation_periods
    FOR EACH ROW EXECUTE FUNCTION p17_closed_participation_guard();

CREATE OR REPLACE FUNCTION p8_participant_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='DELETE' OR (NEW.conversation_id,NEW.user_id) IS DISTINCT FROM (OLD.conversation_id,OLD.user_id)
        OR NEW.context_checked_on<OLD.context_checked_on THEN
        RAISE EXCEPTION 'Conversation participation history is protected' USING ERRCODE='23514';
    END IF;
    IF OLD.left_at IS NULL THEN
        IF NEW.joined_at IS DISTINCT FROM OLD.joined_at THEN
            RAISE EXCEPTION 'Current conversation join time is protected' USING ERRCODE='23514';
        END IF;
    ELSE
        IF NEW.left_at IS NOT NULL OR NEW.joined_at<=OLD.left_at OR EXISTS (
            SELECT 1 FROM messages m WHERE m.conversation_id=NEW.conversation_id AND m.sent_at>=NEW.joined_at
        ) THEN
            RAISE EXCEPTION 'Conversation rejoin requires a new period after existing messages' USING ERRCODE='23514';
        END IF;
        INSERT INTO conversation_participation_periods(conversation_id,user_id,joined_at,left_at,context_checked_on)
        VALUES (OLD.conversation_id,OLD.user_id,OLD.joined_at,OLD.left_at,OLD.context_checked_on);
    END IF;
    RETURN NEW;
END $$;
