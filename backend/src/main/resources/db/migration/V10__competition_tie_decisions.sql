CREATE TABLE competition_tie_decisions (
    id UUID PRIMARY KEY,
    competition_season_id UUID NOT NULL REFERENCES competition_seasons(id),
    results_revision BIGINT NOT NULL CHECK (results_revision >= 0),
    supersedes_decision_id UUID UNIQUE CHECK (supersedes_decision_id IS DISTINCT FROM id),
    reason VARCHAR(500) NOT NULL CHECK (length(trim(reason)) > 0),
    decided_by UUID NOT NULL REFERENCES users(id),
    decided_at TIMESTAMPTZ NOT NULL,
    UNIQUE (id,competition_season_id),
    UNIQUE (id,competition_season_id,results_revision),
    FOREIGN KEY (supersedes_decision_id,competition_season_id,results_revision)
        REFERENCES competition_tie_decisions(id,competition_season_id,results_revision)
);
CREATE INDEX ix_competition_tie_decisions_revision ON competition_tie_decisions(competition_season_id,results_revision);

CREATE TABLE competition_tie_decision_entries (
    decision_id UUID NOT NULL,
    competition_season_id UUID NOT NULL,
    team_season_id UUID NOT NULL,
    position INTEGER NOT NULL CHECK (position > 0),
    PRIMARY KEY (decision_id,team_season_id),
    UNIQUE (decision_id,position),
    FOREIGN KEY (decision_id,competition_season_id) REFERENCES competition_tie_decisions(id,competition_season_id),
    FOREIGN KEY (competition_season_id,team_season_id) REFERENCES competition_entries(competition_season_id,team_season_id)
);

CREATE FUNCTION prevent_tie_decision_rewrite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Tie decision history is immutable' USING ERRCODE='23514';
END $$;
CREATE TRIGGER competition_tie_decision_history BEFORE UPDATE OR DELETE ON competition_tie_decisions
    FOR EACH ROW EXECUTE FUNCTION prevent_tie_decision_rewrite();
CREATE TRIGGER competition_tie_entry_history BEFORE UPDATE OR DELETE ON competition_tie_decision_entries
    FOR EACH ROW EXECUTE FUNCTION prevent_tie_decision_rewrite();
