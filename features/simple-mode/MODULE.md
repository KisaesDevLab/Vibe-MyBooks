# MODULE.md — MyBooks Simple Mode (cash in / cash out)

**Branch:** `feat/simple-mode` · **Folder:** `features/simple-mode/` · **Plan v1.0 — 2026-12-14**

## Purpose

A per-company switch that turns MyBooks into a plain "money in / money out" bookkeeper for small businesses that don't need A/R, A/P or inventory. **No new entry screens.** Simple Mode only hides, filters and blocks existing MyBooks screens for business users; firm staff always see full MyBooks. Turning it off restores everything with no data change.

## Locked decisions

| # | Decision |
|---|---|
| D1 | **Storage:** `companies.simple_mode boolean not null default false`, added **in kisaes-gl-engine** as U-343 `simple-mode-v1` and shared with ClientLedger (ClientLedger ADD-13). Not a feature flag — flags in `feature-flags.service.ts` are tenant-wide and super-admin managed; Simple Mode is per company. MyBooks Online pins the engine commit and exposes `simpleMode` from the engine's company DTO. A ClientLedger transfer file never carries the setting. |
| D2 | **Who can toggle:** the company owner (business side) and firm staff, from Company Settings. Either direction. Every change is written to `auditLog` (old → new, user). |
| D3 | **Existing open items:** turning it on is **allowed even with open invoices, unpaid bills, items or inventory.** Nothing is deleted, voided or migrated. Before saving, the toggle shows a non-blocking summary ("3 open invoices, 2 unpaid bills, 14 items will be hidden from business users — your accountant still sees them"). |
| D4 | **Accounting method:** turning Simple Mode on sets `companies.accounting_method = 'cash'`. Firm staff can change it back afterward; Simple Mode does not lock it. Turning Simple Mode off does **not** change the method. |
| D5 | **Firm staff see full MyBooks always.** All Simple Mode filtering applies only to non-firm users (business owner, business staff, readonly business users). Super admin = firm for this purpose. Firm membership is the existing `isFirmMember` / `isSuperAdmin` check in `Sidebar.tsx`; reuse the same source server-side (`firm-access.ts`). |
| D6 | **Entry forms kept for business users:** Expense, Deposit, Transfer, Write Check (+ Print Checks). **Unchanged forms** — same fields, multi-line grid, Tags, attachments, normal contact picker (payee optional as today). |
| D7 | **Hidden from business users:** Invoices, Receive Payment, Bank Deposit (undeposited funds), Cash Sale, Daily Sales (POS), Items, Bills, Bill Capture, Pay Bills, Vendor Credits, Journal Entry, Journal Templates, Recurring, Duplicates, Batch Entry, Bulk Import, Payroll (import + history), Attachments library page, Budgets, Budget vs. Actuals. |
| D8 | **Kept for business users:** Dashboard, Registers, Transactions list, Expense/Deposit/Transfer/Write Check/Print Checks, Banking, Bank Feed, Import Statement, Statement Processing, Uncategorized, Rules, Reconcile, Reconcile History, Reports (short list, D10), Chart of Accounts (full, unfiltered), Contacts, Tags, Settings, Knowledge Base. |
| D9 | **Enforcement:** the API **refuses** creating or editing the hidden transaction types (invoice, customer payment, bank deposit from undeposited funds, cash sale, daily sales, item, bill, bill payment, vendor credit, journal entry, journal template, recurring schedule, batch entry, bulk import, payroll import) when the caller is a business user on a Simple Mode company → `403 SIMPLE_MODE_RESTRICTED`. The guard is the engine's U-344 `simple-mode-policy-v1` middleware; MyBooks Online runs it with policy `exempt = firm_staff, super_admin, api_key` and `edits = block`. **Allowed:** firm staff, super admin, and API-key / MCP callers (`api-key-auth.ts`). **One route, many types:** `POST /transactions` (and its update/void routes) creates expenses, deposits and transfers (kept) as well as journal entries, cash sales, credit memos and customer refunds (blocked), chosen by the body's `txnType` (`transactions.routes.ts`). The guard there must read `txnType`, not guard the route, or it blocks the kept forms. Phase 0 also confirms how Bank Deposit from undeposited funds (hidden) is told apart from an ordinary Deposit (kept) if both post as `deposit`. Same finding as ClientLedger ADD-13 Q-ADD13r (owner review 2026-12-14). **Reads stay allowed**, so existing hidden records still open from a register or the transaction list and are read-only for the business user (Edit/Delete/Void hidden). |
| D10 | **Reports, business users:** Profit & Loss (incl. the monthly-columns option = "P&L by month"), Expenses by Category, Account Detail (bank/card register report), and Transaction Range ("transaction detail by category" — confirm in Phase 0, see OQ1). Everything else is hidden from the Reports page and refused at the report API for business users (403 `SIMPLE_MODE_RESTRICTED`). Report Packs, client portal financials and Advisory packs are unaffected (firm-driven). |
| D11 | **Dashboard:** same page; hide the invoice, bill, A/R aging, A/P aging and other receivable/payable cards for business users. Cash, income/expense and bank-feed/work-queue cards stay. |
| D12 | **Bank feed — categorize only:** for business users on a Simple Mode company, invoice/bill/payment match suggestions are not computed or shown. Each feed item can only become Expense, Deposit or Transfer (or be excluded). Rules that would create a hidden type are skipped for business users with a note in the feed row. Firm staff keep full matching. |
| D13 | **New "+ New" menu:** for business users shows Expense, Deposit, Transfer, Write Check only. |
| D14 | **Setup wizard:** one question — "Do you only track money coming in and going out? (no invoices, bills or inventory)". Yes → `simple_mode = true`, `accounting_method = 'cash'`, and pre-selects a cash-basis small-business COA template if one exists (OQ2). |
| D15 | **Deep links:** a business user hitting a hidden route gets a friendly page ("This screen is turned off for Simple Mode. Ask your accountant or turn off Simple Mode in Company Settings.") — not a 404, not a redirect loop. Owner sees a link to the setting; other business users don't. |
| D16 | **Out of scope:** no form redesign, no relabelling Accounts→Categories, no COA filtering, no new screens, no data migration. Client portal, Tax Estimator, Cash Flow Containers, Report Packs unchanged. |

