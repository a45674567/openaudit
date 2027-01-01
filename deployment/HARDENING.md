# Hardened firm evaluation

The 0.25 profile is for a controlled trial with synthetic data. It is opt-in. Local work and existing servers default to `AUDIT_MODE=evaluation`. Changing the profile is a new deployment. The database key check binds a fresh hardened store to this mode, so reopening it with evaluation settings fails. There is no automated migration or re-attribution of legacy work.

## Before starting

1. Provision a new dedicated SQLite path or a new PostgreSQL database using the [firm storage guide](README.md). Keep the key and environment settings in an access-controlled secret store. Restrict service and backup access. Use one firm per server.
2. Bind the service to loopback or an isolated container network behind a trusted TLS reverse proxy. Keep the backend port private. Enforce HTTPS, request limits, rate limits, timeouts and access logging at that boundary. Exclude request bodies, authorisation headers and query parameters from logs. Forward the original Origin header. Accept the `X-OpenAudit-Vault` header. The server does not terminate TLS.
3. Configure the following settings. Use a new random 32-byte key encoded as standard base64 with padding. For example, `openssl rand -base64 32` can produce a key. Store it separately from database backups. Rotation requires a planned migration. Never commit environment or backup files.

| Setting | Hardened profile |
| --- | --- |
| `AUDIT_MODE` | `hardened` |
| `AUDIT_DATA_KEY` | Required. Protects event and request bodies, firm records and staged transfer data. Routing and actor metadata remain visible. |
| `AUDIT_ORIGINS` | Comma-separated exact origins. Include the web app itself, e.g. `https://audit.example.org`, and only the desktop origins required, chosen from `tauri://localhost`, `http://tauri.localhost`, `https://tauri.localhost`. Loopback HTTP is available for local testing. Wildcards, paths and external HTTP origins are rejected. |
| `AUDIT_OFFLINE_HOURS` | Defaults to 24, with a maximum of 24. Choose a shorter window if required. This is an application safeguard using the device clock. |
| `AUDIT_USERS` | Nonempty JSON array of accounts as described in the [server guide](../docs/SERVER.md#firm-server-evaluation). Assign distinct engagement UUIDs within each account. Names must be unique after Unicode normalisation, case folding and spacing checks. Never recycle an identity. |
| `AUDIT_ISSUER`, `AUDIT_JWKS`, `AUDIT_AUDIENCE` | Configure all three and give each user a unique `sub` for identity provider tokens. Prefer short-lived access tokens. Otherwise assign each account a unique, randomly generated static bearer token of at least 32 characters. Length checks cannot measure randomness. |

Run the following with the same environment as the service. The preflight validates settings without contacting the identity provider, opening the database, printing secrets or binding a port. Verify the account count, identity method, expiry window, encryption and **hardened** mode. The name of this mode does not establish operational readiness.

```sh
node server.mjs --check-config
npm start
```

## Check the client boundary

- Start with a clean managed profile. Under **Settings** set the local preparer name exactly as provisioned. Enable **Encrypt local workspace**, then unlock. Create a new synthetic engagement and copy the engagement ID from **Local workspace** for account provisioning. Do this before entering shared work. The example engagement uses a local identity.
- Connect with the matching account. Staff sync, firm quality, transfer and staff portal access require the unlocked vault signal. The application sends this header only when the vault is unlocked. A header cannot attest to device security. The profile lookup and the client-only request portal operate without that header.
- The first connection checks pending author names before staging files. The server checks each submitted event against the authenticated name. Offline changes, original authorship before first upload and client clocks still rely on the device. One account cannot upload an entire multi-author archive as authenticated work. Preserve original archives separately.
- Test a second account and an offline conflict. Reconnect and reconcile it, then verify that independent review applies to the intended revision. Reviewers need a separate identity and a documented scope. Rejected records remain on the device. Preserve an encrypted backup before remediation. Investigate account, role, clock or source mismatches without rewriting historical authors.
- A browser Origin outside the list is rejected. Non-browser API clients may send no Origin and remain subject to authentication and authorisation. The service also sets anti-framing, no-referrer, MIME, cache and device permission headers. Restrict the network separately.

## Operational checks before any pilot expansion

1. Run `npm test`, `npm run build`, `python test/interop.py`, `python test/projections.py` and `bash test/postgres.sh`. The database fixture uses a temporary Docker container and separate encrypted databases for the two modes. With the app on port 4173, run `python test/hardened.py` and `python test/filing.py`. See the [standards validation matrix](../docs/STANDARDS.md).
2. Restore database backups on an isolated host with the original profile and key. Test a large transfer, revocation, expiry, late offline edits and reconciliation after recovery. Validate exported files independently. Protect plaintext Excel and audit exports. Keep tested backup copies outside the server.
3. Commission an independent assessment of identity lifecycle, token storage, dependencies, untrusted document isolation, retention and tamper resistance. Verify key recovery, incident response, role changes and device management. Remote revocation cannot erase cached or exported records. The built-in vault leaves metadata and possible historical device remnants.
4. Have a qualified Australian auditor evaluate the methodology and retained evidence against the applicable standards. Obtain independent security review, platform signing, deployment approval and a recovery drill before considering live records.

## Recovery in 0.26

Use a separate backup key, retain the original database key and mode, and follow the [recovery drill](RECOVERY.md). Start an isolated restored store with `--require-existing`. A stale device must retain local changes for reconciliation. [Verify downloads](SIGNING.md) before installing the desktop applications.

## Synthetic agreement review

Use synthetic, trusted PDFs only. Text is untrusted display data. No instructions in it are executed and no key or inference service is needed. The reader accepts PDFs up to 20 MB, reports text coverage and requires manual review of scans. Treat all exports as sensitive. Update the server and devices together before sharing contract evidence. Never reconnect an older client to a newer workspace.

## Synthetic tripwire drills

Settings → Synthetic security exercise provides a fabricated request checklist and a device log. Export → Synthetic exercise export creates a separate Excel evidence ZIP containing a labelled text file. Never use real records. Ordinary exports, PDFs and portable archives have no marker. The marker is an opaque demonstration identifier, never a secret or an authentication factor. Opening, scanning and previewing a pack are silent. Only deliberate activation records an event. An exercise cannot detect arbitrary file reads.

Paste the code into Settings on desktop or open the web address from the card in a new tab of the installed web app. Activate only in an authorised drill. The separate local IndexedDB stores only code, time and delivery and acknowledgement states. It is outside the vault. Acknowledge and clear test entries after the exercise. The queue holds 100 items. Only acknowledged, delivered entries are evicted automatically.

Delivery is off by default. In a browser, explicitly enable the same-origin listener in Settings for that tab. Keep the exercise view open when reconnecting or use Retry delivery. Only the marker goes to POST /exercise/events/{marker}, without cookies, redirection, engagement, user, PDF or audit credentials. A 204 response confirms delivery. Temporary failures receive up to three attempts per flush. A failed delivery stays local. Configure a private reverse proxy and suppress request URI logging for exercise routes. No external webhook, email, third-party URL or beacon is involved.

### Isolated listener

Use only on an authorised synthetic exercise host. Start and inspect separately from the firm application.

```sh
docker compose --profile exercise up --build -d exercise
docker compose --profile exercise exec -T exercise node listener.mjs list
docker compose --profile exercise exec -T exercise node listener.mjs ack ID
docker compose --profile exercise stop exercise
```

Replace ID with an alert identifier from the list. The non-root service has no network interface beyond loopback, no exposed port, no firm volume, no login implementation and no firm configuration. Give a private TLS reverse proxy access only to the exercise-socket volume, read-only, group 1000. Route exact /admin and /admin/login and the /exercise/events/ prefix to HTTP on /socket/exercise.sock. Never route to a real admin service. Remove cookies, authorisation, forwarded identity and request bodies at the proxy. Preserve the exercise header. Disable request logging, restrict request sizes and rate-limit upstream. Never mount the Docker socket. Without this routing the local drill still works but delivery remains pending.

Admin hits get a fixed denial and increment one counter per minute. Duplicate pack events are ignored. Inspect unacknowledged rows locally. The separate alerts volume holds category, derived identifier, timestamps, count and acknowledgement. No request data is retained beyond these fields. The journal trims to 1,000 rows and removes items older than 30 days on startup, list and writes. Stopping preserves the volume. Remove only the exercise volumes after the drill. The process limits requests to 120 per minute and connections to 24. Floods can suppress alerts. Never rely on it as the sole monitoring control.

Run `bash test/postgres.sh --exercise` with Docker Compose to test against a disposable PostgreSQL instance. It checks mount and credential isolation, no network route to that database and positive socket delivery.

### Automated access drill

A small firm may receive automated requests for configuration files and administrative routes. Automation might be assisted by AI. A hit cannot identify its operator or distinguish tooling from a person, a legitimate vulnerability scanner or a misconfigured monitoring probe.

Only on a dedicated synthetic exercise origin, optionally route **exactly** `/.env` and `/exercise/config/synthetic-drill-only` to the isolated listener as above. Never serve a file, forward to a real application or change production dotfile protection. GET on the first path returns a constant labelled text fixture containing a public, nonfunctional marker and a relative drill path. No environment values are read. The marker path always denies access. Neither route authenticates anyone. The firm server needs no decoy secret.

These routes and the two admin paths share a single admin alert bucket per UTC minute. Repeated access increases hits and reopens an acknowledged bucket. Grouping by time deliberately loses attribution and may merge unrelated probes. Review local counts against scheduled drills, check independently authorised logs if unexpected, then acknowledge. Do not automatically block a user, infer compromise or treat an empty journal as proof of safety.

## Passkey assurance and offline profiles

To require passkey authentication through a firm OIDC provider, configure an issuer policy that can only be satisfied by the intended WebAuthn authentication ceremony. Map its exact signed authentication context value to AUDIT_PASSKEY_ACR. Missing or different acr claims are rejected after normal token validation. Setting this without issuer, audience and JWKS fails startup. Test the provider policy, including fallback and account recovery. OpenAudit cannot infer the authentication method from a label alone. No resident key, private key or biometric is held by OpenAudit.

Settings → Device and sync status shows local queue counts, transfer parts and the current grant. Disconnect clears this tab's engagement sessions. Offline grants still last until expiry. To withdraw access revoke at the identity provider and server, control offline hours and use the firm's endpoint management. Web Locks serialise sync cursor updates for an engagement within a supporting browser profile. They cannot block another device or prevent divergent edits. Review each conflict and the chosen evidence links. Thread actions are advisory annotations without permission to approve an audit conclusion.

## Evidence exchange · 0.39

Use synthetic files only. All extraction and matching run locally. Named layouts and bank statement details enter the engagement history, including offline replicas, backups and portable files. Protect the original PDFs, statements, Excel workbooks, exports and local profiles. Only the statement and workbook digests, selected fields and resulting history are recorded for the two import workflows. Keep originals separately.

Install matching client and server builds. The server validates explicit allocations against original transaction and document values and checks bank assignments. Concurrent offline decisions can exceed a document balance. Preserve both histories, review allocation conflicts before clearance and sync all devices before filing. Cross-device reservations are unavailable.

The separate Excel add-in is optional VBA code. Do not relax Office policy. Use reviewed source or a verified release only under the firm's controls. Use ordinary macro-free XLSX files for the exchange. OpenAudit checks the Updates sheet and never evaluates formulas. This is not a general spreadsheet security scanner. Never open untrusted workbooks or follow unfamiliar links. Validate the original file and author independently. Re-export after each exchange to avoid stale updates.

## Financial analytics · 0.40

The optional analysis runs against the local ledger. Replaying a JSON report reads only its recognised method and strictly typed rule fields. Users cannot supply SQL, paths or connection settings. Treat a report as untrusted input. Independently compare the ledger fingerprints, exclusions, rule thresholds and software version. A syntactically valid report can specify entirely inappropriate thresholds.

Treat the Parquet ZIP, extracted report, payment JSON and downloaded examples as plaintext. Payment findings contain both source transactions. Control access to downloads and temporary files and remove them under the applicable retention policy. Saved workpaper drafts include fingerprints, parameters and aggregate results. They follow ordinary engagement permissions and sync. Previews and exported findings do not automatically become reviewed evidence. Keep using synthetic records only.

## Device credentials and request handling

For bearer accounts, replace the individual token with a devices array of 1–100 objects, each with a unique label, a distinct random token of at least 32 characters and a boolean revoked field. Provision secrets outside the repository using the existing protected account configuration. Never reuse labels within an account or secrets across accounts. This mode excludes OIDC. A device name identifies a credential, without binding it to physical hardware.

Set revoked to true and restart the service. Test both denial and continued access from another credential. A disconnected replica can retain its existing offline grant and local material. Preserve unsynced work and follow the incident procedure. Never assume remote deletion.

Upload limits are ten distinct synthetic PDFs and 20 MB combined. Inspect submissions before accepting them. Rejecting requests a replacement, removes the pending body and retains reason, name, hashes, time and actor metadata for new submissions. Previously downloaded copies and backups have independent lifetimes. A reminder records a staff action in the portal once per UTC day. It sends no email. Treat filenames, rejected imports, portable files, marked PDFs and Office exports as sensitive. None of these exports inherit the local vault's encryption. See the [production decision checks](../docs/PRACTICE.md#production-decision-evidence).

## 0.42 local evaluation controls

Treat all generated files, including group.json with its source rows and specialist observations, as sensitive workspace material. Keep local job inputs and outputs in a restricted directory. The cycle command creates new files exclusively with mode 0600 where supported. Configure Windows access controls separately. The operator controls recurrence and retention.

Document type suggestions are optional. The app checks /api/ps on 127.0.0.1 port 11434 for the named loaded model and rejects remote indicators before submitting one selected excerpt of up to 700 characters to /api/generate. Requests omit credentials and reject redirects. This check relies on the service's own description. Enforce offline operation independently, disable cloud features and deny outbound access for the runtime. The separate question tool has a wider context of up to five search results. Leave both unused on unverified machines. Treat model output as untrusted. A verbatim citation does not validate the classification. Automated tests simulate the runtime.

Check the exact build with an independent auditor and security reviewer. These exercises do not authorise any use of real data.

## Managed periods and Permanent instructions

For a coordinated 0.43 upgrade, first clear pending work on each replica and test backup recovery. The new POST /api/rollover path uses the same authorisation, origin and vault checks as sync. If a reverse proxy uses an allowlist, include that path. Give the manager both IDs through the existing engagement assignments. Provision and verify the new team's membership before creation. Limit destination access to people cleared for the transferred information.

The command accepts IDs, reporting period, reason and a fingerprint of the source event IDs. The server rejects arbitrary event payloads. It checks the fingerprint, rebuilds the selected work from its own records and writes one new file atomically. SQLite serialises the transaction. PostgreSQL takes both engagement locks in sorted order and uses only one row-security scope at a time. Ordinary sync cannot assert a managed origin. The fingerprint detects a changed set of revisions. It does not authenticate an exported file or prove the absence of unsynchronised edits.

Permanent is a write restriction within a shared engagement. Everyone with staff access to that engagement can read its contents. Once a workpaper is filed under Permanent or a Permanent subfolder, its target stays manager-controlled even if renamed or moved. Return it to a Permanent folder before carrying it forward. A reviewer can still record an independent review. The restriction does not provide selective disclosure, remote erasure or access control over standalone exports. A denied offline change can remain queued. Preserve the device and reconcile that work with the manager before continuing. Never share credentials to clear a queue.

## Live device withdrawal

Version 0.44 adds POST /api/devices and POST /api/reservations to the existing origin, vault and authentication controls. Allow these paths on the firm proxy if the features are used. Use an isolated synthetic deployment. Back up each profile and upgrade all components together. Older replicas cannot submit a new multi-parent workpaper without its reconciliation record. Resolve and sync open branches before upgrading.

- Set `"deviceAdmin": true` only on a dedicated manager account in AUDIT_USERS. The default is off. This grants **server-wide** visibility of registered staff names, device labels and withdrawal details, and the power to withdraw any other named staff credential. It is separate from engagement membership. Use a dedicated manager with access to a synthetic engagement to open the administration panel. Remove the delegation in configuration when no longer needed.
- Provision distinct random bearer credentials through the existing devices array. Keep tokens in the firm's secret store. A device label identifies a credential, without hardware attestation. The panel excludes client accounts and accounts without named devices. Manage federated credentials at the identity provider. The current credential cannot revoke itself.
- The panel uses random process-local handles. Refresh the list after a restart. Confirm the displayed owner and device before acting. The service records the administrator, UTC timestamp and a predefined reason against a token fingerprint in settings, using the existing database protection mode. It returns no token or fingerprint. Revocation persists across restarts and applies across engagements. Reusing a withdrawn token under a new label does not restore access. Issue a fresh random credential after verifying the replacement device.
- A disconnected device can still use its cached offline access window. Denial on the next sync stops automatic renewal and retains local edits. The local lock and expiry checks depend on the client and its clock. They provide no remote wipe, full-disk encryption or guarantee of absence of cached data. Use a separate protected OS profile per person and the encrypted vault.
- The reservations service coordinates one application process only. It does not exclude other writers, protect sensitive files or coordinate multiple server instances. Reviewers do not acquire reservations. A single shared account credential cannot distinguish two physical devices.
- Mirror withdrawals into the authoritative account configuration and independent incident register. A restore point taken before withdrawal may lack the decision. Follow [the recovery procedure](RECOVERY.md) before reopening access.

## Client requests

Upgrade the server, client portal and staff workstations together. Close old tabs and sync before upgrading. New staff clients require the atomic intake capability to create requests and import PDFs. Older clients can save local copies before learning of a server refusal. Reconcile those copies manually. Old Received entries do not acquire evidence receipts retroactively.

- Give each fictional client a distinct account. Never recycle names. The account name and engagement route access to the request, including discussion, prior return reasons, reminders, file names and hashes. With a data key the detail and PDF bodies are encrypted. Routing columns remain visible. The 100-message limit per request includes both parties. Each message is limited to 1,000 characters. Reviewers can inspect and download files but cannot issue requests, post replies or decide outcomes.
- A typed acknowledgement records a declaration by the authenticated account for the current upload. It supplies no independent identity proof, legal signature or non-repudiation. Check hashes against the original files. An exported JSON receipt can be edited. It is separate from the portable archive. Never treat a file name, hash or authenticated origin as evidence of safe content or sufficient audit evidence.
- Inspect untrusted PDFs in an isolated environment. The server checks header, size, base64 encoding and SHA-256. It does not scan for malicious content. Extraction fields are supplied by the staff workstation. Check them against the source. Sync cannot create server-issued receipt extensions. Receipt consistency checks in portable archives do not authenticate the sender.
- New filings close outstanding requests to changes. Review and settle old open requests before upgrading or filing. Older filed periods can lack this portal lock, so withdraw client access to them. Staff intake always checks the server filing barrier. Returning a submission cannot retract downloads, snapshots or backups.

## Portable file checks

Treat portable files, attachments and migration reports as untrusted and potentially sensitive. Use only synthetic examples, a controlled download location and a separate retained source. The workbench checks an unencrypted .audit file in memory and creates a new 2.0 copy without opening the record in the workspace. Avoid overwriting the original in the platform save dialog. A matching internal inventory cannot establish who created or supplied the file. Retain source hashes independently. Only invoke locally controlled reader executables. The CLI's optional Rust reader is executable code, never a path supplied by the archive.

## Second workspace

Both windows can display the same synthetic evidence. Check screen sharing, mirroring and monitor visibility before opening a second workspace. Close both windows when finished. A separate selection in the companion tab does not isolate stored evidence or create a second user. Changes are shared through the local store. Save before switching and check sync status in each window.

The browser opens the same app without an opener or referrer. Desktop display selection is limited to the main window and matched against current OS monitors when moving. The app does not add monitor details to engagement exports. If the selected monitor is gone, refresh the list and choose the current display. A window manager may override placement.

## Template files

Template exchange is manual and local. The JSON file is plaintext and limited to 32 KiB. It carries the series identifier, edition, body, condition and format. Heading, financial selection, local additions, evidence, engagement records and approvals stay out of the template file. Anything typed into the template body is shared verbatim. Inspect wording and verify the source through a trusted channel. Use synthetic wording only.

The importer checks the field list, supported placeholders and edition sequence. It does not authenticate the publisher. A series identifier and edition are matching information only. Use a new review for each application. The original approval remains on the earlier revision. The server and archive restore path recompute new controlled drafts against the specified source revisions. Workpaper users may subsequently edit procedures. Compare the stored calculation with the actual wording during review. Earlier designs lack the new update metadata.

The JSON template has no script, external lookup or formula language. Template exchange is separate from the full engagement archive, which includes supporting records. Keep backups of the original archives and test restoration before upgrading.

## Excel review files

Only use trusted synthetic exports. XLSX files are unencrypted. They include notes, reviewer labels, balances, identifiers and source fingerprints. Save to controlled local storage. Avoid sync folders, retain the original separately and dispose of test copies according to policy.

OpenAudit checks supported sheet values, direct references and cached answers against the selected local engagement. It does not execute workbook formulas or certify the file safe to open. Validation cannot prove authorship, detect every formatting change or discover newer data on another device. Refresh builds a new file from reviewed records and plain notes. It discards custom formatting and unsupported workbook content. No approval, journal or note is written back to the engagement.

The optional unsigned XLAM reads the selected open workbook and holds a session reference in memory. Recalculate after switches. Discard cached formula answers when the source is unavailable. The first binding and previous-source cells depend on user validation. An edited workbook could claim a false lineage. Revalidate each successor in OpenAudit. Follow [Excel acceptance guidance](../excel/README.md) and retain existing Office and PowerShell security settings.

## Tailored programme approval

AU-2 records the original questionnaire, selection reasons, exclusions and procedure identifiers in unencrypted exports. Treat Excel and portable files as sensitive training materials. A revision carries the original decisions forward. Review must identify a ready revision, include the review scope and come from an identity outside the preparer history of that revision. The firm server checks the authenticated name for these revisions and approvals. It rejects links without approval and refuses to serve a tailored record to a sync client missing the programmes capability.

Use separate named firm accounts and devices. A local profile is self-declared and can be changed. Offline approval establishes a workflow state only. Sync before relying on a review, check for competing versions and investigate discrepancies. A capability flag is a compatibility check. It does not authenticate a device. Keep clients and servers on the same release and retain older archives. AU-1, manual risks and standalone workpapers follow their earlier rules.

## Methodology distribution

Firm quality grants and engagement access stay separate. Team officers can prepare editions. A different director must approve the unchanged draft. Only a director can withdraw an approved edition. A standalone profile simulates these roles with self-declared names. Sync and resolve conflicts before distribution. A change to the quality system requires a fresh draft and review under that system.

An exported JSON file contains the methodology title, area, reporting period label and dates, standards references, rule wording, conditions, assertion, method, edition number and series and revision identifiers. Inspect text for sensitive content. The file is unencrypted and unsigned. Compare its SHA-256 with the publisher's value obtained independently. Schema checks and self-reported identifiers cannot prove that a file was issued by the firm. Keep approval notes and the firm journal separate.

Distribution is manual. No background call checks the latest version or revokes existing copies. Planning compares a proposed edition with those already used in that local engagement. An older first selection, a different series or another device may lack newer information. Check the firm's distribution and withdrawal register before use. Each engagement archive retains the full applied edition, including inactive conditional procedures.

Dated editions require the `methodologyPeriods` sync capability. Servers reject incompatible clients for affected records. Update the server and replicas together. Older undated records may still arrive from historic archives and queues. Check the Manual results and retain originals. The label is free text and the dates come from user input. Neither dates nor citations have an external source of authority. Inspect them against independent records. Keep personal and confidential details out of public references. Portable files and Excel exports also expose the engagement's applicability notes.

## Accounts preparation files

Use fictional material only. Preparation.json is an unsigned, unencrypted local copy of the selected template, preparer name, policy and note wording and source identifiers. Treat it and all account exports as sensitive. Store files in a controlled location. The engagement vault and server backup do not include separately saved drafts. Names are unverified. Inspect the incoming wording and confirm its provenance before use. A resumed export identifies the current preparer.

The importer accepts UTF-8 JSON up to 12 MB. It requires matching engagement, period end, report and financial revisions, trial source digest and ordered captions. Unknown fields, supplied financial values and invalid references are rejected. Identifiers and checksums cannot authenticate a publisher. The application rebuilds amounts locally. Word and Excel are static snapshots. No external workbook links, macros or formulas are required. Returning an edited Office document does not update the engagement, validate those edits or approve the draft. Check separately against the reviewed sources.

## Returned workbooks

Use only known synthetic OpenAudit exports. Retain the original preparation JSON independently of the returned workbook. Verify the source and file fingerprints through your own controls. A substituted baseline could conceal wording changes. Digests identify bytes and provide no authentication. No Office application, add-in, network service or model is required for comparison.

Use a JSON draft up to 12 MB and a macro-free XLSX up to 10 MB. The workbook archive check limits declared expansion to 64 MB and 2,500 entries. Keep the five sheets visible and unmerged. Formula and object-valued cells, hidden rows or columns, changed source identifiers, and more than 500 differences stop the check. Treat spreadsheets as untrusted. Package and value checks cannot certify the absence of active content, misleading formatting or malicious files. The marked copy rebuilds values locally with new styles and comments. It omits input formatting, annotations and embedded objects. Never substitute it for the original evidence.

Both input files remain outside the audit trail. Saving records the returned filename, hashes, changed text, amounts and explanations in the engagement. These can sync to authorised replicas and appear in exports and backups. Secure all copies, including the unencrypted marked workbook and evidence pack. Back up before updating clients and server together.

## Disclosure reviews

Preserve each preparation file separately in controlled storage. The assessment retains a wording fingerprint, topic answers, references, linked captions, professional rationale and source revisions. Those fields enter the local engagement, backups, exports and any authorised replica sync. Draft accounts and evidence ZIP files are unencrypted. A fingerprint permits comparison with supplied wording and cannot authenticate its origin. Keep source documents and assess changes independently. The application never retrieves regulator guidance automatically. Use synthetic examples only and upgrade all clients and the firm server together before saving AU-1 records.

## Group preparation

Use synthetic, trusted files only. The maximum for each input is 10 MB. The calculator supports up to 100 components, 50,000 listing lines, 10,000 group accounts, 10,000 elimination rows and 50,000 translated component accounts in aggregate. A saved preparation is bounded at 15 MB. Supply exact decimal text for large numbers. Hidden rows, hidden columns, formula cells, merged ranges and additional worksheets stop workbook intake. These checks cannot authenticate a file or its contents.

The saved workpaper stores the parsed listings, rate assumptions, filenames, source digests and any comparison trial. These can sync to the firm and authorised replicas and enter backups. Access remains engagement-wide for staff. Preserve original files separately. Replay checks the stored amounts and relationships. It cannot recalculate the original file digest without the original bytes. Protect unencrypted CSV, JSON, ZIP and Excel exports, including exception packs. Upgrade all clients and the firm server together after a verified backup.

## Group statement inputs

Use synthetic schedules only. Update all clients and the server before saving version 2 group preparations. Earlier clients that validate version 1 only can reject these files. Retain a verified backup before updates. Original file fingerprints identify bytes at import. Preserve originals separately for independent comparison. Recalculation cannot authenticate the input, validate the accounting policy or establish an independent origin for the comparison trial.

The engagement contains the caption map and both periods of component movements. Authorised readers of the engagement can see every component. Team replicas sync the parsed inputs to the configured firm server. Statement and diagnostic ZIPs, the Excel evidence pack and portable exports are unencrypted. A diagnostic pack includes the inputs and underlying amounts even when statement CSVs are withheld. Keep exports within the synthetic exercise environment.

## Component assignments

Use only synthetic material. Upgrade the client, server and deployment together. Back up first. Use separate managed browser or operating system profiles for each staff member. Never give a component-only operator an existing group team profile. Offline grants are local controls and expire on the usual schedule. A server assignment change cannot erase data already downloaded, printed or exported. Require the vault and device controls for a hardened pilot.

Set `AUDIT_COMPONENTS` in the firm server environment. The default is an empty list. This illustrative entry links an existing synthetic group engagement to a **fresh** workspace UUID. Replace both identifiers for each exercise. The period is a descriptive label.

```json
[{
  "group": "ec9e16bc-fed7-4db2-a829-d517b7796689",
  "workspace": "55983811-ac20-453c-b954-020d24e03884",
  "code": "NORTH",
  "name": "North Manufacturing",
  "period": "June 2026"
}]
```

Prepare the following assignments in `AUDIT_USERS`. These examples show the assignment fields only. Add distinct credentials using the configured server authentication method. Keep every credential outside source control and the exercise files.

```json
[
  {"name":"Partner","role":"manager","engagements":["ec9e16bc-fed7-4db2-a829-d517b7796689"],"componentWorkspaces":["55983811-ac20-453c-b954-020d24e03884"]},
  {"name":"Alex","role":"preparer","engagements":[],"componentWorkspaces":["55983811-ac20-453c-b954-020d24e03884"]},
  {"name":"Taylor","role":"reviewer","engagements":[],"componentWorkspaces":["55983811-ac20-453c-b954-020d24e03884"]}
]
```

- List only ordinary engagement IDs under engagements. Use componentWorkspaces for explicit staff membership. Component preparers and reviewers require standalone accounts with no ordinary engagements or quality assignment. Managers need access to each corresponding parent engagement. A manager assigned only to the group cannot open a component. Clients cannot be assigned. All assigned readers see the complete history of their own files, including attachments and team instructions.
- Use lowercase UUIDs and a unique uppercase component code per parent. A workspace belongs to one group. Nested assignments are unsupported. The server permits up to 1,000 links and 100 workspace assignments per identity. Validate using `node server.mjs --check-config` before restarting. This checks configuration syntax and relationships only. Exercise actual access with the appropriate accounts after each change or restore.
- Keep the original binding unchanged, including name and period. A fingerprint of the assignment in the first server event prevents silently reusing a changed or removed binding. Restore the original configuration if it changed accidentally. To withdraw access, remove the staff assignment or credential, restart the server and test denial. Revoke any compromised named device as well. Never reassign an existing workspace UUID.
- Protect `/api/component` behind the same TLS and access controls as sync. Setup writes an engagement root and a workpaper in one transaction. A restricted workspace rejects direct root uploads, portal requests and managed rollover. A fresh, separately assigned workspace is required each period. Assigning an ordinary engagement as a workspace never converts it.
- The manager handoff returns signed-cent trial rows, source hash, code, workspace, balance revision and review ID. The manager also has separate permission to open the entire component. Once saved to the group, the imported figures and references are visible to all group readers. Recheck the selected code and approved source independently. A copied source label is not proof of origin. Credentials and firm access do not travel with portable archives.

## Component return checks

Upgrade the server and clients together. The server compares saved references on parent sync and immediately before recording a report date. For each code it derives the workspace from the configured parent and code pair. With PostgreSQL it locks that workspace and temporarily scopes the transaction to its reviewer view before restoring the parent's scope. A group user without component access can learn that a saved return needs reassessment. The check gives them no replacement figures, review IDs or access to component workpapers. Restrict parent access accordingly.

A missing assignment, changed binding, conflicting or unreviewed balance, reconciliation exception or mismatch in source hash, period, revision, review or ordered trial rows can reopen an imported return. A submitted component with a configured code needs a linked return. Identify manually translated components separately and check them independently. Confirm codes and complete the access tests again after any configuration or recovery change.

The server reserves the author Component return check and the reassessment extension. The cache holds only identifiers and fingerprints in process memory. Offline users must reconnect to detect subsequent changes. Concurrent group versions require resolution before comparison. The check stops at the filing barrier. Keep monitoring subsequent information and the actual component evidence outside the application.

## Returned training instances

The comparison accepts two local UTF-8 files of up to 5 MB each. It regenerates the training schema from reviewed statements and requires an exact match. It parses the instance as XML in memory, rejects declarations, directives and DTDs and compares the non-fact structure with the generated reference. It never resolves links or imports from the files. Reordered facts are supported, but keep the schema, namespace declarations and context structure as exported.

Downloads are unencrypted and contain synthetic financial information and identifiers. Preserve the two inputs independently. Hashes identify the checked bytes and cannot authenticate a publisher. The result has no authority to alter a report, certify compliance or submit a filing.

## Digital review records

Upgrade clients and the firm server together. A connected device checks the digitalReviews capability before sending saved comparisons. Older clients cannot pull a digital workpaper through the updated sync endpoint. Preserve unsent work and update the affected device before retrying.

The new workpaper stores the instance filename, file and schema fingerprints, report and financial revision IDs, comparison rows, responses and checker. All readers of that engagement can see them. Keep synthetic source files independently. A fingerprint alone cannot authenticate the sender or establish the original observed amount. The server and Node reader recompute reviewed amounts, differences and the expected taxonomy fingerprint. They cannot inspect a returned instance that was never attached.

A reviewer must be distinct from both the checker and the author of the submitted revision. Use separate named accounts. A standalone profile name is self-declared. Preserve the original return, investigate each change and independently check the reviewer's authority.

## Prior-year files

Use only local synthetic snapshots that you are authorised to inspect. The comparative check validates the prior portable archive in memory. It does not add the prior engagement, send it to the server or refresh the result when an external file changes. A matching name or rollover link cannot prove ownership, completeness, approval authority or whether the file represents the issued statements.

The downloaded JSON is unencrypted. It contains figures, account identifiers, names, revision references and a fingerprint of the selected archive. Protect it with the two original snapshots. Repeat the comparison after either report changes.

## Comparative adjustments

The JSON schedule and Excel workbook are unencrypted local exports. Anyone with access to the files can read and edit them. Use synthetic references only. The application does not modify or synchronise either engagement when you apply an adjustment. Keep the two snapshots, schedule and supporting evidence together. Save before leaving Reporting.

On resume, OpenAudit checks both reporting revision IDs, the exact prior snapshot fingerprint and the comparison content. It recomputes journal balances and residuals. These checks detect a mismatched source but cannot authenticate the author or prevent deliberate edits to explanations and valid postings. A JSON schedule carries no review approval. Check authority, evidence, restatement policy and disclosure separately. Protect command-line JSON output as carefully as the workbook.

The schedule accepts up to 10 MB, 500 changes and 50,000 combined postings and presentation links. The prior snapshot uses the existing portable archive limits.

## Comparative review records

Update the firm server and every replica before saving comparative workpapers. The comparativeReviews capability protects upload and download. The firm server checks the signed-in author, source references, independent review identity and matching replay record. Preserve unsynchronised work before updating.

The current engagement contains the two report IDs, count of changes, checker, snapshot and comparison fingerprints, and a digest of the schedule after validation and standard formatting. The prior engagement and adjustment file stay separate. Workpaper text, reviewer comments and the record itself are visible to people who can read this engagement. Avoid copying sensitive material between engagements.

The reviewer needs authorised access to both separate files. The application replays them locally and checks the current report. The server and portable readers can compare the recorded references. They cannot prove the files were examined, authenticate an external author or independently recalculate unavailable inputs. A modified client could supply a matching receipt. Keep the source files under access control and reperform checks from the originals.

## Draft export receipts

Drafts and receipts are unencrypted. Protect all copies. OpenAudit reads the Office documents it creates in memory before download. This check uses only the built-in draft layout. It cannot validate arbitrary Office files or the appearance of rendered documents.

Keep the original Draft checks.json independently of any returned documents. For version 1, **Check draft copies** reads the bounded receipt as JSON and hashes the four other files locally. Version 2 adds disclosures.json. After all five digests match, the app also parses Preparation.json and reconstructs the reviewed record from the current engagement. Neither check opens the Office files. The receipt is unsigned. Substituting a receipt together with its files can produce a match. Verify the receipt's origin and the intended edition separately. Two drafts can share one reporting revision and use different wording. File equality does not establish authorship, approval, safety to open, or compliance.

## Returned Word drafts

Use **Check returned accounts** only with synthetic OpenAudit DOCX copies from known sources. Keep a trusted Preparation.json separately. Changing both inputs can conceal a change. The comparison reads paragraph and table text locally. It cannot authenticate an author, detect all misleading formatting, validate rendering or certify that a file is safe to open.

The Word reader limits input to 12 MB, 64 archive entries, 24 MB total declared expansion and 2 MB per ancillary part. It bounds decompression of inspected parts and checks their CRC. It accepts a limited set of package paths, internal relationships and a fixed document layout. External relationships, embedded files, tracked changes, field codes, structural changes and more than 500 differences stop the check. Compressed files require a WebView supporting raw DEFLATE. Never bypass a rejection by discarding content. Escalate to manual review.

Neither input is attached automatically. Saved workpapers include the filename, hashes, expected and observed text and explanations. Protect these records on authorised replicas, in backups and in unencrypted exports. Verify both inputs separately before review. Back up and upgrade all replicas and the server together. Word history requires the wordReturns sync capability.

## Disclosure reassessment

Use synthetic data only. Before rollout, back up and upgrade the server and every replica together. The server requires the disclosureReturns capability to exchange reassessments. Sync authenticates the author and rejects an approval from a named preparer or submitter. Local display names are self-declared. Check real responsibilities and independence separately in any evaluation.

Protect the preparation file, approvals, comments and return references on each device, in backups and in unencrypted exports. Keep the original documents and receipts separately. The check covers saved returns for the selected reporting revision and template on this replica. Synchronise and resolve competing edits before relying on the displayed status. A new comparison can require fresh assessment even if the document bytes match an earlier draft.

## Cycle files

Use synthetic data only. Keep sources, jobs, result JSON and follow-up files under local access controls. These files are unencrypted. The result contains mapped source values. The workpaper includes filenames, job settings, counts and fingerprints. Protect local copies, replicas, backups and exports. Selecting a supporting file reads up to 10 MB on this device and places its digest in a text field. Keep the original separately.

Treat a resumed response as untrusted input until checked against a separately held fingerprint. Anyone with write access to both the workpaper and follow-up can replace the evidence. Hash equality cannot authenticate the author, establish approval or validate explanations. Check original evidence independently. The CLI reuses the browser calculation code, so a matching run cannot rule out a shared calculation error.

Only schedule known jobs in a private directory with trusted paths and restricted permissions. Use the least privileged account that can read the two input files and create results. Restrict access to scheduler logs. Check failures and free space. A scheduled replay creates no engagement entries. A failed run leaves the last successful result on screen in the app. Check its source names and saved rules before exporting it.

## Staffing and specialist schedules

Use fictional staff, budgets, rates and listings. Before upgrading, back up the evaluation profile and test its restoration in isolation. Update firm servers and devices together. Check that sync advertises `specialistReviews` before exchanging new assessments. An upgrade prompt during sync is a reason to retain the local work and update the older peer. Do not strip extension fields to force an import.

Keep the staffing register and its workbook in a restricted location. They reveal availability, independence status, fee assumptions and quality issues. Treat the portable archive, Word document and evidence pack as sensitive exports. The archive includes parsed observations, the source digest and responses. Store the original listing separately under the same access controls for replay. Use encrypted backups and limit retention of clear copies.

A reviewer using the app must reload the original listing. The app compares its SHA-256 digest and parsed rows before recording a receipt. The server checks the receipt against the revision and the reviewer's identity. It does not receive the original bytes through this check and cannot establish that the reviewer actually examined them. Standalone names are self-declared. Use distinct authenticated accounts for team exercises. Independently inspect the file, criteria and follow-up, including escalations, before relying on any review. Retest changed inputs and obtain fresh approval.

## Research and training

Keyword search, Excel export and synthetic training work offline without a model service. Inspect the runtime, weights, licences, storage, allowed origins and egress policy before trying local assistance. Block outbound network access, disable remote models and limit the service to the local machine. OpenAudit checks the loaded model list at 127.0.0.1 port 11434 before sending a prompt. This check cannot authenticate the service, establish that a local process stays offline or control its logs. Treat PDFs, questions and model responses as untrusted. Never use client information. Protect research workbooks and erase trial outputs after review.

The embedded training frame has an opaque origin with scripts only. Keep that sandbox intact. Open the standalone exercise only from a verified download in a private training profile. Opt-in review progress uses browser storage for that file. The browser may share, deny or evict local file storage. Use Exit and erase before sharing the device and clear the profile separately if deletion cannot be confirmed. The training content is visible in the HTML. It is unsuitable for certification.

Prepare pending [decision records](../docs/PRACTICE.md#production-decision-evidence) in a restricted local directory outside the repository. Preserve original reports and verify reviewer independence, signatures and dates separately. Do not publish assessment packets with releases.

## Local performance caches

The 0.105 client stores new document and ledger bytes separately. Vault records use individual event identifiers and authenticated encryption for each attachment. A read checks its content fingerprint before use. IDs, sizes and access metadata can still be visible locally. Enable the vault before importing synthetic material. The optional macOS Vision setting is local to the device and disabled by default.

Research reuses up to 24 documents in the open view. With an unlocked vault it can also keep encrypted page text for up to 64 documents on the device. Each entry is bound to its identifier and checked against the source digest. Documents over 256 Ki characters are searched without persisting their text. A damaged index is ignored and rebuilt. The index is disposable and excluded from sync and portable files. Follow the [upgrade procedure](../docs/PERFORMANCE.md#upgrade-a-pilot) before switching versions. To retire a test profile, verify recovery first and clear the entire local application profile, including IndexedDB and browser caches.
