# NEX Wellness — Live release and decisions

## Release scope
- The existing GitHub Pages URL defaults to the production Google-authenticated workspace, with a separate explicit `?demo=1` demonstration. The demo database is never copied into Firestore.
- Firebase project `nex-wellness-48243`: Spark (no paid plan). Firestore Standard edition, `(default)`, `me-central1` (Doha); initial deny-all mode, Google provider and `baselghanem.github.io` authorized. Doha was selected as a nearby Middle East region; company data-residency requirements must be confirmed before uploading sensitive records. No paid backups, subscriptions, or payment integrations were activated.
- Owner bootstrap uses the verified Google account chosen by Basel. The owner can whitelist exact Google emails and set roles; no employees are silently enrolled. Four existing representative territories are permanent identity slots; disabled profiles cannot be recycled to disclose someone else's historical records. More slots need an explicit safe expansion.
- No confidential NEX operational dataset was found in the connected email/Library/Drive searches. The actual user/price/client/stock/history/target data is not fabricated. Live opens empty until the owner imports/enters approved records. The existing branded public catalog images are display assets, not approved commercial trade pricing or stock.

## Decisions and validation
- A trade order goes draft → supervisor → GM → approved (reserve) → delivered (issue FEFO) → invoice posted (sales and receivable). We deliberately separated these states rather than treating approval as a delivered sale. GM business administration is privileged; Firestore rules gate role and identity, and client transactions protect application workflows against normal concurrent writes. There is no independently trusted autonomous payment/fiscal execution service.
- Historical sales import is source-ID-based and never overwrites immutable sales; live transaction references must not be imported a second time. Actual tax, official e-invoice and bank payment initiation are out of scope without approved company inputs and services; the system records operational references, not a tax-compliance guarantee.
- Stock opening, receipt, count, returns and ledger costs require real batch, expiry, unit cost and quantities; no synthetic values. Gifts are costed using approved internal input. Actual company policies for leave allowances, payroll, tax, eligibility, and commission rates must be set by the owner, not guessed.
- Spark has no managed backup schedule. Owner export with a checksum, read comparison and non-writing recovery dry run is included. A controlled, create-only recovery CLI is included (see NEX-LIVE-RECOVERY.md). It requires an authorized administrator and exact project/hash confirmation, refuses conflicting/extraneous records, and has an atomic size limit. No automatic overwrite or delete.
- A go-live acceptance is not a guarantee of defect-free operation. Run the model suite; local browser fixtures cover empty live role UI and the demonstration paths. Server rules tests must pass before publication; verify signed-in actual owner after publication and cross-device real workflow with approved test identities in a separate test environment before onboarding real staff. Do not use company production records as test fixtures.

## Operational readiness steps for NEX owner
1. Sign in as the owner and review the empty dashboard, then add verified representatives and Commercial Supervisor/GM emails in User access.
2. Enter approved SKUs, trade prices, opening lots, expiry and costs; assign actual customers, physicians, warehouses and health centers to their real representative.
3. Import/validate source history and targets; reconcile invoice totals and stock with company-approved records. Set actual leave balances, payroll and commission policies.
4. Pilot order and inventory flows using a planned test environment, then review security, role and reporting acceptance with Batool/accounting. Use operational fiscal references until any official integrations are approved separately.

## Verified release evidence
- The initial release passed 35 model tests; the integrated follow-up passed all 44 model and recovery tests with the local Firestore emulator running. Official Firestore emulator: six security-rule test groups passed and two end-to-end order transaction groups passed, including concurrent reservation, invoice deduplication, five-SKU social channel order, receipt/dispatch, returns, exact cheque reference settlement and sample issue.
- Published rules were reloaded and compared with the tested SHA-256 `ee2604db91598dac6e2a48fdbe16c62130a11fc34d1a04bf89c110048b3b2726`.
- Headless local browser passed the existing three phase/role/release-note suites and empty Live fixtures for GM, supervisor and representative, with no production records. CSV UTF-8 and JSON master/history import with dry-run; no native Excel workbook import. Sample stock is issued through a GM transaction and cost ledger, not recorded as a sale.


## Final hardening and acceptance
- Tab-scoped Google session: page refresh resumes a verified identity and rechecks the access list; revoked users lose access, and business data stays memory-only. It deliberately requires a new sign-in after the browser session closes.
- Owner-only backup v2 captures exact document IDs and data with a checksum. A separate local-emulator recovery test restores 13 interdependent synthetic records, repeats idempotently, and rejects changed destination records. No recovery was attempted against live data.
- Trade order/dispatch/invoice internal print summaries and GM stock, batch, inventory and finance CSV exports are included. Print documents are explicitly non-fiscal; no actual tax invoice is issued.
- Production website served the initial release files with matching hashes; the published Firestore rules refused unsigned direct reads (HTTP 403). Actual owner Google sign-in requested device verification, which remains an acceptance step. No actual company transactions have been entered.
- Modern browser fixtures pass for all empty live roles and the demo paths; two older UI tests still have pre-existing expectations tied to previous demo retail prices and a retired pharmacy approval workflow. They are not evidence of a current production failure, nor claimed as passing.
- For no-cost operation, orders are limited to five distinct SKUs per transaction; the four original representative slots are permanent and cannot be reused to expose a former representative's history. No actual company emails, data or policy rates were guessed.

