ALTER TABLE careertrack.interviews
    ADD COLUMN outcome text CHECK (outcome IN ('completed', 'advanced', 'rejected', 'cancelled', 'no-show')),
    ADD COLUMN outcome_recorded_at timestamptz,
    ADD CONSTRAINT interview_outcome_timestamp CHECK ((outcome IS NULL) = (outcome_recorded_at IS NULL));

CREATE FUNCTION careertrack.record_interview_outcome() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
    IF NEW.outcome IS DISTINCT FROM OLD.outcome THEN
        NEW.outcome_recorded_at := CASE WHEN NEW.outcome IS NOT NULL THEN clock_timestamp() END;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER record_interview_outcome
    BEFORE UPDATE OF outcome ON careertrack.interviews
    FOR EACH ROW EXECUTE FUNCTION careertrack.record_interview_outcome();
