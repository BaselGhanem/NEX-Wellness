# NEX live acceptance and recovery runbook

## Operational owner and launch setup

- Firebase project **nex-wellness-48243**, free Spark, production Firestore in Doha, Google sign-in, authorized host `baselghanem.github.io`. Never enable broad access during testing, upgrade billing, or publish private backup files.
- Confirm Google owner account and exact verified email for each employee; no default shared PIN. In NEX management configure approved identities and scopes, not invented employees. Cross-check representative slot assignment; archive/deactivate a user rather than deleting historical attribution. Employees must not obtain other reps' records or anyone else's payroll by URL manipulation.
- Preserve demo separately using `?demo=1`; demo orders / customers / rates and real Firestore must never mix. Company owner approves brand assets and actual master data. Company-approved products, prices, opening stock/cost, lots and expiries, account ownership, actual history and targets are prerequisites to real operations. No historical import from demo. In the import screen dry-run the exact stable IDs, reconcile counts and totals with the approved source, then import and rerun identical-file check. Review any conflict; never overwrite a historical sale.
- Finance: statutory invoicing/e-invoicing, tax, payroll rates, leave entitlement, commissions, sample/gift inventory policy and external payment rules require actual approved company policy. Current financial records are internal operational records, not statutory filing/payment or automatic disbursement. Use approved inputs, not assumed rates. Only activate a step if it is implemented and validated.
- Start with a pilot in an isolated test environment using fictional accounts and data. Do not create synthetic transactions or fake employees in production. Record test date, version/hash, role, browser/device, expected/observed results, acceptance by manager. Test GM, supervisor and rep access with actual approved accounts when available; unauthorized Google and anonymous clients must fail. Record every failed/missing test and hold release of unsafe functions.
- End-to-end: register account → order draft → supervisor review → GM approval/reservation → FEFO delivery → invoice reference posted → sales/dashboard and AR → return with original batch → stock and finance reconciliation. Test invalid quantities, insufficient/expired stock, duplicate refs, competing approvals and simultaneous changes, exception states and cheques. Test field visits, gifts and pending sample issues; forecast actual/target comparisons, role-scoped HR leave balances and payroll; employee cannot see another employee's data. Compare both languages and mobile/desktop. Restart after disconnect and verify cloud state rather than fake cached data.
- Test backups and recovery dry run as below. Any paid integration, external communication, production migration of actual records, or destructive restore needs separate approval. Owner operational acceptance and company policy verification are independent of code deployment; do not label these done solely from automated tests.

## Private logical backup (Spark)

Owner-only screen `mountBackup` exports a JSON manifest with project, format, UTC timestamps, explicit included collections and row counts, excluded categories and SHA-256 of canonical manifest+data; it reads production data only with verified owner role and checks two independent full reads. This **is not** a managed point-in-time backup or a cryptographic signature. A malicious file author with a recalculated digest can alter content. Save to private, access-controlled encrypted storage; do not email it or commit/upload to the site's public repository. Download confirmation in the UI means the browser was asked to save a file, not that retention succeeded.

Halt all business writes and tell employees not to use the app during a backup. Verify downloaded file exists, note date and document counts in an offline confidential register, open owner recovery screen and compare the backup with live records. The check makes no writes and reports same/missing/changed/new counts. Because Firestore queries are sequential and can observe intervening changes, use a quiet maintenance window and retry if any mismatch; even matching snapshots are not proof of a single point-in-time export. Backup uses two reads per document plus Firestore overhead; avoid large history exports on Spark when read quota matters. Current browser backup has a 16 MB safety limit. Empty collections are explicit, not silently skipped.

Version 2 retains each raw document as {id,data}, including the distinction between document key and stored ID field. The backup includes document IDs, representative slot claims and UID mapping; no Firebase Auth credentials, passwords, access tokens, rules or runtime secrets are included. Role-scoped personal notifications are not backed up. Auth account identities themselves are managed by Firebase Authentication, not restored from JSON. Preserve the verified account identity mapping, not a guessed/rewritten UID. Security rules, source commit and deployment config are versioned separately.

## Recovery is controlled, never automatic

