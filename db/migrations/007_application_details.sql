ALTER TABLE careertrack.job_applications
    ADD COLUMN job_description text CHECK (char_length(job_description) BETWEEN 1 AND 30000),
    ADD COLUMN recruiter_name text CHECK (char_length(recruiter_name) BETWEEN 1 AND 200),
    ADD COLUMN recruiter_email text CHECK (char_length(recruiter_email) <= 254
        AND recruiter_email ~ '^[^[:space:]@]+@[^[:space:]@]+$'),
    ADD COLUMN cv_version text CHECK (char_length(cv_version) BETWEEN 1 AND 200),
    ADD COLUMN cover_letter_reference text CHECK (char_length(cover_letter_reference) BETWEEN 1 AND 300);

ALTER TABLE careertrack.application_notes
    ADD COLUMN updated_at timestamptz CHECK (updated_at >= created_at);
