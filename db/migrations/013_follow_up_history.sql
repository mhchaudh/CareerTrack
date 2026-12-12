CREATE TABLE careertrack.application_follow_up_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id uuid NOT NULL REFERENCES careertrack.job_applications(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('set', 'rescheduled', 'removed', 'completed', 'reopened')),
    previous_date date,
    follow_up_on date,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX application_follow_up_history_app_time_idx
    ON careertrack.application_follow_up_history (application_id, changed_at, id);

ALTER TABLE careertrack.application_follow_up_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE careertrack.application_follow_up_history FORCE ROW LEVEL SECURITY;

CREATE POLICY follow_up_history_ownership ON careertrack.application_follow_up_history
    USING (EXISTS (
        SELECT 1 FROM careertrack.job_applications
        WHERE id = application_follow_up_history.application_id
    ));

CREATE FUNCTION careertrack.record_follow_up_history() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
    event_kind text;
    old_date date;
    event_time timestamptz := clock_timestamp();
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.follow_up_on IS NULL THEN
            RETURN NEW;
        END IF;
        event_kind := 'set';
        event_time := NEW.created_at;
    ELSE
        old_date := OLD.follow_up_on;
        IF NEW.follow_up_on IS DISTINCT FROM old_date THEN
            event_kind := CASE WHEN NEW.follow_up_on IS NULL THEN 'removed'
                               WHEN old_date IS NULL THEN 'set' ELSE 'rescheduled' END;
        ELSIF NEW.follow_up_completed_at IS DISTINCT FROM OLD.follow_up_completed_at THEN
            event_kind := CASE WHEN NEW.follow_up_completed_at IS NULL THEN 'reopened' ELSE 'completed' END;
            event_time := COALESCE(NEW.follow_up_completed_at, event_time);
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    INSERT INTO careertrack.application_follow_up_history
        (application_id, kind, previous_date, follow_up_on, changed_at)
    VALUES (NEW.id, event_kind, old_date, NEW.follow_up_on, event_time);
    RETURN NEW;
END;
$$;

CREATE TRIGGER record_follow_up_history
    AFTER INSERT OR UPDATE OF follow_up_on, follow_up_completed_at ON careertrack.job_applications
    FOR EACH ROW EXECUTE FUNCTION careertrack.record_follow_up_history();
REVOKE EXECUTE ON FUNCTION careertrack.record_follow_up_history() FROM PUBLIC;
