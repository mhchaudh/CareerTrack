#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
export LC_ALL=C
shopt -s nullglob

files=(migrations/*.sql)
if (( ${#files[@]} == 0 )); then
    echo "No SQL migrations found." >&2
    exit 1
fi

for file in "${files[@]}"; do
    if [[ ! $file =~ ^migrations/[0-9]{3}_[a-z0-9_]+\.sql$ ]]; then
        echo "Invalid migration filename: $file" >&2
        exit 1
    fi
done

role_args=()
if [[ -n ${CAREERTRACK_RUNTIME_ROLE:-} ]]; then
    role_args=(-v "runtime_role=$CAREERTRACK_RUNTIME_ROLE")
fi

{
    cat <<'SQL'
SELECT pg_advisory_lock(hashtext('careertrack.schema_migrations'));
CREATE SCHEMA IF NOT EXISTS careertrack;
CREATE TABLE IF NOT EXISTS careertrack.schema_migrations (
    version text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);
SQL
    for file in "${files[@]}"; do
        version=${file#migrations/}
        version=${version%.sql}
        printf "SELECT EXISTS (SELECT 1 FROM careertrack.schema_migrations WHERE version = '%s') AS already_applied\n\\\\gset\n" "$version"
        printf '\\if :already_applied\n\\echo Skipping %s\n\\else\n\\echo Applying %s\nBEGIN;\n\\i %s\n' "$version" "$version" "$file"
        printf "INSERT INTO careertrack.schema_migrations (version) VALUES ('%s');\nCOMMIT;\n\\\\endif\n" "$version"
    done
    cat <<'SQL'
\if :{?runtime_role}
\i runtime-grants.sql
\endif
SELECT pg_advisory_unlock(hashtext('careertrack.schema_migrations'));
SQL
} | psql -X -v ON_ERROR_STOP=1 "${role_args[@]}" "$@"
