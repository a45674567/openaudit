# Backup and recovery drill

Use synthetic data on isolated systems. A server snapshot covers synchronised state, including client requests, draft indexes, transfer parts and the firm journal. Unsynchronised devices, browser vaults, identity configuration, keys and infrastructure are outside that snapshot. A portable engagement alone cannot recover the firm server.

## Prepare

1. Agree an acceptable loss window and downtime with the firm. Record the build commit, mode, backup time in UTC, database version, custodian, expected counts and last acknowledged work separately. Identify each replica and preserve its outstanding changes. Use the same server build for the first restore.
2. Use a private, encrypted working volume, including the temporary directory used for verification. Restrict filesystem access to the operator, including Windows ACLs. Allow space for the input, working copy and output. Protect residual temporary files after interruptions. An encrypted evaluation backup can contain a plaintext database when restored.
3. Supply a separate random 32-byte base64 key as `AUDIT_BACKUP_KEY` only to the backup process. Generate with a secure secret manager or `openssl rand -base64 32`. Escrow and test access separately from `AUDIT_DATA_KEY`. Never pass keys on the command line. The server needs its original data key, account assignments and mode. Losing either required key can prevent recovery.
4. Use Node 24. The tool creates a new file exclusively via a hard link on the destination filesystem. Choose a fresh name each time. Keep protected off-site and immutable copies with approved retention. Record authenticated inventory and custody separately to detect rollback to an older valid backup. Schedule and monitor jobs externally.

## SQLite

Supply the original `AUDIT_MODE` and `AUDIT_DATA_KEY` in the environment. Set a private temporary directory. Use a local filesystem supporting SQLite locking and hard links.

```sh
umask 077
node backup.mjs create /data/audit.sqlite -o /vault/trial.oabackup
node backup.mjs verify /vault/trial.oabackup
node backup.mjs restore /vault/trial.oabackup -o /drill/recovered.sqlite
AUDIT_DB=/drill/recovered.sqlite HOST=127.0.0.1 PORT=4198 node server.mjs --require-existing
```

Unset AUDIT_POSTGRES for SQLite. Use a new, isolated restore directory. The online snapshot includes committed WAL transactions. The tool checks database integrity, key and mode, decrypts stored payloads and reports record counts. Compare the output to the source inventory. Verification cannot establish business completeness. An existing target or SQLite sidecar stops recovery. Never copy a live database file alone.

## PostgreSQL

Use a trusted backup role with visibility across all row policies. Use a private service definition or socket and protected credential file. Run only against a dedicated server. Provision the matching roles on an isolated recovery cluster first. Use the correct versions of PostgreSQL tools and install required extensions. The commands below assume service names configured for the source and a **new empty** target database. Stop on any failure.

```sh
set -eu
umask 077
pg_dump --dbname=service=oa_source -Fc -f /private/source.dump
node backup.mjs pack-postgres /private/source.dump -o /vault/pg.oabackup
node backup.mjs verify /vault/pg.oabackup
node backup.mjs restore /vault/pg.oabackup -o /private/recovered.dump
pg_restore --single-transaction --exit-on-error --dbname=service=oa_drill /private/recovered.dump
```

The wrapper authenticates a completed custom dump and checks its file signature. Only a real restore and service rehearsal test PostgreSQL contents, permissions and the server key. Dumps may execute SQL during restore. Use trusted sources. Securely dispose of unwrapped files per firm policy. Point AUDIT_POSTGRES at the isolated target with the restricted service login, then run `node server.mjs --require-existing` on a private loopback port. Never use the backup role to run the server.

## Rehearse before reopening access

- Validate settings with `node server.mjs --check-config`. Start the recovered service with `--require-existing` to reject a missing database, table or protection marker. Check the actual connection target separately. A different valid store can still pass.
- Reconcile record counts, event IDs, firm entries, approvals, evidence bytes, draft histories and cursors. Confirm denied roles and other engagements cannot access records. Verify a new test write advances the sequence on a disposable copy.
- Keep the original server and devices isolated. Compare each replica with the recovery point. A 0.26 client sends its last acknowledged event ID with its cursor. A missing position or changed ID stops sync. Legacy numeric positions can detect missing rows only until upgraded. This check covers one position, not the entire history. Portal operations are separate. When background sync detects a mismatch, the app shows **Check recovery**, stops automatic sync and forgets the engagement connection for that session. Preserve the device and its pending work. Never clear their storage to silence an error.
- Have the recovery lead reconcile missing work and document exceptions before cutover. Re-enrol clean devices, retain originals under policy and monitor for stale clients. Record elapsed recovery time and lost work against the firm's objectives. Roll back to the isolated original if acceptance fails and preserve any new work separately.

