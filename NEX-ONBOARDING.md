# NEX Wellness — Operational launch checklist

Live workspace: https://baselghanem.github.io/NEX-Wellness/
Isolated demo (fictional information only): https://baselghanem.github.io/NEX-Wellness/?demo=1

## 1. Owner access and company settings

- [ ] Basel signs in with the designated verified Google owner account. Complete Google's
  device verification if offered. If records already exist, reconcile them first; do not overwrite.
- [ ] Confirm the Doha (me-central1) region meets the company's data-residency requirements.
- [ ] Verify Firebase client public API-key restrictions in the Google Cloud Console before
  onboarding sensitive records; do not rotate a working key blindly.
- [ ] In **User access**, add only approved staff Google email addresses and intended roles.
  Only the owner can authorize an additional GM; each representative slot is permanent.
  Staff sign in once to bind their verified Google UID. Disable a departing account;
  history remains attributable.
- [ ] Test access using separately authorized identities in an isolated test project.
  Representatives must not see other territories' records, stock costs or other staff payroll.

## 2. Load approved company master data

In **Import**, select the required data type; each type has downloadable blank Excel
and CSV templates. No examples are copied into the live database.

| Order | Data type | Required fields |
|---|---|---|
| 0 | Representative directory (no login) | id (NE-01 through NE-04), name |
| 1 | Product master | id, name, category, unit, price |
| 2 | Client master | id, type, name, repId, area |
| 3 | Historical sales | id, date, customerId, productId, repId, units, value |
| 4 | Monthly targets | repId, month, sales, visits |

- Optional client governorate, contact, phone, address, preferred time, frequency and period (both or neither), segment, notes, specialty, source sample and status. Unknown fields stay blank; any supplied values must pass validation. Optional sales bonus and orderRef.
- A named reserved representative is a business directory record only. No account can sign in or access that territory until a GM atomically binds the slot to the exact approved Google email and the user completes verified Google sign-in. A bound slot cannot be reassigned.
- Use fixed company SKU/customer/source-line IDs; enter IDs and phone numbers as **Text**
  in Excel so leading zeroes are preserved. Date uses YYYY-MM-DD, month YYYY-MM.
  Excel numeric date/time cells are supported in their corresponding columns.
- Money is JOD (three decimals); quantities are whole numbers; returns are negative.
  A history import must not use live order references beginning with NW-.
- One visible worksheet, values only, up to 1,000 rows and 2 MB per file.
  Copy and paste formulas as values first. Use the exact template headers.
- Run **Dry run**, investigate invalid rows and review preserved existing records.
  Save only when the proposed data agrees with the company's approved source.
  Imports are create-only, grouped in bounded transactions; a repeat cannot overwrite
  existing master or target records, and conflicting sales IDs stop the import.
- Link confirmed duplicate pharmacy names in Client aliases using their source IDs and canonical IDs, before posting history. Both records remain; only the canonical customer is counted. An alias with existing operations requires a separate historical migration.
- Validate imported row counts, net value, units, bonus and monthly totals against the
  company's actual source. Reconcile differences before approval.

## 3. Warehouse and commercial opening

- [ ] GM records approved opening batches for every SKU: lot, expiry, whole quantity
  and actual cost. Reconcile with a stock count; never enter estimated costs.
- [ ] Confirm trade prices, customer assignments and payment/cheque terms.
- [ ] Confirm approved sales targets, leave balances and payroll/commission policies.
  Use 0 explicitly where applicable, not guessed statutory rates.
- [ ] Verify a backup from the owner-only export; use its non-writing verification.
  For recovery, follow NEX-LIVE-RECOVERY.md.

## 4. Pilot acceptance — separate test environment

| Area | Scenario | Expected result |
|---|---|---|
| Orders | Rep drafts, supervisor approves, GM approves | Only GM approval reserves stock; no sale yet |
| Stock | Two approvals exceed the same available lot | One succeeds; insufficient stock refused |
| Dispatch | Deliver approved order with paid and bonus units | FEFO uses unexpired batches; reservations release once |
| Invoice | Post the same invoice reference twice | Exactly one posted sale and receivable |
| Return | Return paid and bonus units within original batch | Credit and original cost recorded; no over-return |
| Finance | Register cheque, clear/bounce exact reference, refund | No duplicate clearing; refund limited to customer credit |
| Sample | Issue approved sample; try again | Cost expense and stock decrement once, not a sale |
| HR | Two managers approve requests beyond one allowance | One approval only; concurrent conflict refused |
| HR | Finalize payslip; employee signs in | Only own finalized payslip visible; finalized record immutable |
| Reports | Compare sales after invoice and return | Net sales, quantity, margin and source totals reconcile |
| Devices | Test mobile/laptop, refresh and print internal invoice | Session and permissions correct; layout and printed data reviewed |
| Security | Unauthorized account and cross-representative read | Access denied |

## 5. Final go/no-go

Owner and responsible company staff confirm each item and reconcile production input
before operational acceptance. No formal tax invoice, bank money movement or payment
provider is initiated by the system. Any regulated integration requires the company's
official accounts, service approval and validated requirements. Current documents
are internal operational summaries, not a claim of tax compliance.

The Spark free tier is preserved. Five distinct SKUs per order and four permanent
representative slots remain the design limits. Initial large loads still consume
Firestore quota; import in planned batches and monitor usage rather than disabling
authorization or adopting a paid plan automatically.

### Historic source review
The GM can import a bounded, validated JSON evidence file under Historical migration review. Original file, sheet and row are retained with stable immutable IDs. The archive is deliberately independent of operational sales, inventory, receivables, visits and targets. Source labels are not approvals. Re-importing identical records is safe; changed evidence is rejected rather than overwritten. Rep/supervisor access is denied. Review and business adoption require separate, verified operational decisions. The owner backup v3 includes the archive; legacy v2 backups remain readable but do not cover it and cannot be applied automatically.

### User directory (2026-12-28)
The GM User access page now supports adding a representative (reserved territory or new independent territory), commercial supervisor, and GM (owner-only); editing names and eligible role assignments; deactivation, reactivation, and logical deletion with explicit confirmation. Deleted users are hidden by default and can be restored as deactivated. Each account displays its role's effective permissions. Google sign-in remains mandatory. Owner/current account is protected; another GM cannot create or edit GM accounts. A previously assigned representative's territory and UID are retained; transfer of existing territory records requires a separate approved migration. No user, sales, order, visit or payroll record is deleted by the Delete control.
### Product gifts and warehouse reconciliation
On Gift Register choose **NEX product from inventory** or **External / purchased gift**. The existing recipient dropdown is searchable and its count badges are the current user's monthly gift-record counts, not invented stock quantities. An external gift keeps its manual unit cost and never touches inventory. A product gift starts **Pending stock issue** and is excluded from distributed-unit counts until GM confirms that it actually left the warehouse. GM can confirm from Gift Register (all pending territories) or Stock > Warehouse ledger. Confirmation is a single protected transaction: validate product and request, consume only unexpired and unreserved batches FEFO (earliest expiry first), update lot balances and public stock summary, create exactly one gift inventory movement and finance expense at actual allocated batch cost, then mark Issued. It creates no sale, invoice or receivable. The product cost remains private in GM finance/inventory ledgers. If available stock is insufficient, nothing changes and the request stays pending. A product already recorded as a sample on the linked visit cannot be issued as that visit's gift. Existing external and historical archive entries are not reclassified or posted retroactively.
