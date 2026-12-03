CREATE FUNCTION p7_season_dates_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.starts_on, NEW.ends_on) IS DISTINCT FROM (OLD.starts_on, OLD.ends_on)
        AND EXISTS (SELECT 1 FROM fee_assessments WHERE season_id = OLD.id) THEN
        RAISE EXCEPTION 'Season dates in use by membership fees' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER fee_season_dates_guard BEFORE UPDATE ON seasons
    FOR EACH ROW EXECUTE FUNCTION p7_season_dates_guard();
