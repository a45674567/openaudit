# Firm server and offline access

Use separate test profiles and synthetic data only. See [deployment](../deployment/README.md), [hardening](../deployment/HARDENING.md) and [recovery](../deployment/RECOVERY.md).

## Firm server evaluation

The following defaults apply to evaluation mode. The same server serves the built UI and an optional event log. SQLite is the default. See [firm storage](../deployment/README.md) to configure PostgreSQL with row-level security. With no configuration, sync is disabled. Use one server per firm. Bind to loopback behind a TLS reverse proxy. Set the request size limit to 30 MB or greater. Configure AUDIT_USERS in the server environment, never in the repository. Generate a separate long random token for each account. Copy the engagement ID from Local workspace.

```json
[
  {"name":"Alex","token":"<random secret>","role":"preparer","engagements":["<uuid>"]},
  {"name":"Pat","token":"<partner secret>","role":"manager","engagements":["<uuid>"]},
  {"name":"Quinn","token":"<independent reviewer secret>","role":"reviewer","engagements":["<uuid>"]},
  {"name":"Lee","token":"<different secret>","role":"reviewer","engagements":["<uuid>"]}
]
```

Start with `npm start` or `docker compose up --build`. On the originating device enter the server URL, engagement ID and preparer's token in Local workspace. On a second device enter the same ID and server with its own token. This explicitly shares the entire engagement. Use a blank engagement for sync tests. The sample includes synthetic authors. For ordinary events managers may submit all types, preparers all except approvals, and reviewers notes and approvals only. Quality actions follow the separate partner and reviewer rules above. The server prohibits approval by the decision's uploader. Evaluation mode accepts self-declared authors for ordinary work. Never upload a reviewer’s work through a preparer account.

The active engagement polls every five seconds. Changes queue locally while disconnected. Tokens last for the tab session, reconnect after reopening. The server stores completed PDF and ledger events inline. Large payloads use resumable chunks. The server automatically combines disjoint draft fields derived from the same parent. Changes to conclusions, findings, assessments and evidence require manual resolution. Revoke tokens by restarting with updated configuration. Revocation cannot remove cached data. Back up the database with SQLite's online backup API. Do not swap server databases under live replicas. HOST, PORT, AUDIT_DB and AUDIT_ORIGINS configure binding, storage and additional trusted origins (comma-separated replacement list including Tauri origins).

## Offline access for firm deployments

Update the server before connecting updated clients. Once connected, the server assigns a role and a renewable access period, defaulting to seven days. Configure AUDIT_OFFLINE_HOURS with a positive number of hours up to 8760. An explicit server access denial or expiry hides the engagement and blocks writes and exports through the app. Reconnect with the original account to upload pending changes. Disconnected and expired copies retain unsynced changes. Standalone workspaces have no expiry. This is application-level enforcement based on the device clock, not remote erasure or cryptographic revocation. Use managed devices with encrypted storage.

## Client requests and access controls

With sync connected, preparers and managers can create a PDF request using the exact name of a configured client account. Configure a separate account with role `client` and only the relevant engagement IDs. The client uses `https://your-server/#client` and their own token. Share credentials through a secure channel. Client accounts can discuss their own open requests and upload 1–10 PDFs per response, up to 20 MB combined. Use Refresh on the staff side and inspect the files. For new imports, Received means that the firm server stored the PDFs and receipt in evidence. Sync to load them locally. Evidence evaluation and independent review remain separate. Treat uploads as untrusted input and run in isolation.

For identity provider access tokens set AUDIT_ISSUER and AUDIT_JWKS to HTTPS URLs and AUDIT_AUDIENCE to the API audience. Supply the subject in each account's `sub` field instead of a token. This mode verifies bearer JWT signatures, issuer, audience and expiry with JOSE. Use your existing identity provider to obtain access tokens. The app has no browser login redirect or automatic token refresh. The server records the authenticated uploader separately from the author. Hardened mode requires them to match for submitted events.

## Storage and recovery

Local event encryption is optional. Under Settings choose Encrypt local workspace. Back up first, close other tabs and keep the passphrase safe. Unlock after restart. Inactivity locks the vault after 15 minutes without a pointer press or keystroke. Stored events, ledger and PDF payloads use AES-256-GCM with random nonces. PBKDF2-SHA256 derives the local key from a passphrase with 600,000 iterations and a random salt. Encrypted exports use separate salts. IDs, profile, connection metadata, sync receipts and some preferences remain visible. Old plaintext backups and device remnants persist. Clearing browser data can delete all local work. Keys are not recoverable from the server.

For server encryption provision AUDIT_DATA_KEY as 32 random bytes encoded as base64 before first use of a **fresh** database. Keep it outside the source tree, back it up separately and restrict access to server configuration. It protects event and request bodies at rest. Routing and actor metadata remain visible. Existing unencrypted databases cannot be upgraded by setting this variable. Prefer full-disk encryption, HTTPS, encrypted backups and tested restoration. Enable the local vault separately on each device.
