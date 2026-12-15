# PROGRESS.md — MyBooks Simple Mode

## Status
- Current phase: **Phase 0 done 2026-12-14 (discovery). Owner review needed on the findings in "Decisions to confirm" before Phase 1.**
- Branch: `feat/simple-mode`. Origin's branch was cut from `fa224578` (2026-10-13), 849 commits behind main; Phase 0 merged `origin/main` @ `13daf7dd` into it first so the map matches today's code.
- Engine pin at this point: `engine` submodule @ `37a70542`. **All engine line numbers below are valid at this pin only.** Engine `origin/main` is ~182 commits ahead (highest upgrade number used there: **U-342**; latest migration 0308). Phase 1 bumps the pin first, then re-checks the lines it touches.
- Gates for Phase 0: docs only, no code changed. Tests, `tsc --noEmit` and the license/any/migration scripts were **not run** (nothing to check).

## Phase log
| Phase | Status | Commit(s) | Notes |
|---|---|---|---|
| 0 Discovery | ✅ 2026-12-14 | see git log | repo map below; OQ1–OQ4 answered in MODULE.md; 11 decision conflicts for the owner |
| 1 Data + shared lists | ⬜ | | blocked on engine U-343/U-344 |
| 2 Toggle, impact, audit | ⬜ | | |
| 3 API enforcement | ⬜ | | |
| 4 Navigation + route guard | ⬜ | | |
| 5 Reports, dashboard, bank feed UI | ⬜ | | |
| 6 Setup wizard + KB | ⬜ | | |
| 7 QA | ⬜ | | |

---

## Decisions to confirm (owner)

Phase 0 found places where the locked decisions don't match the code. The D-table in MODULE.md is **not** edited; each item has the assumption Phase 1+ will use unless the owner says otherwise.

