ALTER TABLE careertrack.job_applications ADD COLUMN updated_at timestamptz;

CREATE FUNCTION careertrack.touch_application() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
    IF NEW IS DISTINCT FROM OLD THEN
        NEW.updated_at := clock_timestamp();
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER touch_application
    BEFORE UPDATE ON careertrack.job_applications
    FOR EACH ROW EXECUTE FUNCTION careertrack.touch_application();

CREATE FUNCTION careertrack.touch_application_activity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
BEGIN
    UPDATE careertrack.job_applications SET updated_at = clock_timestamp()
    WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.application_id ELSE NEW.application_id END;
    RETURN NULL;
END;
$$;

CREATE TRIGGER touch_application_notes
    AFTER INSERT OR UPDATE OR DELETE ON careertrack.application_notes
    FOR EACH ROW EXECUTE FUNCTION careertrack.touch_application_activity();
CREATE TRIGGER touch_application_interviews
    AFTER INSERT OR UPDATE OR DELETE ON careertrack.interviews
    FOR EACH ROW EXECUTE FUNCTION careertrack.touch_application_activity();
CREATE TRIGGER touch_application_documents
    AFTER INSERT OR UPDATE OR DELETE ON careertrack.application_documents
    FOR EACH ROW EXECUTE FUNCTION careertrack.touch_application_activity();
REVOKE EXECUTE ON FUNCTION careertrack.touch_application_activity() FROM PUBLIC;

CREATE INDEX job_applications_user_effective_date_idx
    ON careertrack.job_applications (user_id, COALESCE(applied_on, (created_at AT TIME ZONE 'UTC')::date), created_at, id);
CREATE INDEX job_applications_user_updated_idx
    ON careertrack.job_applications (user_id, COALESCE(updated_at, created_at) DESC, id);
CREATE INDEX job_applications_user_follow_up_idx
    ON careertrack.job_applications (user_id, follow_up_on) WHERE follow_up_on IS NOT NULL;
