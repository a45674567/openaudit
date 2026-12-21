# Portable audit snapshot 0.2

Draft, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). A stored (uncompressed) ZIP of at most 200 MB with manifest.json, audit-trail.jsonl and, where present, evidence/originals/{document UUID}.pdf and financials/{ledger event UUID}.parquet. The manifest contains version "0.2", engagement UUID and files mapping relative paths to lowercase SHA-256 hex. Fingerprints detect accidental changes and do not authenticate authors. The event log is UTF-8, one event per line. PDF events contain empty data strings on disk. Restore attaches base64 bytes after fingerprint verification. No embedded database is required.

See event.schema.json for payloads. Amounts are integer cents and batch totals decimal strings of cents. Region x, y, w, h are normalised to the rendered page, origin top left, pages start at one. Decision links point to document target IDs. Concurrent revisions are those whose event IDs are not listed as parents on later decisions for that target. A resolution lists all conflicting parents. Reviews point to specific event IDs. Neither timestamps nor array order resolve conflicts.

The server accepts POST /api/sync with bearer authentication and JSON containing eng, cursor (initially zero) and events (up to 256). It returns events, cursor and more. Apply all events durably before advancing the cursor. Retry the same event ID after an interruption. Server change cursors are local to a database and excluded from portable files.

This draft reads versions 0.1 and 0.2 and writes version 0.2. Export original snapshots before experimenting. Unknown extensions, ZIP64, migrations and interoperable independent implementations have not been validated.


## Revisions and analytical records

Paper events retain the risk, assertion, work performed, adjustment, conclusion and pairs of transaction target and decision revision. Threshold events store the benchmark in cents and rates in basis points. Both follow the parent revision rule. Reviews can refer to decision, completed paper or threshold revisions. A completion checkpoint lists all non-checkpoint event IDs in sorted order. A changed set requires reassessment.

Ledger events store their input fields in Parquet. The manifest and ledger event fingerprint must agree. The original CSV fingerprint is distinct from the Parquet fingerprint. The general ledger and transaction populations are independent.

The 0.2 sample fingerprint is SHA-256 of compact UTF-8 JSON arrays [UUID,cents,currency] ordered by UUID. The draw function in src/audit.ts specifies the random stream, selection ordering and allocation. Persisted selections are ordered UUIDs with replacement possible for monetary unit testing. This is an experimental algorithm without professional validation.

The optional .auditx envelope contains the ASCII prefix OpenAudit-1, a random 16-byte salt, a 12-byte nonce and AES-256-GCM ciphertext with the 16-byte tag appended. The prefix is authenticated additional data. Derive the key from the UTF-8 passphrase using PBKDF2-SHA256 with 600,000 iterations. The decrypted content is an ordinary .audit file. The CLI validator accepts plaintext snapshots.
