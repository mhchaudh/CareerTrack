-- Lock the account before creating a session so a concurrent password change
-- cannot be followed by a new session authenticated with the old password.
CREATE FUNCTION careertrack.start_verified_session(account uuid, verified_hash text, digest text, previous_digest text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    PERFORM 1 FROM careertrack.users
    WHERE id = account AND password_hash = verified_hash FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;
    PERFORM careertrack.start_session(account, digest, previous_digest);
    RETURN true;
END;
$$;

CREATE FUNCTION careertrack.rename_account(digest text, account_name text)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
    WITH renamed AS (
        UPDATE careertrack.users u SET display_name = account_name
        FROM careertrack.session_account(digest) s WHERE u.id = s.id
        RETURNING u.id
    )
    SELECT EXISTS (SELECT 1 FROM renamed)
$$;

CREATE FUNCTION careertrack.update_account_credentials(digest text, verified_hash text, replacement_hash text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    account uuid;
BEGIN
    SELECT u.id INTO account
    FROM careertrack.session_account(digest) s JOIN careertrack.users u ON u.id = s.id
    WHERE u.password_hash = verified_hash FOR UPDATE OF u;
    IF NOT FOUND THEN
        RETURN false;
    END IF;

    -- Recheck the session after the account lock is acquired.
    PERFORM 1 FROM careertrack.auth_sessions
    WHERE user_id = account AND token_digest = decode(digest, 'hex')
      AND revoked_at IS NULL AND expires_at > clock_timestamp() FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;

    IF replacement_hash IS NULL THEN
        DELETE FROM careertrack.users WHERE id = account;
    ELSE
        UPDATE careertrack.users SET password_hash = replacement_hash WHERE id = account;
        UPDATE careertrack.auth_sessions SET revoked_at = clock_timestamp()
        WHERE user_id = account AND token_digest <> decode(digest, 'hex') AND revoked_at IS NULL;
    END IF;
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION careertrack.start_verified_session(uuid, text, text, text),
    careertrack.rename_account(text, text),
    careertrack.update_account_credentials(text, text, text) FROM PUBLIC;
