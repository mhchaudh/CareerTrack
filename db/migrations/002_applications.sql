CREATE TYPE careertrack.application_status AS ENUM (
    'applied', 'screening', 'interview', 'offer', 'closed'
);

CREATE TABLE careertrack.job_applications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES careertrack.users(id) ON DELETE CASCADE,
    company_name text NOT NULL CHECK (char_length(company_name) <= 200 AND company_name ~ '[^[:space:]]'),
    company_website text CHECK (char_length(company_website) <= 2048 AND company_website ~ '[^[:space:]]'),
    role_title text NOT NULL CHECK (char_length(role_title) <= 200 AND role_title ~ '[^[:space:]]'),
    job_url text CHECK (char_length(job_url) <= 2048 AND job_url ~ '[^[:space:]]'),
    status careertrack.application_status NOT NULL DEFAULT 'applied',
    applied_on date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX job_applications_user_date_idx
    ON careertrack.job_applications (user_id, applied_on DESC, id);
