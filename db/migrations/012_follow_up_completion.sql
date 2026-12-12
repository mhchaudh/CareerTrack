ALTER TABLE careertrack.job_applications
    ADD COLUMN follow_up_completed_at timestamptz,
    ADD CONSTRAINT follow_up_completion_requires_date
        CHECK (follow_up_completed_at IS NULL OR follow_up_on IS NOT NULL);

CREATE FUNCTION careertrack.reset_follow_up_completion() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
    IF NEW.follow_up_on IS DISTINCT FROM OLD.follow_up_on THEN
        NEW.follow_up_completed_at := NULL;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER reset_follow_up_completion
    BEFORE UPDATE OF follow_up_on ON careertrack.job_applications
    FOR EACH ROW EXECUTE FUNCTION careertrack.reset_follow_up_completion();
