# Firm storage

SQLite is the default. PostgreSQL is an alternative for a dedicated single-firm server. Both use the same sync API, role configuration, encryption key and evidence request routes. The application requires Node 24. Docker Compose accepts AUDIT_POSTGRES from the environment.

## Upgrade an existing 0.13 PostgreSQL server

Back up the database and stop the server. As database owner run `psql -v ON_ERROR_STOP=1 -d openaudit -f deployment/firm.sql` once, then start the 0.14 server. This adds the firm journal and policies. Fresh databases already include them through postgres.sql. SQLite creates the new table automatically.

Firm quality uses a separate transaction role and table. The API checks qualityFirm and qualityRole independently of engagement access. PostgreSQL policies restrict rows to the selected firm and require the authenticated actor on inserts. Use the same AUDIT_DATA_KEY across upgrades.

## Provision PostgreSQL

Use a fresh database on a private PostgreSQL instance. The integration suite uses PostgreSQL 17. As database owner, execute `psql -v ON_ERROR_STOP=1 -d openaudit -f deployment/postgres.sql` once. The script creates a cluster role named openaudit_app without login, the six tables, indexes, grants and engagement policies. Do not reuse that role across untrusted applications.

Create a dedicated login with inherited membership in openaudit_app. For example, run these lines in psql as the administrator, supplying a unique password at the prompt.

```sql
CREATE ROLE openaudit_service LOGIN INHERIT IN ROLE openaudit_app;
\password openaudit_service
```

Provide the service connection URI through AUDIT_POSTGRES in the server's secret store. Use a private socket or certificate-verified TLS to the database. Use a URL-encoded password. The application checks that the login inherits openaudit_app, lacks superuser and BYPASSRLS privileges, is independent of all engagement table owners, and has row security enabled on those tables.

Set AUDIT_DATA_KEY before starting the first instance. Use the same key across restarts. Back up the key separately. Start one server first to initialise the protection metadata. Never commit a database connection string, tokens, private keys, client records or local Docker volumes. Configure HTTPS for the firm application endpoint.

## Isolation and recovery

The API checks the authenticated user's engagement list and role before opening an engagement transaction. A transaction-scoped context sets the actor, role and engagement, and an advisory lock serialises changes to preserve cursor order. Policies isolate engagements. Client accounts only see requests addressed to them. The application login is trusted to set those variables, so keep its credentials on the server. Role enforcement on individual actions still depends on the API.

Follow the [backup and recovery drill](RECOVERY.md) alongside your database administrator’s PostgreSQL recovery procedures. Verify recovery in an isolated environment with the same AUDIT_DATA_KEY and matching server build. Use a backup role that can see all required rows. The restricted app login cannot make a complete backup. Do not switch live clients to a new database without reconciling changes and reinitialising client state. Neither database is automatically migrated into the other. Portable snapshots exclude sync credentials, server cursors and the client request queue.

## Test

Run `bash test/postgres.sh` on a host with Docker, OpenSSL and npm dependencies installed. The test starts an ephemeral container bound to a random loopback port, creates the schema and a random restricted login, verifies sync, read/write isolation and the client restriction, then stops the container. Pass `--browser` to exercise uploads, interrupted transfers, offline renewal and competing revisions with the web application running on port 4173.
