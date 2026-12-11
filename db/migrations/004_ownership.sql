CREATE FUNCTION careertrack.request_user_id() RETURNS uuid
LANGUAGE sql STABLE
SET search_path = pg_catalog
AS $$
    SELECT nullif(current_setting('careertrack.user_id', true), '')::uuid
$$;

ALTER TABLE careertrack.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE careertrack.users FORCE ROW LEVEL SECURITY;

CREATE POLICY user_ownership ON careertrack.users
    USING (id = careertrack.request_user_id());

ALTER TABLE careertrack.auth_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE careertrack.auth_sessions FORCE ROW LEVEL SECURITY;

CREATE POLICY session_ownership ON careertrack.auth_sessions
    USING (user_id = careertrack.request_user_id());

ALTER TABLE careertrack.job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE careertrack.job_applications FORCE ROW LEVEL SECURITY;

CREATE POLICY application_ownership ON careertrack.job_applications
    USING (user_id = careertrack.request_user_id());

ALTER TABLE careertrack.application_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE careertrack.application_status_history FORCE ROW LEVEL SECURITY;

CREATE POLICY status_history_ownership ON careertrack.application_status_history
    USING (EXISTS (
        SELECT 1 FROM careertrack.job_applications
        WHERE id = application_status_history.application_id
    ));

ALTER TABLE careertrack.interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE careertrack.interviews FORCE ROW LEVEL SECURITY;

CREATE POLICY interview_ownership ON careertrack.interviews
    USING (EXISTS (
        SELECT 1 FROM careertrack.job_applications
        WHERE id = interviews.application_id
    ));

ALTER TABLE careertrack.application_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE careertrack.application_notes FORCE ROW LEVEL SECURITY;

CREATE POLICY note_ownership ON careertrack.application_notes
    USING (EXISTS (
        SELECT 1 FROM careertrack.job_applications
        WHERE id = application_notes.application_id
    ));
