CREATE TABLE careertrack.application_documents (
    application_id uuid NOT NULL REFERENCES careertrack.job_applications(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('resume', 'cover-letter')),
    filename text NOT NULL CHECK (char_length(filename) BETWEEN 1 AND 255),
    extension text NOT NULL CHECK (extension IN ('pdf', 'doc', 'docx')),
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2097152),
    uploaded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (application_id, kind)
);

ALTER TABLE careertrack.application_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE careertrack.application_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY document_ownership ON careertrack.application_documents
    USING (EXISTS (
        SELECT 1 FROM careertrack.job_applications
        WHERE id = application_documents.application_id
    ));
