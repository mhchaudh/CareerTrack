-- Only the trusted migration owner gets the cross-user policy used by these functions.
DO $$
BEGIN
    EXECUTE format('CREATE POLICY auth_user_lookup ON careertrack.users TO %I USING (true)', current_user);
    EXECUTE format('CREATE POLICY auth_session_lookup ON careertrack.auth_sessions TO %I USING (true)', current_user);
END;
$$;

CREATE FUNCTION careertrack.password_account(account_email text)
RETURNS TABLE (id uuid, password_hash text)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
AS $$
    SELECT u.id, u.password_hash FROM careertrack.users u
    WHERE u.email = account_email AND u.password_hash IS NOT NULL
$$;

CREATE FUNCTION careertrack.register_account(account_email text, account_name text, hashed_password text, digest text, previous_digest text)
RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
AS $$
    WITH account AS (
        INSERT INTO careertrack.users (email, display_name, password_hash)
        VALUES (account_email, account_name, hashed_password)
        ON CONFLICT (email) DO NOTHING RETURNING id
    ), revoked AS (
        UPDATE careertrack.auth_sessions SET revoked_at = now()
        WHERE token_digest = decode(previous_digest, 'hex') AND revoked_at IS NULL
          AND EXISTS (SELECT 1 FROM account)
    )
    INSERT INTO careertrack.auth_sessions (user_id, token_digest, expires_at)
    SELECT id, decode(digest, 'hex'), now() + interval '168 hours' FROM account
    RETURNING user_id
$$;

CREATE FUNCTION careertrack.start_session(account uuid, digest text, previous_digest text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
AS $$
    UPDATE careertrack.auth_sessions SET revoked_at = now()
    WHERE token_digest = decode(previous_digest, 'hex') AND revoked_at IS NULL;
    INSERT INTO careertrack.auth_sessions (user_id, token_digest, expires_at)
    VALUES (account, decode(digest, 'hex'), now() + interval '168 hours')
$$;

CREATE FUNCTION careertrack.session_account(digest text)
RETURNS TABLE (id uuid, email text, display_name text)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
AS $$
    SELECT u.id, u.email, u.display_name
    FROM careertrack.auth_sessions s JOIN careertrack.users u ON u.id = s.user_id
    WHERE s.token_digest = decode(digest, 'hex') AND s.revoked_at IS NULL AND s.expires_at > now()
$$;

CREATE FUNCTION careertrack.revoke_session(digest text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
AS $$
    UPDATE careertrack.auth_sessions SET revoked_at = now()
    WHERE token_digest = decode(digest, 'hex') AND revoked_at IS NULL
$$;

REVOKE ALL ON FUNCTION careertrack.password_account(text),
    careertrack.register_account(text, text, text, text, text),
    careertrack.start_session(uuid, text, text), careertrack.session_account(text),
    careertrack.revoke_session(text) FROM PUBLIC;