Run `node --test test/recovery.test.ts` and `bash test/postgres.sh` for disposable drills. Run `python test/recovery.py` with the built app on port 4173 to test rollback and offline edit retention in Chromium. The PostgreSQL drill restores to another database inside a temporary cluster with pre-existing roles. It does not exercise loss of a whole cluster, off-site infrastructure, key escrow or recovery at client scale.

### File format

OAB1 is a server backup, separate from portable .audit files. It uses a four-byte ASCII identifier, a one-byte S or P type and a random 12-byte nonce as authenticated header, followed by AES-256-GCM ciphertext and a 16-byte tag. The key is never embedded. The tool authenticates before parsing or publishing restored bytes. Exit codes are 0 for success, 1 for operation failure and 2 for usage errors.

## Scheduled SQLite rehearsal

Use a private directory on an encrypted volume. For systemd, adapt the paths in openaudit-snapshot.service and openaudit-snapshot.timer. Set the original mode, database key and independent backup key in a protected backup-only environment file. Verify the service user can run Node 24 and Python 3.10+, access the database and create files on the backup volume. Test once manually before enabling the timer. It runs every six hours UTC with catch-up after downtime. Monitor service failures and storage capacity. Retention and immutable off-site copies remain an operator responsibility. No backups are deleted automatically.

```sh
umask 077
export TMPDIR=/private/rehearsal
python3 deployment/snapshot.py /private/rehearsal --create /data/audit.sqlite
python3 deployment/snapshot.py /private/rehearsal --status
python3 deployment/snapshot.py /private/rehearsal --as-of 2026-06-30T23:59:59Z -o /private/recovery/trial.sqlite
```

The first command creates, authenticates and restores the snapshot in a temporary directory. It compares inventories, then records the UTC job start time, duration, digest and counts. The status command checks local files against those reports and exits nonzero on missing or mismatched reports or an empty inventory. Keep an independently protected copy of the inventory. Local digests alone cannot detect deletion of a snapshot and its report together.

The time selector chooses the latest snapshot **started** on or before the cutoff. Writes during the snapshot may be included. It cannot replay transactions or guarantee exact historical state. Use native database recovery controls for that purpose. The PostgreSQL procedure above remains separate.

## PostgreSQL transaction replay rehearsal

Run `bash test/pitr.sh` from the repository with Docker and the PostgreSQL 17 Alpine image. This uses a disposable network-disabled cluster, local sockets, a read-only container and temporary storage. No firm host paths, database credentials or existing databases are used. The script installs the current schema, verifies a physical base backup, writes synthetic changes and a firm record, creates a named restore point and simulates an erroneous deletion and subsequent event. It waits for durable archiving in the fixture and replays the write-ahead log into a separate cluster. The drill checks the exact replay position, recovery of the review, exclusion of the later event and engagement isolation under the application role.

This exercises PostgreSQL storage recovery using synthetic placeholder payloads. For an actual deployment, protect base backups and the full archive chain on separate encrypted, immutable storage, track timeline history and test keys, original application startup and offline replica reconciliation before reopening. A named point must be created in advance. PostgreSQL archives and physical backups can expose the whole database cluster. Never use the disposable fixture's trust or storage configuration for a server.

## Device withdrawals after restore

The 0.44 SQLite backup check validates the stored device withdrawal records. Include the settings table in PostgreSQL backups. A database snapshot can establish only the withdrawals present at its capture time. Before allowing clients to reconnect, compare the restored device list against the current account configuration and independent incident register. Disable every withdrawn credential in configuration, including those revoked after the restore point. Restart and test denial with a synthetic revoked credential and continued access with an unaffected one. Record the outcome. In-memory edit reservations expire on restart. Review competing revisions before resuming work.

## Client portal recovery

With 0.45 the SQLite backup check also recomputes request PDF hashes, checks manifest order and verifies required acknowledgements against the recipient. After a restore, review account assignments before reopening access. In isolation, compare request statuses, message and return history, timestamps and PDF hashes with a separately retained synthetic receipt. Check each newly accepted document against the same submission ID in the portable archive. Verify a second client sees no request, an acknowledged replacement works and a logged reminder cannot be repeated that UTC day. Repeat these checks against a restored PostgreSQL dump. A portable engagement alone cannot restore the client portal, its discussions or pending uploads.
