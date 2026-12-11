CREATE TABLE careertrack.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE
        CHECK (email = lower(email) AND char_length(email) <= 254
            AND email ~ '^[^[:space:]@]+@[^[:space:]@]+$'),
    display_name text NOT NULL CHECK (char_length(display_name) <= 120 AND display_name ~ '[^[:space:]]'),
    password_hash text CHECK (char_length(password_hash) BETWEEN 1 AND 512),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE careertrack.auth_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES careertrack.users(id) ON DELETE CASCADE,
    token_digest bytea NOT NULL UNIQUE CHECK (octet_length(token_digest) = 32),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
    revoked_at timestamptz CHECK (revoked_at >= created_at)
);

CREATE INDEX auth_sessions_user_expiry_idx
    ON careertrack.auth_sessions (user_id, expires_at DESC);
