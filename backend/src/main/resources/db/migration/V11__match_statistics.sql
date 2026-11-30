CREATE TABLE statistic_definitions (
    id UUID PRIMARY KEY,
    sport_id UUID NOT NULL REFERENCES sports(id),
    version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    locked_at TIMESTAMPTZ
);
CREATE INDEX ix_statistic_definition_sport ON statistic_definitions(sport_id);

CREATE TABLE statistic_definition_versions (
    id UUID PRIMARY KEY,
    statistic_definition_id UUID NOT NULL REFERENCES statistic_definitions(id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    name VARCHAR(120) NOT NULL CHECK (length(trim(name)) > 0),
    value_type VARCHAR(7) NOT NULL CHECK (value_type IN ('INTEGER','DECIMAL','BOOLEAN','TEXT')),
    aggregation VARCHAR(10) NOT NULL,
    unit VARCHAR(40),
    min_value NUMERIC,
    max_value NUMERIC,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL,
    UNIQUE (statistic_definition_id,revision),
    UNIQUE (id,statistic_definition_id),
    CHECK (
        (value_type IN ('INTEGER','DECIMAL') AND aggregation IN ('SUM','AVG','MIN','MAX','COUNT','NONE'))
        OR (value_type='BOOLEAN' AND aggregation IN ('COUNT_TRUE','COUNT','NONE'))
        OR (value_type='TEXT' AND aggregation IN ('COUNT','NONE'))
    ),
    CHECK (value_type IN ('INTEGER','DECIMAL') OR (min_value IS NULL AND max_value IS NULL)),
    CHECK (min_value IS NULL OR max_value IS NULL OR min_value <= max_value),
    CHECK (min_value IS NULL OR min_value NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)),
    CHECK (max_value IS NULL OR max_value NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric))
);

CREATE TABLE player_match_statistics (
    result_revision_id UUID NOT NULL,
    player_id UUID NOT NULL,
    statistic_definition_id UUID NOT NULL,
    statistic_definition_version_id UUID NOT NULL,
    integer_value BIGINT,
    decimal_value NUMERIC(20,6),
    boolean_value BOOLEAN,
    text_value VARCHAR(1000),
    recorded_at TIMESTAMPTZ NOT NULL,
    recorded_by UUID NOT NULL REFERENCES users(id),
    PRIMARY KEY (result_revision_id,player_id,statistic_definition_id),
    FOREIGN KEY (result_revision_id,player_id) REFERENCES match_result_players(result_revision_id,player_id),
    FOREIGN KEY (statistic_definition_version_id,statistic_definition_id) REFERENCES statistic_definition_versions(id,statistic_definition_id),
    CHECK (num_nonnulls(integer_value,decimal_value,boolean_value,text_value)=1),
    CHECK (text_value IS NULL OR length(trim(text_value)) > 0),
    CHECK (decimal_value IS NULL OR decimal_value NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric))
);
CREATE INDEX ix_match_statistics_player ON player_match_statistics(player_id,result_revision_id);

CREATE FUNCTION p6_statistic_version_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE locked TIMESTAMPTZ; previous statistic_definition_versions%ROWTYPE;
BEGIN
    IF TG_OP <> 'INSERT' THEN
        RAISE EXCEPTION 'Statistic definition versions are immutable' USING ERRCODE='23514';
    END IF;
    SELECT locked_at INTO locked FROM statistic_definitions WHERE id=NEW.statistic_definition_id FOR UPDATE;
    SELECT * INTO previous FROM statistic_definition_versions WHERE statistic_definition_id=NEW.statistic_definition_id
        ORDER BY revision DESC LIMIT 1;
    IF NEW.revision <> COALESCE(previous.revision,0)+1 THEN
        RAISE EXCEPTION 'Statistic versions must follow in order' USING ERRCODE='23514';
    END IF;
    IF locked IS NOT NULL AND (NEW.value_type,NEW.aggregation,NEW.unit,NEW.min_value,NEW.max_value)
        IS DISTINCT FROM (previous.value_type,previous.aggregation,previous.unit,previous.min_value,previous.max_value) THEN
        RAISE EXCEPTION 'Statistic meaning is locked' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER statistic_definition_version_guard BEFORE INSERT OR UPDATE OR DELETE ON statistic_definition_versions
    FOR EACH ROW EXECUTE FUNCTION p6_statistic_version_guard();

CREATE FUNCTION p6_statistic_identity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.sport_id <> OLD.sport_id OR (OLD.locked_at IS NOT NULL AND NEW.locked_at IS DISTINCT FROM OLD.locked_at) THEN
        RAISE EXCEPTION 'Statistic identity and lock are immutable' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER statistic_definition_identity_guard BEFORE UPDATE ON statistic_definitions
    FOR EACH ROW EXECUTE FUNCTION p6_statistic_identity_guard();

CREATE TRIGGER match_statistics_history BEFORE INSERT OR UPDATE OR DELETE ON player_match_statistics
    FOR EACH ROW EXECUTE FUNCTION p6_result_child_guard();

CREATE FUNCTION p6_match_statistic_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE spec statistic_definition_versions%ROWTYPE; numeric_value NUMERIC;
BEGIN
    SELECT v.* INTO spec FROM statistic_definition_versions v
        JOIN statistic_definitions d ON d.id=v.statistic_definition_id
        JOIN match_result_players p ON p.result_revision_id=NEW.result_revision_id AND p.player_id=NEW.player_id
        JOIN match_result_revisions r ON r.id=p.result_revision_id AND r.decision='REGULAR'
        JOIN matches m ON m.event_id=r.event_id
        JOIN match_formats f ON f.id=m.match_format_id AND f.sport_id=d.sport_id
        WHERE v.id=NEW.statistic_definition_version_id AND v.statistic_definition_id=NEW.statistic_definition_id AND p.played;
    IF NOT FOUND OR
        (CASE spec.value_type
            WHEN 'INTEGER' THEN NEW.integer_value IS NULL
            WHEN 'DECIMAL' THEN NEW.decimal_value IS NULL
            WHEN 'BOOLEAN' THEN NEW.boolean_value IS NULL
            WHEN 'TEXT' THEN NEW.text_value IS NULL
            ELSE TRUE
        END) THEN
        RAISE EXCEPTION 'Statistic requires a matching definition and a player who played' USING ERRCODE='23514';
    END IF;
    numeric_value := COALESCE(NEW.integer_value::numeric,NEW.decimal_value);
    IF numeric_value < spec.min_value OR numeric_value > spec.max_value THEN
        RAISE EXCEPTION 'Statistic value is outside the definition bounds' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER match_statistics_value BEFORE INSERT OR UPDATE ON player_match_statistics
    FOR EACH ROW EXECUTE FUNCTION p6_match_statistic_guard();
