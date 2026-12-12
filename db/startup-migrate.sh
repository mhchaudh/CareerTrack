#!/usr/bin/env sh
set -eu

cd /app/db
for delay in 2 4 8 8 0; do
    if psql -X -w -qAt -c 'SELECT 1' >/dev/null 2>&1; then
        exec ./migrate.sh -w
    fi
    if [ "$delay" -gt 0 ]; then
        echo "Waiting for PostgreSQL before applying migrations." >&2
        sleep "$delay"
    fi
done

echo "PostgreSQL is unavailable or the migration credentials or TLS settings are invalid." >&2
exit 1