## Single source of truth

`packages/shared/src/simple-mode/` exports:

- `SIMPLE_MODE_HIDDEN_ROUTES` — route prefixes hidden in D7.
- `SIMPLE_MODE_NEW_MENU` — the D13 list.
- `SIMPLE_MODE_REPORTS` — allow-list of report keys (D10).
- `SIMPLE_MODE_BLOCKED_TXN_TYPES` — D9 list.
- `isSimpleModeRestricted({ company, user })` → `company.simpleMode && !user.isFirmMember && !user.isSuperAdmin && !user.isApiKey`.

The sidebar, New menu, route guard, Reports page, dashboard and API middleware all read from these lists. **No list is duplicated in a component.**

## Where things live

| Concern | Location |
|---|---|
| Column + migration | **kisaes-gl-engine** U-343 (additive migration + `.rollback.sql`, `openapi.json` updated); MyBooks bumps its engine pin |
| Enforcement middleware | **kisaes-gl-engine** U-344 policy middleware; MyBooks sets its policy at startup |
| Shared lists/helper | `packages/shared/src/simple-mode/` |
| Toggle endpoint | existing company settings route (PATCH company) + `GET /companies/:id/simple-mode/impact` for the D3 summary |
| Sidebar / New menu | `packages/web/src/components/layout/Sidebar.tsx` — add `simpleHidden?: true` to `NavItem`, filter like `nonFirmOnly` |
| Route guard | `packages/web/src/components/` new `SimpleModeGuard` wrapping hidden routes in `App.tsx` |
| Hook | `packages/web/src/hooks/useSimpleMode.ts` (mirrors `useTaxEstimatorVisibility.ts`) |
| Settings UI | `packages/web/src/features/settings/PreferencesPage.tsx` (or Company settings page — Phase 0 confirms) |
| Reports | `packages/web/src/features/reports/ReportsPage.tsx` + report routes |
| Dashboard | `packages/web/src/features/dashboard/DashboardPage.tsx` |
| Bank feed | `packages/web/src/features/banking/` feed + the match-suggestion service in `packages/api/src/services/` |
| Setup | `packages/web/src/features/setup/FirstRunSetupWizard.tsx` + new-company flow |
| Knowledge base | add "Simple Mode" article |

## Open questions (resolve in Phase 0, don't block)

- **OQ1** Is `TransactionRangeReport` the right "transaction detail by category" report, or does the generic report have a grouped-by-account variant? Pick the one that lists every transaction grouped by income/expense account.
- **OQ2** Does a cash-basis small-business COA template exist in `/admin/coa-templates`? If not, the wizard just uses the normal default.
- **OQ3** Is there a new-company flow separate from `FirstRunSetupWizard` (e.g. firm "Add client")? Add the D14 question to each.
- **OQ4** Which existing role names count as "company owner" for D2?