1. **Stop business writes** and preserve a current private backup where possible. Record old project, timestamps and source commit. Do not delete Firestore data, change project, disable rules, or overwrite a production record.
2. Use read-only verifier against the known backup and current data. Compare per-collection counts and independently reconcile posted orders, invoice uniqueness, stock/reservations by batch, inventory and finance ledgers, AR balances, receipts/returns, employee/role links and payroll. A successful checksum establishes integrity relative to the manifest only.
3. If current data matches, restore is unnecessary; resume only after owner review. If divergence exists, stop and make a written recovery plan indicating missing vs changed vs new records. Do not import the entire JSON into live; it can double-post inventory, overwrite immutable invoices, or rewrite identities. Source-of-truth records must be reconciled before replay.
4. Run the create-only administrator script below against an isolated emulator first. Verify document IDs, access, counts, relationships and finance/stock invariants; no production credentials in repo. Standard Spark browser access does not provide managed scheduled backups. The UI intentionally offers no restore write. The script was integration-tested with synthetic data in an isolated Firestore emulator, not on production.
5. Retain original production data. Owner and administrator approve the precise non-destructive repair operations and their effects. Repeat comparison and business reconciliation after recovery; no live overwrite or deletion without explicit permission.

## Administrator restore command (small logical backup only)

Use a trusted administrator terminal, with Node 22+ and the Google Cloud CLI. The production command uses an already authorized Google Cloud Application Default Credentials session (ADC); confirm the actual IAM administrator/project, do not create or download service-account keys. Credentials are only passed in memory to the official Firestore REST API. Do not put the backup file in the public repo. Restore is operationally limited to an exact, unchanged destination subset: existing exact matches are skipped and any changed or extra documents block all writes. No document is overwritten or deleted.

Dry run is the default, with structural checks, manifest/hash, critical document relationships, and per-collection counts; it is NOT an exhaustive accounting or payroll audit. For production both users and representative slots must already match the backup exactly. Missing/changed authorization metadata is a manual, verified IAM/Firebase Authentication recovery case. Real Auth UIDs cannot be transferred to arbitrary Firebase projects; do not reuse user documents across projects without verifying the real Auth accounts. After establishing a quiet maintenance window and obtaining operational approval:

```sh
# existing authorized ADC and protected local backup
node tools/restore-backup.mjs --project nex-wellness-48243 --file /private/NEX_PRIVATE.json
# Review counts, source SHA256, and independent accounting/stock checks.
# Only if approved and all writes paused, explicitly apply:
node tools/restore-backup.mjs --project nex-wellness-48243 --file /private/NEX_PRIVATE.json --apply --ack-paused nex-wellness-48243 --confirm-hash <SHA256_FROM_DRY_RUN>
```

The command uses one atomic Firestore commit containing create-only preconditions, limited to 400 missing documents and 8 MB request body. A larger recovery must stop before any writes and use an independently approved recovery plan rather than split financial ledgers into partially restored chunks. If an unknown concurrent write happens, the create-only precondition prevents overwrite; stop and review post-commit comparison before resuming operations. Retrying after a successful apply is idempotent on identical data. This does not create Auth accounts, restore notifications, or recover physical Firestore metadata (create/update times). A correctly recomputed checksum does not prove the file came from a trusted source.

For synthetic emulator rehearsals, set FIRESTORE_EMULATOR_HOST=127.0.0.1:8098 and destination project demo-nex-recovery-<name>. This mode requires loopback and refuses production project names. Never test using a backup containing real private data outside the approved isolated environment. The integration test uses only invented records, performs a real emulator commit restoring coupled records, verifies idempotency and detects conflicts; it is independent of production IAM or company acceptance.

## Definition of done

- Source and deployed versions identified and hashed; route and actual role login verified.
- No unauthorized data reads/writes, cross-rep leakage, duplicate invoicing or stock oversell in tested concurrent scenarios.
- Data/finance/HR policy validated by accountable personnel. Rollback to known-good application code available without deleting cloud records.
- Backup downloaded and validated privately; actual recovery proven in an isolated environment, if required for production. Browser export and dry-run tests do not establish a tested disaster restore.
- Remaining restrictions documented, with responsible owner, next action, and failing/unverified test. Do not promise 100% live readiness based on model tests.
