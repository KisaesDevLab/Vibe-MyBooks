# MODULE.md — MyBooks Simple Mode (cash in / cash out)

**Branch:** `feat/simple-mode` · **Folder:** `features/simple-mode/` · **Plan v1.0 — 2026-12-14**

## Purpose

A per-company switch that turns MyBooks into a plain "money in / money out" bookkeeper for small businesses that don't need A/R, A/P or inventory. **No new entry screens.** Simple Mode only hides, filters and blocks existing MyBooks screens for business users; firm staff always see full MyBooks. Turning it off restores everything with no data change.

## Locked decisions

| # | Decision |
|---|---|
| D1 | **Storage:** `companies.simple_mode boolean not null default false`, added **in kisaes-gl-engine** as U-343 `simple-mode-v1` and shared with ClientLedger (ClientLedger ADD-13). Not a feature flag — flags in `feature-flags.service.ts` are tenant-wide and super-admin managed; Simple Mode is per company. MyBooks Online pins the engine commit and exposes `simpleMode` from the engine's company DTO. A ClientLedger transfer file never carries the setting. |
| D2 | **Who can toggle:** anyone who can edit company settings today (`company_settings:update`: owner, accountant, bookkeeper without a restricting template, super admin), from Preferences › Accounting. Either direction. Every change is written to `auditLog` (old → new, user). *(Owner 2026-12-14, Phase 0 C3: keep today's settings gate.)* |
| D3 | **Existing open items:** turning it on is **allowed even with open invoices, unpaid bills, items or inventory.** Nothing is deleted, voided or migrated. Before saving, the toggle shows a non-blocking summary ("3 open invoices, 2 unpaid bills, 14 items will be hidden from business users — your accountant still sees them"). |
| D4 | **Accounting method:** turning Simple Mode on sets `companies.accounting_method = 'cash'`. Firm staff can change it back afterward; Simple Mode does not lock it. Turning Simple Mode off does **not** change the method. |
| D5 | **Firm staff see full MyBooks always.** All Simple Mode filtering applies only to non-firm users (business owner, business staff, readonly business users). Super admin = firm for this purpose. **Firm staff = active `firm_admin` or `firm_staff` of the firm assigned to this company** (the existing `isFirmStaffForTenant` rule, `reconciliation-signoff.service.ts`); `firm_readonly` and members of other firms are treated as business users. The web uses the same per-company answer from the API, not today's "member of any firm" check. *(Owner 2026-12-14, Phase 0 C2.)* |
| D6 | **Entry forms kept for business users:** Expense, Deposit, Transfer, Write Check (+ Print Checks). **Unchanged forms** — same fields, multi-line grid, Tags, attachments, normal contact picker (payee optional as today). |
| D7 | **Hidden from business users:** Invoices, Receive Payment, Bank Deposit (undeposited funds), Cash Sale, Daily Sales (POS), Items, Bills, Bill Capture, Pay Bills, Vendor Credits, Journal Entry, Journal Templates, Recurring, Duplicates, Batch Entry, Bulk Import, Payroll (import + history), Attachments library page, Budgets, Budget vs. Actuals. |
| D8 | **Kept for business users:** Dashboard, Registers, Transactions list, Expense/Deposit/Transfer/Write Check/Print Checks, Banking, Bank Feed, Import Statement, Statement Processing, Uncategorized, Rules, Reconcile, Reconcile History, Reports (short list, D10), Chart of Accounts (full, unfiltered), Contacts, Tags, Settings, Knowledge Base. |
| D9 | **Enforcement:** the API **refuses** creating or editing the hidden transaction types (invoice, customer payment, bank deposit from undeposited funds, cash sale, daily sales, item, bill, bill payment, vendor credit, journal entry, journal template, recurring schedule, batch entry, bulk import, payroll import) when the caller is a business user on a Simple Mode company → `403 SIMPLE_MODE_RESTRICTED`. The guard is the engine's U-344 `simple-mode-policy-v1` middleware; MyBooks Online runs it with policy `exempt = firm_staff, super_admin, api_key` and `edits = block`. **Allowed:** firm staff, super admin, and API keys (`req.authKind === 'api_key'`, not agent keys). **MCP follows its user** (owner 2026-12-14, Phase 0 C4, same as ClientLedger ADD-13): an MCP login or AI-connection key acting for a business user gets that user's limits. MCP tools call services directly, so the check runs in the service layer (or the MCP tool list) as well as on routes. **One route, many types:** `POST /transactions` (and its update/void routes) creates expenses, deposits and transfers (kept) as well as journal entries, cash sales, credit memos and customer refunds (blocked), chosen by the body's `txnType` (`transactions.routes.ts`). The guard there must read `txnType`, not guard the route, or it blocks the kept forms. Phase 0 also confirms how Bank Deposit from undeposited funds (hidden) is told apart from an ordinary Deposit (kept) if both post as `deposit`. Same finding as ClientLedger ADD-13 Q-ADD13r (owner review 2026-12-14). **Every door is guarded** (owner 2026-12-14, Phase 0 C5): besides the per-type routes, `POST /transactions/:id/duplicate`, `bulk-update`, `PATCH /transactions/:id/dimensions`, recurring post-now/run-due, memorized template enter, estimate convert, finance charges, sales receipts, sales tax payments, inventory adjustments, `POST /banking/feed/:id/deposit`, and API v2 for session callers. Id routes (edit, void, reinstate, delete, duplicate) check the **stored** type. A `deposit` is a Bank Deposit (blocked) when any line has `sourceTransactionId` or posts to the Payments Clearing account. **Reads stay allowed**, so existing hidden records still open from a register or the transaction list and are read-only for the business user (Edit/Delete/Void hidden). |
| D10 | **Reports, business users** (owner 2026-12-14, Phase 0 C8): Profit & Loss (incl. Monthly Breakdown), Expenses by Category, Revenues by Category, Check Register, General Ledger, Balance Sheet, Trial Balance, and Transaction Range (the transaction PDF, `GET /transactions/report-plan` / `report.pdf`). Everything else is hidden from the Reports page and refused at the report API for business users (403 `SIMPLE_MODE_RESTRICTED`). Report Packs, client portal financials and Advisory packs are unaffected (firm-driven). |
| D11 | **Dashboard:** same page; hide the invoice, bill, A/R aging, A/P aging and other receivable/payable cards for business users. Cash, income/expense and bank-feed/work-queue cards stay. |
| D12 | **Bank feed — categorize only** (owner 2026-12-14, Phase 0 C9): for business users on a Simple Mode company, the Match button and panel, deposit groupings and invoice/bill match suggestions are hidden (suggestions are stored when the feed is processed, so they are filtered when read, not skipped). `POST /banking/feed/:id/deposit` and match-apply are refused for them. Rows are still categorized by account (posting as expense or deposit), transferred, or excluded. Rules never create a transaction type, so nothing to skip. Firm staff keep full matching. |
| D13 | **New "+ New" menu:** for business users shows Expense, Deposit, Transfer, Write Check only. |
| D14 | **Setup wizard:** one question — "Do you only track money coming in and going out? (no invoices, bills or inventory)". Yes → `simple_mode = true`, `accounting_method = 'cash'`, and pre-selects a cash-basis small-business COA template if one exists (OQ2). |
| D15 | **Deep links:** a business user hitting a hidden route gets a friendly page ("This screen is turned off for Simple Mode. Ask your accountant or turn off Simple Mode in Company Settings.") — not a 404, not a redirect loop. Owner sees a link to the setting; other business users don't. |
| D16 | **Out of scope:** no form redesign, no relabelling Accounts→Categories, no COA filtering, no new screens, no data migration. Client portal, Tax Estimator, Cash Flow Containers, Report Packs unchanged. |

## Single source of truth

Split (owner 2026-12-14, Phase 0 C1), since MyBooks no longer has `packages/shared`:

- **Engine** `engine/packages/shared/src/simple-mode/` (the server needs these):
  - `SIMPLE_MODE_BLOCKED_TXN_TYPES` — D9 list.
  - `SIMPLE_MODE_REPORTS` — allow-list of report keys (D10).
  - `isSimpleModeRestricted({ company, caller })` → `company.simpleMode && !caller.isFirmStaffForTenant && !caller.isSuperAdmin && !caller.isApiKey` (MCP and agent callers are judged as their user).
- **MyBooks web** `packages/web/src/simple-mode/` (UI only, no engine PR to change them):
  - `SIMPLE_MODE_HIDDEN_ROUTES` — route prefixes hidden in D7.
  - `SIMPLE_MODE_NEW_MENU` — the D13 list.

The sidebar, New menu, route guard, Reports page, dashboard and API middleware all read from these lists. **No list is duplicated in a component.**

## Where things live

| Concern | Location |
|---|---|
| Column + migration | **kisaes-gl-engine** U-343 (next free number on engine main as of 2026-12-14; add `simple_mode` to `COMPANY_UPDATABLE_FIELDS` in `company.service.ts` and to `OMITTABLE_COLUMNS` in `tenant-portability/plan.ts`) (additive migration + `.rollback.sql`, `openapi.json` updated); MyBooks bumps its engine pin |
| Enforcement middleware | **kisaes-gl-engine** U-344 policy middleware; MyBooks sets its policy at startup |
| Shared lists/helper | `engine/packages/shared/src/simple-mode/` (blocked types, reports, helper) + `packages/web/src/simple-mode/` (routes, New menu) |
| Toggle endpoint | existing `PUT /company/settings` (`engine/packages/api/src/routes/company.routes.ts:221`; there is no PATCH) + `GET /companies/:id/simple-mode/impact` for the D3 summary |
| Sidebar / New menu | `packages/web/src/components/layout/Sidebar.tsx` — add `simpleHidden?: true` to `NavItem`, filter like `nonFirmOnly` |
| Route guard | `packages/web/src/components/` new `SimpleModeGuard` wrapping hidden routes in `App.tsx` |
| Hook | `packages/web/src/hooks/useSimpleMode.ts` (mirrors `useTaxEstimatorVisibility.ts`) |
| Settings UI | `packages/web/src/features/settings/PreferencesPage.tsx`, Accounting section (confirmed: accounting method is edited there) |
| Reports | `packages/web/src/features/reports/ReportsPage.tsx` + report routes |
| Dashboard | `packages/web/src/features/dashboard/DashboardPage.tsx` |
| Bank feed | `packages/web/src/features/banking/BankFeedPage.tsx` + `engine/packages/api/src/services/` (`bank-feed.service.ts`, `potential-match.service.ts`, `match-apply.service.ts`) |
| Setup | `packages/web/src/features/company/SetupWizard.tsx` + firm add-client forms (OQ3) |
| Knowledge base | add "Simple Mode" article |

## Open questions — answered in Phase 0 (2026-12-14)

- **OQ1** No report lists every income and expense transaction under one grouping. `TransactionRangeReport` is a date-ordered PDF of transaction blocks, not grouped by category. The closest are **Expenses by Category** and **Revenues by Category** in their Detail view (each lists every line grouped by account), and **General Ledger** filtered by accounts. Owner 2026-12-14: keep all of them (D10), including Transaction Range.
- **OQ2** No cash-basis small-business COA template exists: the 33 built-in templates (`engine/packages/shared/src/constants/coa-templates.ts`) all carry A/R, A/P, Payments Clearing and Sales Tax Payable as system accounts. The wizard uses the normal default (per D14's fallback).
- **OQ3** Yes, several. Web: `FirstRunSetupWizard` (`/first-run-setup`, appliance first run), `features/company/SetupWizard.tsx` (`/setup`, first login; already sets accounting method), `RegisterPage` (self-signup → `/setup`), `CompanySwitcher` AddCompanyModal (firm "New Company (no owner)" → `POST /auth/create-client`; "New Business" → `POST /auth/create-tenant`), admin `TenantListPage` (`POST /admin/create-client`), and `TenantImportPage` (import). Assumption: the D14 question goes in `SetupWizard` (every new company passes through it before `setupComplete`) and in the firm AddCompanyModal / admin create-client form; `FirstRunSetupWizard` only gets it if the owner wants it there too. Imports keep whatever the file has, minus `simple_mode` (C10).
- **OQ4** "Company owner" = tenant role `owner` (`req.userRole === 'owner'` / `meData.user.role === 'owner'`), the convention used by existing owner-only gates (`company.routes.ts:334`). Owner 2026-12-14: the toggle isn't limited to the owner; anyone who can edit company settings may change it (D2).

Phase 0 also found eleven places where the code doesn't match a locked decision. They are listed in **PROGRESS.md → Decisions to confirm (C1–C11)**; the owner answered them the same day and the table above now includes the answers.
