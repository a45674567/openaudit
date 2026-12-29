# OpenAudit 0.42 · Synthetic evaluation

Back up the profile, keep the source exports and update every replica and server together. Use a fresh profile for each restore. This build is for fictional engagements only. See [the inventory case](PRACTICE.md) for setup and [the pilot roadmap](ROADMAP.md) for outstanding acceptance work.

## Reperform the example

1. Restore Inventory.audit. Follow the July sale PDF through the $10 inventory valuation adjustment to $90 in **Reporting → Balance trail**. Use **Validate balance workbook** on Linked balances.xlsx. Expect four matching rows. Changing an amount, hiding a row or revising the underlying financial sources should prevent a match. Validate a fresh export before using [the optional Excel lookup](excel/README.md).
2. Use **Financial statement preparation** to enter illustrative policies. Enable the digital export. Open the draft ZIP and import training.xbrl in **Analytics → Statement tie-out**. Compare both periods against facts.json. The generated taxonomy is a local training vocabulary. External schema validation requires the standard XBRL instance schema and dependencies supplied locally. No regulator taxonomy, filing validation or lodgement is included.
3. Start **Disclosure review**. Record reasons for all 15 prompts for the chosen template. Once a record is saved, unresolved items, conflicting revisions, missing independent review or a changed reporting revision block that template's account export. Submit the completed workpaper for a separate review. Check disclosures.json in the next export. An initial draft without a checklist remains possible. The prompts cannot establish eligibility or completeness for a company, charity or association.
4. For a digital PDF, use the [statement conventions](PRACTICE.md#synthetic-input-conventions). Reference a subtotal with a leading @ in a Total expression, such as @Current assets+Equipment. Check captions missing from the statement as well as differences on each page. For a scan, manually transcribe a row with its page number, for example `2 | Note | 5 | 90 | 80`. Compare each transcription to the original. Recheck changes on a revised draft.
5. In **Group audit → Prepare group trial balance**, calculate [components.csv](examples/components.csv) with reserve account 3999. The opening reserve is 5.00 AUD and the closing reserve is −6.00 AUD. Inspect group.json, conversion.csv and trial.csv. Retain the original input alongside the ZIP and save the review draft separately. Both component balances must balance before conversion. Rates are AUD per unit to eight places. The calculation rounds each translated line to cents, half away from zero. Elimination journals must balance in AUD in both periods. Independently justify rates, reserve treatment, scope and eliminations before drawing conclusions.
6. In **Planning → Specialist programmes**, load [specialist.csv](examples/specialist.csv). The SMSF example flags one shortfall in two observations. Supply criteria, units, owner, due date and response. Compare the full observations to the preview. Submit the workpaper and obtain a separate review before exporting reviewed results. The supplied minimum fraction is illustrative. Verify the applicable rules, period, age, pro-rating and rounding separately. Other programmes compare expectations, agreed prices, control pass counts or emission factors. Choose the correct units and source for each rate.
7. In firm staffing, enter actual tenure and the firm policy limit for the exercise. Review warnings, capacity, budget and benchmarks in the allocation workbook. A scheduling check cannot determine independence or compliance with professional rotation requirements.

## Replay an analytics job

Use **Analytics → Cycle testing** with [purchases.csv](examples/purchases.csv). Check column mapping, date order and case treatment. Inspect both groups and the one flag. Filters affect the display. Keep the full results and export the job. On a source installation with Node 24 and dependencies installed, run this from the project root.

```sh
node analytics/cycle.mjs --input examples/purchases.csv --job examples/purchases.json --output result.json
```

The command uses local files and refuses to overwrite an existing output. Compare the analysis value with the browser export. Use --due to skip jobs without a due date or with a future UTC date. A local scheduler can supply a new output path per invocation. The job's date stays fixed until the operator changes it. No scheduler is installed.

## Optional local assistance

In Research, use only synthetic excerpts with a trusted, already loaded offline runtime. **Suggest document type** asks for a category and a short quote copied from one selected excerpt. Inspect the original page even when a citation matches. A quote can be genuine and the label wrong. See [runtime controls](deployment/HARDENING.md) before enabling this exercise. No hardware benchmark or training is included.

## Verification and limits

Run `npm test`, then `npm run build`. With the built server on loopback port 4173 and Playwright plus Chrome or Chromium installed, run `python test/advanced.py` and `python test/practice.py`. Set OA42_OUTPUT to a new directory to retain the fictional outputs of advanced.py. The tests cover offline browser behaviour, synthetic balances, disclosure blocking, XML round trip, independent archive reads, job replay, translation and specialist results. They cannot demonstrate native Excel compatibility, assistive technology behaviour on physical devices, professional adequacy or production readiness.

## 0.43 · Team rollover

Use this exercise with an isolated synthetic server and matching client builds. Back up before upgrading. The manager needs access to the source and a fresh destination engagement UUID in the server account configuration. Assign only the intended team to that destination. The application does not change memberships.

1. On the source engagement, label a standing instruction **Permanent** or **Permanent / Revenue** in the binder folder field. Complete and submit the workpaper. Have another authorised person review it. For adjusted comparative balances, complete the reconciliation, lead schedule and any applicable misstatement review.
2. Confirm that every device has synchronised. Resolve conflicting versions. Reconnect as the manager, open the engagement selector in the sidebar and expand **Roll forward team engagement**. Enter the assigned destination UUID, the new reporting period and a short reason. The destination team will see the reason.
3. Choose at least one reviewed instruction or a balanced, reconciled schedule. Select **Preview rollover**. Inspect the exact procedure text, references, destination ID and adjusted AUD amounts. Free text can contain prior-period information. Correct any such wording at source and have it reviewed again. Changing a selection clears the preview.
4. Select **Create team period** while online. Confirm the new period in the sidebar. In **Workpapers → Binder → Prior period**, check the prior engagement ID, source revisions, reason and comparative balances. Check the opening reconciliation separately. Reassess the procedure, risk, owner and evidence for the new period.
5. Use a second authorised profile to download the destination through **Sync**. Disconnect and reopen the file. Search by title, methodology reference, owner or folder. Filter by status or file type. A preparer can read the Permanent procedure and create separate current workpapers. Only a manager can modify the standing instruction.

Each selected procedure becomes an unsubmitted draft. The new engagement contains the title, procedure text, methodology reference, folder, source references and selected comparative figures. Designed procedures carry the unrendered template body. Prior results, evidence files, risk links, adjustments, personnel assignments and approvals remain in the source. A later change to the source does not silently revise the new period.

If the network fails after creation, reconnect through **Sync** using the same destination ID before attempting another rollover. An occupied destination cannot be replaced. If the source changed, sync and repeat the review. A manager must confirm that disconnected devices have no pending changes. The server can check only its own history and the requesting client's revision list.

Standalone files retain their separate local workflow. Use **Choose reviewed templates and balances** to select reviewed items in that workflow. The legacy standalone draft-copy option is separate from firm rollover.

### Reproduce the controls

Run the Node suite with `npm test`. Run `python test/rollover.py` with the built app on loopback port 4173 and the same Python environment as advanced.py. The test creates a temporary firm server, seeds reviewed synthetic work, clears an edited preview and opens the new file in a separate offline preparer profile. Set OA43_OUTPUT to a new directory to keep the sample and screenshots. PostgreSQL integration uses the disposable instance in `bash test/postgres.sh --exercise`.

## 0.44 · Devices and collaboration

Use two separate browser profiles and a disposable server with synthetic records. Back up unsynchronised work and upgrade the server and all replicas together. The [device administration guide](deployment/HARDENING.md#live-device-withdrawal) explains credential provisioning and the limits of a withdrawal.

### Coordinate a workpaper

1. Connect as a preparer and save a draft workpaper. Wait for sync. Open it and choose **Reserve for editing**. A second connected preparer or manager can see the reservation. One account using two separately named device credentials can also see competing reservations.
2. Use **Check reservation** for a fresh status. The editor checks every 15 seconds while open. Renew or release the reservation when appropriate. A manager can release another user's reservation. The server clock determines the 15-minute window. The reservation is advisory, held in memory on one server process and cleared on restart.
3. Disconnect one profile and save a different result on each device. On reconnect, concurrent results require reconciliation. Compare the versions, choose a starting point, record the combined result and explain how you reconciled the differences. Save the draft and check the reconciliation entry on the second profile. It identifies the starting revision, both parents, the author and the explanation. Prior revisions remain in history. Independent review applies to the resulting revision.
4. Export a portable 2.0 preview and verify it with the Node and Python readers. The reconciliation travels with the workpaper. Device credentials, the server's revocation register and temporary reservations stay outside the engagement.

### Withdraw a device

In a separate, connected administrator profile, open **Settings → Device and sync status → Refresh registered devices**. Select the synthetic laptop, choose **Exercise** and confirm. The next denied sync locks the affected copy and keeps the pending changes. In the isolated exercise, use **Reconnect** on that same local profile with a different permitted device token for the original author. Synchronise before drawing conclusions about outstanding work. Do not share another person's token.

For a local lock, use **Lock this engagement on this profile**. Reconnect explicitly to resume. Disconnecting a tab instead leaves its existing offline grant available until expiry. Neither operation erases local storage. For an actual lost device, follow the firm's incident response procedure. A server cannot retrieve edits that never left a missing computer.

Run `npm test` and build the app. With the built server on loopback port 4173, run `python test/devices.py`, `python test/transfers.py` and `python test/replicas.py`. Set OA44_OUTPUT to a new directory to keep the fictional example, screenshots and Reconciled.audit.
