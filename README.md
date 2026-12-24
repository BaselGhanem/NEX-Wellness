# NEX Wellness Sales Studio

## Live workspace

The default published site uses Firebase Google sign-in with owner-approved accounts and shared Firestore records. Production is initially empty; do not use demo data as live data. The existing fictional experience described below is isolated at `?demo=1` (localhost defaults to demo for existing tests; use `?live=1` for live mode). See [Live release and decisions](NEX-LIVE-STATUS.md) and [backup/recovery runbook](NEX-LIVE-RECOVERY.md).

## Isolated demonstration

An independent, interactive demo for Jordan. NEX Wellness' public five-item skincare catalog informs the product edit, imagery, typography and palette. This is not an official NEX Wellness reporting system or shop.

- **Single entry:** Open workspace → select a representative or a management profile → demo password `123456` → Continue. The Remember me control is display-only; no password is stored. This browser-only selector is not authentication. No credentials, real customers, employee records, commercial prices, transactions, or private company data are in this repository.
- Six demo profiles: four Sales Representatives, Commercial Supervisor and GM (who also handles financial review).
- Dashboard, opportunities, follow-up priorities, account profile, and product edit. Includes filters, scenarios, invoice/return drill-down, Excel export and PWA support.
- **Sample analytics:** 36,000 deterministic fictional invoice/return lines per year for 2025 and 2026, 480 invented pharmacies and four representative demo profiles. Matches are restricted to the selected role and period; illustrative net trade values are distinct from store list prices.
- Product names, published photos and store price references are credited to the [NEX Wellness public store](https://shop.nexoffic.com/), snapshot supplied December 15, 2026. Confirm prices, availability and asset permissions with the brand before commercial use. Package copy and manufacturer logos have not been redrawn. No ambiguous cleanser volume or efficacy claims are reproduced.
- Run locally with `python3 -m http.server`; run data tests with `node --test tests/smoke.mjs`.

## Orders

Inside the existing NEX demo, open **Orders**. Choose a team profile from the same workspace entry. The representative can make a new order or open their existing sample. Drafts progress from Sales Representative to Commercial Supervisor to GM. The GM reviews payment terms and approves/posts directly. Select Cash or Cheque (a cheque requires a date); bonus units do not add to the invoice and do count toward stock usage. Return one stage with a reason or reject at a review stage. Every decision appears in the audit trail. No approval screen contains an impersonation or "Review as" control. Use **Log Out** in the top bar to return to the cover, then open the workspace and choose the next team profile. Saved orders and notification read state stay in this browser.

Only posted sales get added to the dashboard, on the demo reporting date (2026-12-15). Posted orders cannot be revised or posted twice. **View this order in sales** opens its exact movement lines, and the movement XLSX retains the source order reference.

Representative: assigned accounts and own orders. Commercial Supervisor: submitted orders for all four representatives. GM: national dashboard and final approval, including the financial decision. These scopes are tested demo behavior, not a security boundary. Production requires verified identities, server-side authorization and a shared data store.

The sandbox uses IndexedDB in this browser and shares updates between same-profile tabs. It is not authenticated, does not synchronize across devices, and sends no orders to a server, customer, or ERP. Only fictional account names and sample trade rates are provided. Do not enter real or confidential information.

Run model tests with `node --test tests/*.mjs`. Use Playwright with Chromium for `tests/browser.cjs` and `tests/orders-browser.cjs`.

The landing cover is intentionally one viewport. Role selection is a separate modal so all six profiles remain available on small phones. The named profiles are available from the single public workspace. Profile names are display labels, not authenticated accounts.

The toolbar bell opens role-scoped order notifications. Read state persists locally and does not approve, reject or post anything. Approval alerts open the exact order. The phone layout uses touch navigation, cards and bottom sheets rather than scaled desktop tables.

The viewport-fitted cover animates the product scene and headlines, with a reduced-motion fallback. Demo pharmacy names use a Jordanian-style full name and their Arabic locality, while preserving the same IDs and transaction ownership.

The collection advances automatically on the landing with a pause control. It stays still in the background, during profile selection, and by default when reduced motion is enabled.

Changing sales filters animates the displayed KPI totals briefly. Reduced motion switches directly to the final values; analytics and Excel exports are unaffected.

## Client Directory, Stock and Field Visits
- **Client Directory:** Representatives add pharmacies, doctors, warehouses and health centers without approval. New entities are assigned to the creator immediately; management can reassign to another existing representative. Pharmacy additions are available in orders and visits, while non-pharmacy entities are available in visits. Legacy approved pharmacies are retained. Drafts still require commercial and GM approval before posting; newly submitted orders check current pharmacy assignment.
- **Workspace Settings:** Supervisors and the GM may update the single price per product. A saved order retains its recorded price. The GM can change display names and activate or deactivate existing demo profiles; this does not create authenticated accounts. Both settings and client records are browser-local.
- **Stock:** All roles see the same fictional inventory. Orders show per-product availability, including units needed for bonus. Submitted orders reserve stock, rejection releases it, and final posting reduces the on-hand demo balance.
- **Field Visits:** Representatives log visits to assigned pharmacies, hospitals, doctors, warehouses and medical centers, with objective, outcome, notes and optional follow-up. The demo displays clearly labeled fictional visits, and non-pharmacy visits are separate from the order customer list. The representative sees their own history; the Commercial Supervisor and GM can both log visits under their own names and filter the team's history by destination type, visitor or outcome. Changes remain in the browser, not on a shared server.

Phase 1 browser check: `node tests/foundation-browser.cjs` with `playwright-core` and `@sparticuz/chromium`. The old pharmacy-approval browser scripts describe the previous onboarding UI, not current acceptance behavior.

## Field, Commercial and People additions
- Field Visits shows all-period paid dispatch quantities and the last positive sale by product for the chosen pharmacy. Consumption is optional, separate from sales, and retained with the visit. A representative can log joint visits with the Commercial Supervisor or GM. Optional samples record direct delivery to a pharmacy or doctor.
- Monthly Field Plan derives frequency-driven coverage by area from assigned entities; weekly schedules are converted to a monthly count. The Gift Register is personal to the selected persona; it records quantity, recipient, date, optional visit and agreed internal unit cost. Gifts do not post as sales or affect inventory.
- Online Orders are entered manually by the Commercial Supervisor, are initially reserved against shared stock, and can only post or be rejected by the GM. The flow reports Instagram and Website sales separately from pharmacy revenue and representative targets. No channel integration or real shipment is implied.
- Forecast is a monthly quantity by representative, pharmacy and product. Targets and Performance shows independently managed sales and visit goals and attainment.
- People and Payroll is for fictional inputs only. Leave workflow goes to the GM. The GM can prepare commission and social-security calculations using explicit approved input values and finalize a payroll record; other personas only see their own finalized record. Display scoping is not authentication. Do not enter real staff or payroll data here. Rates, insured wage, tax and statutory policy are not inferred.

Each profile sees the four-phase release notes on first use of this version in a browser. Reopen them from the star button in the workspace header. Arabic and English are available.
