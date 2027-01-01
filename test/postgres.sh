#!/bin/bash
# Isolated integration fixture. Only a loopback port is published.
set -euo pipefail
export POSTGRES_PASSWORD=$(openssl rand -hex 24)
container=$(docker run --rm -d -p 127.0.0.1::5432 -e POSTGRES_PASSWORD postgres:17-alpine)
trap 'docker stop "$container" >/dev/null' EXIT
port=$(docker port "$container" 5432/tcp | cut -d: -f2)
for i in {1..30}; do
 if docker exec "$container" pg_isready -U postgres -h 127.0.0.1 >/dev/null; then break; fi
 sleep 1
done
docker exec -i "$container" psql -v ON_ERROR_STOP=1 -U postgres < deployment/postgres.sql
password=$(openssl rand -hex 24)
echo "CREATE USER integration PASSWORD '$password' IN ROLE openaudit_app;" | docker exec -i "$container" psql -v ON_ERROR_STOP=1 -U postgres
export AUDIT_DATA_KEY=$(openssl rand -base64 32)
export AUDIT_POSTGRES="postgres://integration:$password@127.0.0.1:$port/postgres"
export OPENAUDIT_EPHEMERAL_DATABASE=1
# The two profiles must never share a store. Clone the empty schema before testing.
docker exec "$container" createdb -U postgres -T postgres hardened
docker exec "$container" createdb -U postgres -T postgres rehearsal
OPENAUDIT_RECOVERY_CONTAINER="$container" node --test test/recovery.test.ts
AUDIT_POSTGRES="${AUDIT_POSTGRES%/*}/restored" node test/isolation.mjs
OPENAUDIT_HARDENED_TEST_POSTGRES="${AUDIT_POSTGRES%/*}/hardened" node --test test/hardening.test.ts
node --test test/practice-phase.test.ts test/disclosures.test.ts test/word-return.test.ts test/comparative-review.test.ts test/digital-review.test.ts test/components.test.ts test/intake.test.ts test/devices.test.ts test/rollover.test.ts test/sync.test.ts test/firm.test.ts test/filing.test.ts test/group.test.ts test/related.test.ts test/representations.test.ts test/laws.test.ts test/claims.test.ts test/governance.test.ts test/procedures.test.ts
node test/isolation.mjs
if [[ "${1:-}" == "--exercise" ]]; then bash test/exercise.sh "$container"; fi
if [[ "${1:-}" == "--browser" ]]; then
 python test/portal.py
 python test/intake.py
 python test/transfers.py
 python test/quality_team.py
 python test/firm_team.py
 python test/filing_team.py
 python test/replicas.py
fi
