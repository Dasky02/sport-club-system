CREATE TABLE match_result_revisions (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES matches(event_id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    status VARCHAR(10) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','CONFIRMED','ANNULLED')),
    supersedes_revision_id UUID,
    decision VARCHAR(12) CHECK (decision IN ('REGULAR','FORFEIT_HOME','FORFEIT_AWAY')),
    home_score INTEGER CHECK (home_score >= 0),
    away_score INTEGER CHECK (away_score >= 0),
    ending VARCHAR(10) CHECK (ending IN ('REGULATION','OVERTIME','SHOOTOUT')),
    shootout_winner_home BOOLEAN,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL,
    confirmed_by UUID REFERENCES users(id),
    confirmed_at TIMESTAMPTZ,
    correction_reason VARCHAR(500),
    UNIQUE (id,event_id),
    UNIQUE (event_id,revision),
    FOREIGN KEY (supersedes_revision_id,event_id) REFERENCES match_result_revisions(id,event_id),
    CHECK (supersedes_revision_id IS DISTINCT FROM id),
    CHECK ((revision = 1) = (supersedes_revision_id IS NULL)),
    CHECK (correction_reason IS NULL OR length(trim(correction_reason)) > 0),
    CHECK (revision = 1 OR correction_reason IS NOT NULL),
    CHECK (num_nonnulls(decision,home_score,away_score) = CASE WHEN status = 'ANNULLED' THEN 0 ELSE 3 END),
    CHECK (((decision = 'REGULAR') IS TRUE) = (ending IS NOT NULL)),
    CHECK (((ending = 'SHOOTOUT') IS TRUE) = (shootout_winner_home IS NOT NULL)),
    CHECK (decision <> 'FORFEIT_HOME' OR (home_score < away_score AND correction_reason IS NOT NULL)),
    CHECK (decision <> 'FORFEIT_AWAY' OR (away_score < home_score AND correction_reason IS NOT NULL)),
    CHECK (
        (status = 'DRAFT' AND confirmed_by IS NULL AND confirmed_at IS NULL)
        OR (status <> 'DRAFT' AND confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL AND confirmed_at >= created_at)
    ),
    CHECK (status <> 'ANNULLED' OR supersedes_revision_id IS NOT NULL)
);
CREATE UNIQUE INDEX ux_match_one_draft ON match_result_revisions(event_id) WHERE status = 'DRAFT';

ALTER TABLE matches ADD COLUMN active_result_revision_id UUID;
ALTER TABLE matches ADD FOREIGN KEY (active_result_revision_id,event_id) REFERENCES match_result_revisions(id,event_id);

CREATE TABLE match_periods (
    result_revision_id UUID NOT NULL REFERENCES match_result_revisions(id),
    period_number INTEGER NOT NULL CHECK (period_number > 0),
    phase VARCHAR(10) NOT NULL CHECK (phase IN ('REGULATION','OVERTIME','SHOOTOUT')),
    home_score INTEGER NOT NULL CHECK (home_score >= 0),
    away_score INTEGER NOT NULL CHECK (away_score >= 0),
    PRIMARY KEY (result_revision_id,period_number),
    CHECK (phase <> 'SHOOTOUT' OR home_score <> away_score)
);

ALTER TABLE event_participants ADD UNIQUE (event_id,player_id,team_season_id);
CREATE TABLE match_result_players (
    result_revision_id UUID NOT NULL,
    event_id UUID NOT NULL,
    player_id UUID NOT NULL,
    team_season_id UUID NOT NULL,
    attendance VARCHAR(7) NOT NULL CHECK (attendance IN ('PRESENT','ABSENT','EXCUSED','LATE')),
    played BOOLEAN NOT NULL,
    PRIMARY KEY (result_revision_id,player_id),
    FOREIGN KEY (result_revision_id,event_id) REFERENCES match_result_revisions(id,event_id),
    FOREIGN KEY (event_id,player_id,team_season_id) REFERENCES event_participants(event_id,player_id,team_season_id),
    CHECK (NOT played OR attendance IN ('PRESENT','LATE'))
);
CREATE INDEX ix_result_player_history ON match_result_players(event_id,player_id,result_revision_id);

CREATE FUNCTION p6_result_history_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' AND OLD.status <> 'DRAFT' THEN
        RAISE EXCEPTION 'Final result revision is immutable' USING ERRCODE='23514';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF TG_OP = 'UPDATE' AND
       ((NEW.id,NEW.event_id,NEW.revision,NEW.supersedes_revision_id,NEW.created_by,NEW.created_at) IS DISTINCT FROM
        (OLD.id,OLD.event_id,OLD.revision,OLD.supersedes_revision_id,OLD.created_by,OLD.created_at)
        OR NEW.status = 'ANNULLED') THEN
        RAISE EXCEPTION 'Result revision identity is immutable' USING ERRCODE='23514';
    END IF;
    IF TG_OP = 'INSERT' AND (NEW.status = 'CONFIRMED' OR
       (NEW.supersedes_revision_id IS NOT NULL AND NOT EXISTS (
           SELECT 1 FROM match_result_revisions r
           WHERE r.id=NEW.supersedes_revision_id AND r.status<>'DRAFT' AND r.revision=NEW.revision-1
       ))) THEN
        RAISE EXCEPTION 'Result revision must follow a final revision' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER match_result_history_guard BEFORE INSERT OR UPDATE OR DELETE ON match_result_revisions
    FOR EACH ROW EXECUTE FUNCTION p6_result_history_guard();

CREATE FUNCTION p6_result_child_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' AND NOT EXISTS (
        SELECT 1 FROM match_result_revisions WHERE id=OLD.result_revision_id AND status='DRAFT' FOR SHARE
    ) THEN
        RAISE EXCEPTION 'Final result child is immutable' USING ERRCODE='23514';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF NOT EXISTS (
        SELECT 1 FROM match_result_revisions WHERE id=NEW.result_revision_id AND status='DRAFT'
            AND (TG_TABLE_NAME<>'match_periods' OR decision='REGULAR') FOR SHARE
    ) THEN
        RAISE EXCEPTION 'Result child needs a draft' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER match_period_history_guard BEFORE INSERT OR UPDATE OR DELETE ON match_periods
    FOR EACH ROW EXECUTE FUNCTION p6_result_child_guard();
CREATE TRIGGER match_player_history_guard BEFORE INSERT OR UPDATE OR DELETE ON match_result_players
    FOR EACH ROW EXECUTE FUNCTION p6_result_child_guard();

CREATE FUNCTION p6_active_result_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.active_result_revision_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM match_result_revisions
        WHERE id=NEW.active_result_revision_id AND event_id=NEW.event_id AND status='CONFIRMED'
    ) THEN
        RAISE EXCEPTION 'Active result must be confirmed' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER match_active_result_guard BEFORE INSERT OR UPDATE OF active_result_revision_id ON matches
    FOR EACH ROW EXECUTE FUNCTION p6_active_result_guard();