## Second-night production hardening — 26 December 2026 (Amman)

- Added direct native Excel (.xlsx) import and downloadable blank spreadsheet templates for
  products, clients, historical sales and targets, alongside CSV and JSON. The bounded
  reader handles shared strings, Arabic, decimals, Excel 1900/1904 date serials and time
  fields; rejects formulas, external links/macros, corrupted files, non-text IDs/phones
  and ambiguous worksheets. The existing dry-run validator remains the gate; no real
  records have been created by testing.
- Imports now commit up to 40 missing records per transaction with all fresh reads before
  writes. Existing master and target corrections are preserved; conflicting sales IDs
  halt the group. File/type changes invalidate the proposed import before saving.
- Live master/history/target listeners project their received server snapshots directly
  instead of re-reading all collections on each change. Explicit refresh reconciles
  callbacks arriving during the fetch; GM/supervisor user-list changes also refresh.
  This reduces repeat reads; it does not remove the initial Spark quota costs.
- Historical representatives retain their names after disabling their account. The HR
  employee directory includes each distinct verified account, including same-role
  managers and historical labels, while new payroll and allowance selectors exclude
  disabled employees.
- GM leave approvals and allowance changes use a per-employee Firestore transaction
  lock and fresh scoped leave rows. Concurrent managers cannot approve more than an
  entered allowance or approve overlapping leave in the normal application workflow.
  The existing privileged GM rule remains in place; no new cloud collections or rule
  changes were required. Last night's rules and role boundaries are unchanged.
- Added a practical [NEX-ONBOARDING.md](NEX-ONBOARDING.md) checklist for the owner and
  company staff, with approved input order and isolated pilot acceptance scenarios.

### Second-night verification
- 43 model and integration tests passed, plus 13 tests against the official local
  Firestore emulator (including recovery, concurrent GM leave approval and a 41-row
  grouped import that reruns without duplication).
- Two local Chromium Excel tests passed (native parser/round trip and actual import
  panel on a 390 px mobile viewport, including dry-run and no-write-before-confirm).
- All 49 empty Live role-page instances passed (GM 18, supervisor 16, representative
  15); owner session-resume fixture passed. All fixtures and emulator records were
  synthetic and isolated. No production data was written.
- Owner's real Google verification, company-approved operational data/policies, actual
  company device and print acceptance, and direct confirmation of the Firebase API
  key restrictions remain pending. Official fiscal invoicing and automated bank/payment
  initiation are not enabled; no paid subscription or invented company figures.

### Firestore rule hardening follow-up (01:38 Amman)
- Published and reloaded the exact tested Firestore rules for NEX Wellness
  (project nex-wellness-48243, default database, Spark).
  SHA-256: acbeece581b1dbdea9ad7bf77ec660a236df61fa5cfdb67072ebbf02441a3ac2.
- Server rules now reject impossible/negative/fractional order quantities, bonus
  quantities out of range, inactive products, repeated identical order lines,
  cash with cheque dates, malformed online order input and mismatched supervisor
  events. The application/GM transaction additionally rejects duplicate product IDs
  with different quantities, validates calendar dates, and rechecks reservations.
- Server checks leave creation has the authenticated employee's UID, valid category,
  bounded day count, ordered date strings and only permitted fields. Actual calendar
  days and allowance/overlap are still verified by the GM application transaction.
- First draft exceeded Firestore's expression limit for five lines; it was not
  published. Caching the list count and using a bounded set check preserved the
  five-line limit, and all 14 official local-emulator tests subsequently passed.
  No production records were created, modified or deleted.

### Second-night follow-up — orders after onboarding (02:25 Amman)
- Reproduced a go-live defect in the empty-to-live transition: the trade order
  detail kept a one-time product/representative map built at sign-in, so a
  newly added SKU could not be displayed correctly until reload. Order details
  now resolve current master records safely; new SKUs without catalog artwork
  display a neutral SKU label. Master snapshots update the order inbox.
- Drafts use the displayed current trade price. A concurrent price change
  requires explicit re-review; the typed quantities and payment details remain.
  Online order entry applies the same protection, including preserving buyer
  and reference while the updated quote is reviewed. The live transition rejects
  stale confirmed prices, inactive customers/products, and more than five lines.
  Existing approved/invoiced records retain their original price and totals.
- Product price correction and entity reassignment now read the current record
  inside a transaction, preserve unrelated concurrent corrections, and reject
  conflicting changes instead of overwriting them. No deletions or schema/rules
  changes; all company production records are untouched.
- Added isolated mobile browser regression for the empty-to-new-master order,
  price confirmation, inactive product exclusion and online draft preservation,
  and model tests for concurrent master correction and live draft constraints.
- Regression evidence: 45 model tests passed; all 49 empty Live role-page
  instances passed; the new mobile order regression passed. Firestore rules
  remained the previously published and emulator-tested SHA, unchanged.
