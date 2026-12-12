ALTER TABLE careertrack.interviews
    ADD COLUMN interview_type text CHECK (interview_type IN ('technical', 'hr', 'behavioral', 'hiring-manager', 'panel', 'other')),
    ADD COLUMN interviewer_name text CHECK (char_length(interviewer_name) BETWEEN 1 AND 200),
    ADD COLUMN preparation_notes text CHECK (char_length(preparation_notes) BETWEEN 1 AND 10000),
    ADD COLUMN original_starts_at timestamptz,
    ADD COLUMN rescheduled_at timestamptz,
    ADD CONSTRAINT interview_reschedule_timestamp CHECK ((original_starts_at IS NULL) = (rescheduled_at IS NULL));

CREATE OR REPLACE FUNCTION careertrack.record_interview_outcome() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.outcome_recorded_at := CASE WHEN NEW.outcome IS NOT NULL THEN clock_timestamp() END;
    ELSIF NEW.outcome IS DISTINCT FROM OLD.outcome THEN
        NEW.outcome_recorded_at := CASE WHEN NEW.outcome IS NOT NULL THEN clock_timestamp() END;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER record_interview_outcome ON careertrack.interviews;
CREATE TRIGGER record_interview_outcome
    BEFORE INSERT OR UPDATE OF outcome ON careertrack.interviews
    FOR EACH ROW EXECUTE FUNCTION careertrack.record_interview_outcome();

CREATE FUNCTION careertrack.record_interview_reschedule() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
    IF NEW.starts_at IS DISTINCT FROM OLD.starts_at THEN
        NEW.original_starts_at := COALESCE(OLD.original_starts_at, OLD.starts_at);
        NEW.rescheduled_at := clock_timestamp();
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER record_interview_reschedule
    BEFORE UPDATE OF starts_at ON careertrack.interviews
    FOR EACH ROW EXECUTE FUNCTION careertrack.record_interview_reschedule();