| # | Decision | Finding | Assumption until answered |
|---|---|---|---|
| C1 | Layout (whole plan) | There is no `packages/api` or `packages/shared` any more. API and shared types live in the `engine` submodule (`kisaes-gl-engine`). So `packages/shared/src/simple-mode/` would be an **engine** file, and every list change needs an engine PR + pin bump. | The lists live in `engine/packages/shared/src/simple-mode/` (both apps need `SIMPLE_MODE_BLOCKED_TXN_TYPES`; the server guard needs the report list). Web-only lists (hidden routes, New menu) could live in `packages/web/src/simple-mode/` instead — owner to choose. |
| C2 | D5 firm staff | No server-side `isFirmMember`. The web's check is "member of **any** firm" (`Sidebar.tsx:498`, from `GET /firms`). The tenant-aware helper `isFirmStaffForTenant` (`reconciliation-signoff.service.ts:308`) means active `firm_admin`/`firm_staff` of the firm assigned to **this** tenant and leaves out `firm_readonly`. | Server: "firm staff" = active firm user (any firm role) of the firm assigned to this tenant. Web: keep the existing `isFirmOnlyEligible`. |
| C3 | D2 / OQ4 who toggles | `PUT /company/settings` today allows owner, accountant and bookkeeper (`company_settings:update`). Firm staff can also hold tenant role `owner` (self-created company) and firm "add client" makes the creator `accountant`. | Toggle allowed when `role === 'owner'` **or** firm staff (C2) **or** super admin. Accountant/bookkeeper who are not firm staff get 403. |
| C4 | D9 MCP | D9 exempts API-key/MCP callers. MCP tools call services directly (`mcp/tools.ts:296` etc.), so a route guard never sees them — exempt by default. But ClientLedger ADD-13 says MCP principals inherit their user's result, and an OAuth MCP token (`kis_at_`) belongs to a person, who may be a business user. | Keep D9 for MyBooks: MCP and API keys exempt. Flag the ADD-13 mismatch for the engine U-344 design. |
| C5 | D9 more doors | Blocked types are also created by: `POST /transactions/:id/duplicate` (any type), `POST /transactions/bulk-update`, `PATCH /transactions/:id/dimensions` (main), recurring `post-now`/`run-due`, memorized templates `/:id/enter`, `estimates/:id/convert`, finance charges, `sales-receipts`, `sales-tax/payments`, inventory adjustments, `POST /banking/feed/:id/deposit` (Payments Clearing deposit), and **API v2** (`api-v2.routes.ts`), which accepts session tokens as well as API keys. | Guard all of them: the U-344 list grows to cover the D7 screens' types plus sales receipt, finance charge, sales tax payment, inventory adjustment; v2 is guarded the same as v1 for session callers. |
| C6 | D9 Bank Deposit vs Deposit | Same `txnType 'deposit'`, same routes. A Bank Deposit has lines with `sourceTransactionId` or lines on the `payments_clearing` system account (`deposit.service.ts:12-31`). | Refuse a `deposit` from a restricted user if any line has `sourceTransactionId` or posts to Payments Clearing. |
| C7 | D9 edits | Routes keyed by id (`void`, `reinstate`, `DELETE`, `duplicate`, `PUT /:id`) must check the **stored** type, not the body. Precedent: `transactions.routes.ts:271` and `apDocumentPermission`. | Guard reads the stored type on id routes (as D9 "edits = block" requires). |
| C8 | D10 reports | "Account Detail (bank/card register report)" doesn't exist: `AccountDetailReport.tsx` is the generic "by Account" component (Revenues by Category, Assets/Liabilities/Equity by Account). A register report = **Check Register** `/reports/check-register`, **General Ledger** with `account_ids`, or `/reports/account-report?account_id=`. "Transaction Range" is a per-transaction PDF, not grouped by category (see OQ1). | D10 list = Profit & Loss (incl. Monthly Breakdown), Expenses by Category, Revenues by Category, General Ledger, Check Register. Transaction Range left out. |
| C9 | D12 bank feed | The web feed has no Expense/Deposit/Transfer picker — rows are categorized by account; the engine picks expense vs deposit (`bank-feed.service.ts:728`), transfers have their own route. Rules only stage an account, they never create a type ("rule that creates a hidden type" doesn't happen). Match suggestions are computed and stored at feed processing (`runCategorizationPipeline` → `potentialMatchService.findMatches`), so they can't be skipped per caller — only filtered on read. | Filter on read: hide `matchCandidateCount`, the Match button/modal, deposit groupings and invoice/bill classification suggestions for restricted users; refuse `POST /feed/:id/deposit` and match-apply for them. Drop the "rules skipped" part of D12. |
| C10 | D1 export | A new `companies` column goes into archives and transfer files automatically (`tenant-portability/plan.ts`), unless added to `OMITTABLE_COLUMNS` (`:913`). | Add `simple_mode` to `OMITTABLE_COLUMNS` as `{ option: 'transfer', replacement: 'false' }` in U-343. |
| C11 | Numbering | MyBooks plan uses U-343/U-344 (free on engine main). The local ClientLedger copy of ADD-13 (`C:\Projects\ClientLedger\addenda\ADD-13-simple-mode.md`, 6b2c9df0) still says U-338/U-339, which on engine main are custom fields and group items. Not edited here. | Use U-343/U-344; ClientLedger ADD-13 to be updated in that repo. |

---

## Repo map

`API` = `engine/packages/api/src`, `SHARED` = `engine/packages/shared/src`, `WEB` = `packages/web/src`.

### Company record and settings
- Table: `API/db/schema/company.ts:8`. `accounting_method` varchar(10) default `'accrual'` (:27); values `['cash','accrual']` (`SHARED/schemas/company.ts:8`). No `simple_mode` anywhere.
- Routes: `PUT /company` (`API/routes/company.routes.ts:139`) and `PUT /company/settings` (:221); both `requirePermission('company_settings','update')` (:126). There is no PATCH. Owner-only precedent: `requireOwnerForThresholds` (:334, 403 `OWNER_REQUIRED`).
- Service: `companyService.updateCompany` writes `auditLog(... 'update','company', before, after)` in the transaction (`company.service.ts:232`). **New fields must be added to `COMPANY_UPDATABLE_FIELDS` (:82-138) or they're silently dropped.**
- Agents are refused on all of `/api/v1/company/**` (`API/desktop/route-classes.ts:780`).
- Web: `useCompany()` (`WEB/api/hooks/useCompany.ts:9`, key `['company']`, `GET /company`) is loaded on every protected page (`ProtectedRoute.tsx:20`). `Company.accountingMethod` in `SHARED/types/company.ts:29`. Settings mutations: `useUpdateCompany` / `useUpdateCompanySettings`.
- Settings UI: accounting method is edited on `WEB/features/settings/PreferencesPage.tsx` (`/settings/preferences`, select at 97-102, Accounting section). No client-side permission gate on that page. The `/setup` wizard also sets the method (`WEB/features/company/SetupWizard.tsx:33-36`).

### Roles, firm, super admin, API keys, MCP
- Tenant roles `owner | accountant | bookkeeper | readonly` (`SHARED/types/firms.ts:123`); firm roles `firm_admin | firm_staff | firm_readonly` (:11); user types `staff | client` (+ `agent`) (`SHARED/constants/user-types.ts`).
- Owner = `req.userRole === 'owner'` (server), `meData.user.role === 'owner'` (web, e.g. `useFirmCapabilities.ts:23`). See C3.
- Super admin: `req.isSuperAdmin` (`API/middleware/auth.ts:232`); web `useMe().user.isSuperAdmin`.
- Firm: see C2. Web `isFirmOnlyEligible` in `WEB/hooks/usePracticeVisibility.ts:72`.
- API keys (`API/middleware/api-key-auth.ts:87-101`): `req.authKind === 'api_key'`; AI connections also `req.principalKind === 'agent'`; `req.isSuperAdmin` always false.
- MCP: `POST /mcp` (`API/app.ts:809`), auth `API/mcp/auth.ts` (API key or OAuth `kis_at_`); tools call services directly. See C4.

### Write routes for the D9 types
- `POST /transactions` (`API/routes/transactions.routes.ts:185-249`) switches on body `txnType`: `journal_entry` :204, `expense` :207, `transfer` :210, `deposit` :213, `cash_sale` :219, `credit_memo` :226, `customer_refund` :233; `aje` refused :200. `PUT /:id` :251-307 (body type; stored-type check precedent :271). Id routes: void :399, reinstate :437, DELETE :475, duplicate :500, bulk-update :164.
- Full `txnType` enum: `SHARED/types/transactions.ts:7-33`.
- Journal entries have no other write route (`journal-entries.routes.ts` is read-only).
- Bank Deposit vs Deposit: see C6. Feed deposit `POST /banking/feed/:id/deposit` (`banking.routes.ts:648`).
- Per-type routers (all `API/routes/`): `invoices.routes.ts` (101-362), `payments.routes.ts` (93-352), `sales-receipts.routes.ts` (59, 86), `daily-sales.routes.ts` (49-129), `items.routes.ts` (56-124), `bills.routes.ts` (104-228), `bill-captures.routes.ts` :96, `document-drafts.routes.ts` :127, `bill-payments.routes.ts` (58, 107), `vendor-credits.routes.ts` (72-99), `je-templates.routes.ts` (30-53), `recurring.routes.ts` (68-119), `templates.routes.ts` (115-252), `batch.routes.ts` (94-161), `imports.routes.ts` (222-896), `payroll-import.routes.ts` (122-394), `credit-memos.routes.ts` (63-154), `customer-refunds.routes.ts` :31; indirect: `estimates.routes.ts` :49, `finance-charges.routes.ts`, `billable-costs.routes.ts`, `sales-tax.routes.ts` :266, `inventory.routes.ts`; API v2 `api-v2.routes.ts` (254-517). See C5.
- Single posting choke point (if a service-level guard is wanted): `ledger.postTransaction` (`API/services/ledger.service.ts:778`); actor via `lock-context.ts` / `principal-context.ts`.

### Guard placement candidates
- Per-company write fence precedent: `companyContext` import fence (`API/middleware/company.ts:27-47`).
- Report refusal precedent: `refuseReportOutsideArea` inside `authenticate` (`API/middleware/auth.ts:82-84`, table `API/services/report-areas.ts`) — covers v1 and v2 and `POST /reports/email` by `reportKey`.
- Type-aware guard on generic routes: `apDocumentPermission` (`API/middleware/ap-document-permission.ts`).
- Host plug-in at startup: `registerAuthExtension` (`API/services/auth-extension.ts`, `app.ts:413-429`) — the pattern for "MyBooks sets its policy at startup".
- Feature flags are tenant-wide (`requireFeatureFlag`, `feature-flags.service.ts`), confirming D1. Root `engine/route-classes.ts` is an empty file; the real table is `API/desktop/route-classes.ts` (LAN/stale/agent rules, not per-company policy).

### Reports
- Server: `API/routes/reports.routes.ts` (profit-loss :1054 … account-report :1998), exact versions `reports-exact.routes.ts`, `reports-controls.routes.ts` (closing-date-exceptions :32, email :73). P&L monthly = `?compare=multi_period&period_type=month`.
- Web: `WEB/features/reports/ReportsPage.tsx` static `reportGroups` (9-103), identified by path only; routes App.tsx:533-576. P&L monthly = Compare "Monthly Breakdown" (`ProfitAndLossReport.tsx:208-216`).
- Transaction Range = `TransactionRangeReport.tsx` → `GET /transactions/report-plan` / `report.pdf` (date-ordered PDF).

### Dashboard (`WEB/features/dashboard/DashboardPage.tsx`)
- Data: `GET /dashboard/summary` (218-221), `GET /dashboard/trend`.
- Hide for D11: Receivables card (629-648), Payables card (651-675), Action Items rows for overdue invoices (690-698), payments to deposit (710-718), overdue bills (728-736), bills due (737-745) and the "All caught up" check (746); Quick Actions Enter Bill / Pay Bills / Create Invoice / Receive Payment (155-166); `OnboardingBanner.tsx:76-81` invoice step; Budget Performance (597-625, budgets are hidden).

### Bank feed
- Web: `WEB/features/banking/BankFeedPage.tsx` — row actions 1176-1228, Match button 1194-1208, `MatchCandidatesModal` 1274-1373 (`GET /banking/feed/:id/match-candidates`, `PUT /banking/feed/:id/match`).
- Server: `findMatchCandidates` (`bank-feed.service.ts:1081`), stored suggestions `potentialMatchService.findMatches` (`potential-match.service.ts:391`, run from `runCategorizationPipeline` :2160), apply `match-apply.service.ts:44` via `POST /practice/classification/:stateId/apply` (gated by `requirePracticeAccess`, which a tenant owner passes). Posting `postFeedItemInTx` only creates expense/deposit (:728); transfer `POST /feed/:id/transfer` :617; deposit groupings `GET /feed/:id/deposit-groupings` :542. See C9.

### Navigation (`WEB/components/layout/Sidebar.tsx`)
- `NavItem` flags (84-114); filter chain (591-608) — add `simpleHidden` there. Groups 142-238; Sales, Payables, Payroll empty out under D7.
- "+ New" menu `newTxnOptions` (346-357). Other New entry points D13 must cover: `TransactionListPage.tsx:385-391`, dashboard Quick Actions, register inline entry row (`RegisterEntryRow.tsx`, server `allowedEntryTypes` can include `journal_entry`), `ContactDetailPage.tsx:289`, `OnboardingBanner.tsx`, chat route map `ChatMessage.tsx:151,158`.

### Routes and detail pages (`WEB/App.tsx`)
- D7 hidden routes: invoices 508-512, receive-payment 506, banking/deposit 507, cash sale 476/480, daily-sales 494-497, items 505, bills 513-519, bill capture 516-517, pay-bills 522, vendor-credits 520-521, journal entry 472/481, journal templates 483-484, recurring 524, duplicates 504, batch 482, imports 598-599, payroll 608-610, attachments 523, budgets 526-527 (+ `/reports/budget-*` 575-576).
- Guards today all redirect (`RequirePermission`, `StaffWriteRoute`, `AdminRoute`); none shows a page. D15 page: copy `features/practice/ComingSoonCard.tsx` shape and `features/tb/TbCodesUnavailableNotice.tsx` (link only for allowed users). 403 mapping hook: `WEB/api/client.ts:236-248` (`ApiError.code`).
- Every type opens in `features/transactions/TransactionDetail.tsx` (Edit 163-167, Duplicate 174-176, Make recurring 177-181, Void 198-202); also `InvoiceDetailPage.tsx` and `BillDetailPage.tsx`.

### Hooks
- `WEB/hooks/useTaxEstimatorVisibility.ts`: pure exported filter + hook composing `useMe`, `useFeatureFlags`, `useFirms`, `usePermissions`, returning `{ ready, ... }`. Mirror for `useSimpleMode`.

### New-company flows (OQ3)
- Web: `features/setup/FirstRunSetupWizard.tsx` (`/first-run-setup` → `POST /api/setup/initialize`), `features/company/SetupWizard.tsx` (`/setup`, first login, sets accounting method), `features/auth/RegisterPage.tsx` (`POST /auth/register`), `components/layout/CompanySwitcher.tsx` AddCompanyModal (`/auth/create-client` firm add-client, `/auth/create-tenant`; `/company/create` disabled), `features/admin/TenantListPage.tsx` (`/admin/create-client`), `features/settings/TenantImportPage.tsx` (import).
- Server: `setup.service.ts:772`, `auth.service.ts` `createClientTenant` :215, `createOwnedTenant` :315, register :441, `company.service.ts` `createAdditionalCompany` :460, desktop :369, demo data.

### COA templates (OQ2)
- 33 `BUSINESS_TEMPLATES` in `SHARED/constants/coa-templates.ts`, synced to the DB at startup; admin CRUD `/admin/coa-templates`. No cash-basis template; all include A/R, A/P, Payments Clearing, Sales Tax Payable as system accounts.

### Knowledge base
- Static `WEB/features/help/articles.ts` (shown only when the DB has no articles); DB articles via `/knowledge` (super-admin editor). A new article goes in `articles.ts` and, on installs with DB articles, is added through the editor.

### Tenant export
- `companies` exported whole (`API/services/tenant-portability/plan.ts`); see C10.

### Gate scripts
- `scripts/check-migration-policy.sh` moved to `engine/scripts/check-migration-policy.sh` (commit 596295fb). `scripts/check-license-headers.sh` and `scripts/check-any-baseline.sh` are still in the MyBooks root (and in `engine/scripts/`).

## Decisions made during build
| Date | Decision | Source |
|---|---|---|
| 2026-12-14 | Merged `origin/main` into `feat/simple-mode` before discovery (branch was 849 commits behind) | Phase 0 |
