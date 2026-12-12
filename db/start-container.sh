#!/usr/bin/env sh
set -eu

if [ -n "${DATABASE_MIGRATION_URL:-}" ]; then
    ./careertrack --migrate
elif [ "${RENDER:-}" = true ]; then
    echo "Set DATABASE_MIGRATION_URL to the Neon schema owner's direct PostgreSQL URL." >&2
    exit 1
fi

unset DATABASE_MIGRATION_URL
exec ./careertrack
