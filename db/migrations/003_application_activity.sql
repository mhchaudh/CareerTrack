CREATE TABLE careertrack.application_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id uuid NOT NULL REFERENCES careertrack.job_applications(id) ON DELETE CASCADE,
    previous_status careertrack.application_status,
    new_status careertrack.application_status NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK (previous_status IS DISTINCT FROM new_status)
);

CREATE INDEX application_status_history_application_date_idx
    ON careertrack.application_status_history (application_id, changed_at DESC, id);

CREATE TABLE careertrack.interviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id uuid NOT NULL REFERENCES careertrack.job_applications(id) ON DELETE CASCADE,
    title text NOT NULL CHECK (char_length(title) <= 160 AND title ~ '[^[:space:]]'),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz CHECK (ends_at > starts_at),
    location text CHECK (char_length(location) <= 300 AND location ~ '[^[:space:]]'),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX interviews_application_start_idx
    ON careertrack.interviews (application_id, starts_at, id);

CREATE TABLE careertrack.application_notes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id uuid NOT NULL REFERENCES careertrack.job_applications(id) ON DELETE CASCADE,
    body text NOT NULL CHECK (char_length(body) <= 10000 AND body ~ '[^[:space:]]'),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX application_notes_application_date_idx
    ON careertrack.application_notes (application_id, created_at DESC, id);

CREATE FUNCTION careertrack.record_application_status() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    old_status careertrack.application_status;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.status = OLD.status THEN
            RETURN NEW;
        END IF;
        old_status := OLD.status;
    END IF;

    INSERT INTO careertrack.application_status_history (application_id, previous_status, new_status)
    VALUES (NEW.id, old_status, NEW.status);

    RETURN NEW;
END;
$$;

CREATE TRIGGER record_application_status
    AFTER INSERT OR UPDATE OF status ON careertrack.job_applications
    FOR EACH ROW EXECUTE FUNCTION careertrack.record_application_status();

REVOKE EXECUTE ON FUNCTION careertrack.record_application_status() FROM PUBLIC;
