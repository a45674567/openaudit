# Portable audit snapshot 0.1

Draft, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). A stored (uncompressed) ZIP of at most 200 MB with manifest.json, audit-trail.jsonl and evidence/originals/{document UUID}.pdf. The manifest contains version "0.1", engagement UUID and files mapping relative paths to lowercase SHA-256 hex. Fingerprints detect accidental changes and do not authenticate authors. The event log is UTF-8, one event per line. PDF events contain empty data strings on disk. Restore attaches base64 bytes after fingerprint verification. No embedded database is required.

See event.schema.json for payloads. Amounts are integer cents and batch totals decimal strings of cents. Region x, y, w, h are normalised to the rendered page, origin top left, pages start at one. Decision links point to document target IDs. Concurrent revisions are those whose event IDs are not listed as parents on later decisions for that target. A resolution lists all conflicting parents. Reviews point to specific event IDs. Neither timestamps nor array order resolve conflicts.

The server accepts POST /api/sync with bearer authentication and JSON containing eng, cursor (initially zero) and events (zero or one). It returns events, cursor and more. Apply all events durably before advancing the cursor. Retry the same event ID after an interruption. Server change cursors are local to a database and excluded from portable files.

This draft supports only version 0.1. Export original snapshots before experimenting. Unknown extensions, ZIP64, migrations and interoperable independent implementations have not been validated.
