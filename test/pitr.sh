#!/bin/bash
# Synthetic named recovery point drill. The only input is the repository schema.
set -euo pipefail
program=$(cat <<'CONTAINER'
set -eu
umask 077
cd /tmp
mkdir archive socket
export PGHOST=/tmp/socket PGUSER=postgres PGDATABASE=postgres
initdb -D source --no-locale --encoding=UTF8 --auth-local=trust --auth-host=reject >/dev/null
cat >> source/postgresql.conf <<'CONF'
listen_addresses = ''
unix_socket_directories = '/tmp/socket'
archive_mode = on
archive_command = 'test ! -f /tmp/archive/%f && cp %p /tmp/archive/%f'
CONF
sql() { psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }
start() {
    pg_ctl -D "$1" -l "/tmp/$1.log" -w -t 30 start || { cat "/tmp/$1.log"; exit 1; }
}
start source
sql < /dev/stdin
sql -c "INSERT INTO changes (eng,id,actor,event) VALUES ('a','initial','tester','{}')"
pg_basebackup -D restored -X stream -c fast
pg_verifybackup restored
sql -c "BEGIN;
 INSERT INTO changes (eng,id,actor,event) VALUES ('a','wanted','tester','{}'),('b','separate','tester','{}');
 INSERT INTO firm_records (firm,id,actor,entry) VALUES ('a','review','tester','{}');
 COMMIT;"
point=$(sql -c "SELECT pg_create_restore_point('synthetic_review')")
sql -c "DELETE FROM firm_records; INSERT INTO changes (eng,id,actor,event) VALUES ('a','too-late','tester','{}')"
[ "$(sql -c 'SELECT count(*) FROM changes')" = 4 ]
[ "$(sql -c 'SELECT count(*) FROM firm_records')" = 0 ]
segment=$(sql -c 'SELECT pg_walfile_name(pg_switch_wal())')
for i in $(seq 1 30); do
    [ -f "source/pg_wal/archive_status/$segment.done" ] && break
    sleep 1
done
[ -f "source/pg_wal/archive_status/$segment.done" ]
pg_ctl -D source -w stop
cat >> restored/postgresql.conf <<'CONF'
archive_mode = off
restore_command = 'cp /tmp/archive/%f %p'
recovery_target_name = 'synthetic_review'
recovery_target_action = 'promote'
CONF
touch restored/recovery.signal
start restored
for i in $(seq 1 30); do
    [ "$(sql -c 'SELECT pg_is_in_recovery()')" = f ] && break
    sleep 1
done
[ "$(sql -c 'SELECT pg_is_in_recovery()')" = f ]
[ "$(sql -c "SELECT pg_last_wal_replay_lsn() = '$point'::pg_lsn")" = t ]
[ "$(sql -c "SELECT string_agg(id,',' ORDER BY seq) FROM changes")" = initial,wanted,separate ]
[ "$(sql -c 'SELECT id FROM firm_records')" = review ]
[ "$(sql -c "SET ROLE openaudit_app; SET audit.eng = 'a'; SET audit.role = 'reviewer';
 SELECT string_agg(id,',' ORDER BY seq) FROM changes")" = initial,wanted ]
pg_ctl -D restored -w stop
echo "Synthetic PostgreSQL replay stopped at $point. Earlier records, firm review and row isolation verified."
CONTAINER
)
docker run --rm -i --network none --user postgres --read-only \
    --tmpfs /tmp:rw,nosuid,nodev,mode=1777,size=512m \
    --entrypoint sh postgres:17-alpine -c "$program" < deployment/postgres.sql
