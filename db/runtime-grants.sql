BEGIN;
GRANT USAGE ON SCHEMA careertrack TO :"runtime_role";
REVOKE SELECT ON careertrack.users, careertrack.auth_sessions FROM :"runtime_role";
GRANT SELECT ON careertrack.schema_migrations TO :"runtime_role";
GRANT SELECT (id, email, display_name, created_at) ON careertrack.users TO :"runtime_role";
GRANT SELECT (id, user_id, created_at, expires_at, revoked_at) ON careertrack.auth_sessions TO :"runtime_role";
GRANT SELECT, INSERT, DELETE ON careertrack.job_applications TO :"runtime_role";
GRANT UPDATE (company_name, role_title, applied_on, job_url, status, location, employment_type,
    deadline, salary_min, salary_max, currency, source, follow_up_on, follow_up_completed_at, notes, job_description, recruiter_name, recruiter_email) ON careertrack.job_applications TO :"runtime_role";
GRANT SELECT ON careertrack.application_status_history, careertrack.application_follow_up_history TO :"runtime_role";
GRANT SELECT, INSERT ON careertrack.interviews, careertrack.application_notes TO :"runtime_role";
GRANT UPDATE (title, starts_at, ends_at, location, interview_type, interviewer_name, preparation_notes, outcome)
    ON careertrack.interviews TO :"runtime_role";
GRANT DELETE ON careertrack.interviews TO :"runtime_role";
GRANT UPDATE (body, updated_at) ON careertrack.application_notes TO :"runtime_role";
GRANT DELETE ON careertrack.application_notes TO :"runtime_role";
GRANT SELECT, INSERT, DELETE ON careertrack.application_documents TO :"runtime_role";
GRANT UPDATE (filename, extension, content, uploaded_at) ON careertrack.application_documents TO :"runtime_role";
REVOKE EXECUTE ON FUNCTION careertrack.start_session(uuid, text, text) FROM :"runtime_role";
GRANT EXECUTE ON FUNCTION careertrack.password_account(text),
    careertrack.register_account(text, text, text, text, text),
    careertrack.start_verified_session(uuid, text, text, text), careertrack.session_account(text),
    careertrack.rename_account(text, text), careertrack.update_account_credentials(text, text, text),
    careertrack.revoke_session(text) TO :"runtime_role";
COMMIT;
