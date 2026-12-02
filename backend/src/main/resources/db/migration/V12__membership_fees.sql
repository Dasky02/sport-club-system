CREATE TABLE fee_assessments (
    id uuid PRIMARY KEY,
    version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
    person_id uuid NOT NULL REFERENCES persons(id),
    season_id uuid NOT NULL REFERENCES seasons(id),
    title varchar(160) NOT NULL CHECK (btrim(title) <> ''),
    amount numeric(14,2) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
    currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    due_on date NOT NULL,
    cancelled boolean NOT NULL DEFAULT false,
    created_by uuid NOT NULL REFERENCES users(id)
);
CREATE INDEX ix_fee_assessments_person_season ON fee_assessments(person_id, season_id);
CREATE INDEX ix_fee_assessments_due ON fee_assessments(due_on) WHERE NOT cancelled;

CREATE TABLE fee_payments (
    id uuid PRIMARY KEY,
    fee_assessment_id uuid NOT NULL REFERENCES fee_assessments(id),
    amount numeric(14,2) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
    paid_on date NOT NULL,
    reference varchar(160),
    recorded_at timestamptz NOT NULL,
    recorded_by uuid NOT NULL REFERENCES users(id),
    cancelled_at timestamptz,
    cancelled_by uuid REFERENCES users(id),
    cancellation_reason varchar(500),
    CHECK ((cancelled_at IS NULL AND cancelled_by IS NULL AND cancellation_reason IS NULL)
        OR (cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND cancellation_reason IS NOT NULL
            AND btrim(cancellation_reason) <> '' AND cancelled_at >= recorded_at))
);
CREATE INDEX ix_fee_payments_assessment ON fee_payments(fee_assessment_id);

CREATE FUNCTION p7_guard_fee_assessment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE paid numeric; has_history boolean;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Fee assessment history cannot be deleted' USING ERRCODE = '23514';
    END IF;
    SELECT coalesce(sum(amount) FILTER (WHERE cancelled_at IS NULL), 0), count(*) > 0
      INTO paid, has_history FROM fee_payments WHERE fee_assessment_id = OLD.id;
    IF (NEW.id, NEW.created_by) IS DISTINCT FROM (OLD.id, OLD.created_by)
       OR (has_history AND (NEW.person_id, NEW.season_id, NEW.currency)
           IS DISTINCT FROM (OLD.person_id, OLD.season_id, OLD.currency))
       OR OLD.cancelled OR NEW.amount < paid OR (NEW.cancelled AND paid > 0) THEN
        RAISE EXCEPTION 'Invalid fee assessment change' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER fee_assessment_guard BEFORE UPDATE OR DELETE ON fee_assessments
    FOR EACH ROW EXECUTE FUNCTION p7_guard_fee_assessment();

CREATE FUNCTION p7_guard_fee_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE assessment fee_assessments%ROWTYPE; paid numeric;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Payment history cannot be deleted' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF OLD.cancelled_at IS NOT NULL OR NEW.cancelled_at IS NULL
           OR (NEW.id, NEW.fee_assessment_id, NEW.amount, NEW.paid_on, NEW.reference, NEW.recorded_at, NEW.recorded_by)
               IS DISTINCT FROM (OLD.id, OLD.fee_assessment_id, OLD.amount, OLD.paid_on, OLD.reference, OLD.recorded_at, OLD.recorded_by) THEN
            RAISE EXCEPTION 'Payment history is immutable except for cancellation' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;
    SELECT * INTO assessment FROM fee_assessments WHERE id = NEW.fee_assessment_id FOR UPDATE;
    SELECT coalesce(sum(amount), 0) INTO paid FROM fee_payments
        WHERE fee_assessment_id = NEW.fee_assessment_id AND cancelled_at IS NULL;
    IF assessment.cancelled OR NEW.cancelled_at IS NOT NULL OR paid + NEW.amount > assessment.amount THEN
        RAISE EXCEPTION 'Payment exceeds the available fee balance' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER fee_payment_guard BEFORE INSERT OR UPDATE OR DELETE ON fee_payments
    FOR EACH ROW EXECUTE FUNCTION p7_guard_fee_payment();

ALTER TABLE notifications DROP CONSTRAINT notifications_type_check,
    ALTER COLUMN event_id DROP NOT NULL,
    ADD COLUMN fee_assessment_id uuid REFERENCES fee_assessments(id),
    ADD CONSTRAINT ck_notification_source CHECK (
        (type IN ('EVENT_CREATED','EVENT_CHANGED','EVENT_CANCELLED','NOMINATION_PUBLISHED','NOMINATION_CHANGED')
            AND event_id IS NOT NULL AND fee_assessment_id IS NULL)
        OR (type IN ('FEE_DUE_SOON','FEE_OVERDUE','FEE_UNDELIVERABLE')
            AND event_id IS NULL AND fee_assessment_id IS NOT NULL)
    );
CREATE INDEX ix_notifications_fee_assessment ON notifications(fee_assessment_id) WHERE fee_assessment_id IS NOT NULL;
