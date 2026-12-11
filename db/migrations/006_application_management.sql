ALTER TYPE careertrack.application_status RENAME VALUE 'closed' TO 'withdrawn';
ALTER TYPE careertrack.application_status ADD VALUE 'saved' BEFORE 'applied';
ALTER TYPE careertrack.application_status ADD VALUE 'rejected' BEFORE 'withdrawn';

ALTER TABLE careertrack.job_applications
    ALTER COLUMN applied_on DROP NOT NULL,
    ADD COLUMN location text CHECK (char_length(location) BETWEEN 1 AND 200),
    ADD COLUMN employment_type text CHECK (employment_type IN
        ('full-time', 'part-time', 'contract', 'temporary', 'internship', 'other')),
    ADD COLUMN deadline date,
    ADD COLUMN salary_min numeric(12,2) CHECK (salary_min BETWEEN 0 AND 9999999999.99),
    ADD COLUMN salary_max numeric(12,2) CHECK (salary_max BETWEEN 0 AND 9999999999.99),
    ADD COLUMN currency text CHECK (currency ~ '^[A-Z]{3}$'),
    ADD COLUMN source text CHECK (char_length(source) BETWEEN 1 AND 200),
    ADD COLUMN follow_up_on date,
    ADD COLUMN notes text CHECK (char_length(notes) BETWEEN 1 AND 10000),
    ADD CONSTRAINT application_salary_order CHECK (salary_min <= salary_max),
    ADD CONSTRAINT application_salary_currency CHECK (
        (currency IS NOT NULL) = (salary_min IS NOT NULL OR salary_max IS NOT NULL)
    );
