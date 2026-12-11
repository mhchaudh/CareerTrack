BEGIN;

SELECT set_config('careertrack.user_id', '10000000-0000-4000-8000-000000000001', true);
INSERT INTO careertrack.users (id, email, display_name)
VALUES ('10000000-0000-4000-8000-000000000001', 'rowan@example.test', 'Rowan North')
ON CONFLICT (id) DO NOTHING;

INSERT INTO careertrack.job_applications (id, user_id, company_name, company_website, role_title, status, applied_on)
VALUES
    ('20000000-0000-4000-8000-000000000001', careertrack.request_user_id(),
     'Fieldnote Studio', 'https://fieldnote.example.test', 'Product Designer', 'interview', current_date - 4),
    ('20000000-0000-4000-8000-000000000002', careertrack.request_user_id(),
     'Vale Systems', 'https://vale.example.test', 'Frontend Engineer', 'screening', current_date - 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO careertrack.interviews (id, application_id, title, starts_at, ends_at)
VALUES ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'Portfolio review', now() + interval '2 days', now() + interval '2 days 45 minutes')
ON CONFLICT (id) DO NOTHING;

INSERT INTO careertrack.application_notes (id, application_id, body)
VALUES ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
    'Prepare two fictional projects for the portfolio review.')
ON CONFLICT (id) DO NOTHING;

SELECT set_config('careertrack.user_id', '10000000-0000-4000-8000-000000000002', true);
INSERT INTO careertrack.users (id, email, display_name)
VALUES ('10000000-0000-4000-8000-000000000002', 'morgan@example.test', 'Morgan Vale')
ON CONFLICT (id) DO NOTHING;

INSERT INTO careertrack.job_applications (id, user_id, company_name, role_title, applied_on)
VALUES ('20000000-0000-4000-8000-000000000003', careertrack.request_user_id(),
    'Juniper Works', 'Product Engineer', current_date - 1)
ON CONFLICT (id) DO NOTHING;

COMMIT;
