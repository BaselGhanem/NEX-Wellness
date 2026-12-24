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
- Spark has no managed backup schedule. Owner export with a checksum, read comparison and non-writing recovery dry run is included. Actual recovery of immutable ledger records requires a separately controlled, tested administrator process; no automatic overwrite or delete.
- A go-live acceptance is not a guarantee of defect-free operation. Run the model suite; local browser fixtures cover empty live role UI and the demonstration paths. Server rules tests must pass before publication; verify signed-in actual owner after publication and cross-device real workflow with approved test identities in a separate test environment before onboarding real staff. Do not use company production records as test fixtures.

## Operational readiness steps for NEX owner
1. Sign in as the owner and review the empty dashboard, then add verified representatives and Commercial Supervisor/GM emails in User access.
2. Enter approved SKUs, trade prices, opening lots, expiry and costs; assign actual customers, physicians, warehouses and health centers to their real representative.
3. Import/validate source history and targets; reconcile invoice totals and stock with company-approved records. Set actual leave balances, payroll and commission policies.
4. Pilot order and inventory flows using a planned test environment, then review security, role and reporting acceptance with Batool/accounting. Use operational fiscal references until any official integrations are approved separately.

## Verified release evidence
- 35 model tests passed after integration. Official Firestore emulator: six security-rule test groups passed and two end-to-end order transaction groups passed, including concurrent reservation, invoice deduplication, five-SKU social channel order, receipt/dispatch, returns, exact cheque reference settlement and sample issue.
- Published rules were reloaded and compared with the tested SHA-256 `ee2604db91598dac6e2a48fdbe16c62130a11fc34d1a04bf89c110048b3b2726`.
- Headless local browser passed the existing three phase/role/release-note suites and empty Live fixtures for GM, supervisor and representative, with no production records. CSV UTF-8 and JSON master/history import with dry-run; no native Excel workbook import. Sample stock is issued through a GM transaction and cost ledger, not recorded as a sale.
