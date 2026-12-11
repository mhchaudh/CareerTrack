#!/usr/bin/env bash
set -euo pipefail

if [[ ${CAREERTRACK_ENV:-} != development ]]; then
    echo "The synthetic seed requires CAREERTRACK_ENV=development and a development database." >&2
    exit 1
fi

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
exec psql -X -v ON_ERROR_STOP=1 "$@" -f seed.sql
