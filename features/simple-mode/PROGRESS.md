# PROGRESS.md — MyBooks Simple Mode

## Status
- Current phase: **Phase 0 done 2026-12-14 (discovery). Owner answered the Phase 0 findings (see "Decisions settled"); ready for Phase 1.**
- Branch: `feat/simple-mode`. Origin's branch was cut from `fa224578` (2026-10-13), 849 commits behind main; Phase 0 merged `origin/main` @ `13daf7dd` into it first so the map matches today's code.
- Engine pin at this point: `engine` submodule @ `37a70542`. **All engine line numbers below are valid at this pin only.** Engine `origin/main` is ~182 commits ahead (highest upgrade number used there: **U-342**; latest migration 0308). Phase 1 bumps the pin first, then re-checks the lines it touches.
- Gates for Phase 0: docs only, no code changed. Tests, `tsc --noEmit` and the license/any/migration scripts were **not run** (nothing to check).

## Phase log
| Phase | Status | Commit(s) | Notes |
|---|---|---|---|
| 0 Discovery | ✅ 2026-12-14 | see git log | repo map below; OQ1–OQ4 answered in MODULE.md; 11 conflicts settled with the owner |
| 1 Data + shared lists (+ engine enforcement) | ✅ 2026-12-14 | engine PR #198 (`9927e8b7`, U-343/U-344); MyBooks 5b13624d (pin + policy) | see "Phase 1 — engine" below |
| 2 Toggle, impact, audit | ✅ 2026-12-14 | engine PR #199 (`d57600c4`, U-346 impact); 51f782d0, b72f1581 | switch on Preferences with the D3 dialog; toggle audited with the company row |
| 3 API enforcement | ✅ 2026-12-14 | engine PR #198 | done in the engine (U-344); MyBooks registers its policy in `packages/sso/src/server.ts` |
| 4 Navigation + route guard | ✅ 2026-12-14 | 51f782d0 | one guard in AppShell (`SimpleModeOutlet`) instead of per-route wrappers |
| 5 Reports, dashboard, bank feed UI | ✅ 2026-12-14 | 72ba66ab | |
| 6 Setup wizard + KB | ✅ 2026-12-14 | 41a549d3 | question in `SetupWizard` only (every new company passes through it); no cash-basis COA template exists (OQ2) |
| 7 QA | ✅ 2026-12-14 | | API 19/19 and browser 17/17; see "Phase 7 — QA" below |

---

## Decisions settled after Phase 0 (owner, 2026-12-14)

Phase 0 found eleven places where the plan didn't match the code. The owner answered C1–C5, C8 and C9; C6, C7, C10 and C11 are technical and use the Phase 0 assumption. MODULE.md is updated to match.

| # | Topic | Answer |
|---|---|---|
| C1 | Where the lists live (no `packages/shared` any more) | **Split:** blocked types, reports and helper in `engine/packages/shared/src/simple-mode/`; hidden routes and New menu in `packages/web/src/simple-mode/`. |
| C2 | Who is firm staff (D5) | **Admin/staff of this company's firm** (`isFirmStaffForTenant`); `firm_readonly` and other firms' members count as business users. |
| C3 | Who can toggle (D2) | **Anyone who can edit company settings** today (owner, accountant, bookkeeper, super admin). |
| C4 | MCP (D9) | **Follows its user**, as in ClientLedger ADD-13; API keys stay exempt. Needs a service-level or MCP-tool check, since MCP skips routes. |
| C5 | Other doors that create hidden types | **Block all**, including API v2 for session callers. |
| C6 | Bank Deposit vs Deposit | A `deposit` with a `sourceTransactionId` line or a Payments Clearing line is a Bank Deposit (blocked). |
| C7 | Edits | Id routes check the stored type. |
| C8 | Reports (D10) | **P&L (incl. monthly), Expenses by Category, Revenues by Category, Check Register, General Ledger, Balance Sheet, Trial Balance, Transaction Range.** |
| C9 | Bank feed (D12) | **Hide matching** (filtered on read); refuse feed deposit and match-apply; drop "rules skipped". |
| C10 | Export (D1) | Add `simple_mode` to `OMITTABLE_COLUMNS` (`transfer`, `false`) in U-343. |
| C11 | Numbering | U-343 / U-344. ClientLedger ADD-13 still says U-338 / U-339 (taken on engine main) — fix in that repo. |
| — | Existing hidden-type records | **Read-only** for business users (`edits = block`, unchanged). |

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

## Phase 1 — engine (kisaes-gl-engine branch `feat/simple-mode-v1`, from engine main `fa437d0c`)

Built in `engine/` inside this worktree; pushed as engine PR https://github.com/KisaesDevLab/kisaes-gl-engine/pull/198, and the MyBooks `engine` pin is **not** moved (a pin to an unpushed commit breaks every checkout). The pin bump waits for the engine PR to merge.

- **U-343 `simple-mode-v1`** (commit e4475837): migration 0309 `companies.simple_mode` (+ rollback); `simpleMode` on the company, `PUT /company`, `GET/PUT /company/settings`; turning it on sets cash basis in the same update, off leaves the method; audited with the company row; transfer files leave it out (`OMITTABLE_COLUMNS`) and a transfer file carrying it on is `ARCHIVE_CORRUPT`; backups keep it. Tests: `company.simple-mode.routes.test.ts`, `transfer.test.ts`.
- **U-344 `simple-mode-policy-v1`**: the engine carries the mechanism, the host registers the policy (`registerSimpleModePolicy`); nothing registered refuses nothing (ClientLedger unchanged until it registers its own).
  - `engine/packages/shared/src/simple-mode/` — kinds, `SimpleModePolicy`, `MYBOOKS_SIMPLE_MODE_POLICY` (all kinds blocked, edits block, exempt firm_staff / super_admin / api_key, 7 reports).
  - `engine/packages/api/src/services/simple-mode/routes.ts` — the door table classifies writes that make or change a hidden kind; `simple-mode.routes.test.ts` fails on a write that is neither a door nor under a neutral prefix. Neutral prefixes are whole routers judged to post nothing hidden; `/tb/**` and `/practice/**` were checked and their postings (AJEs, accruals, classification approve/apply/recategorize/rule-exception accept) are now doors. `/ai/**` (suggestions and feed lines only, no postings), `/checks/**` (a new check posts as an expense; editing refuses bill-payment checks) and `/portal/**` (portal auth, unchanged per D16; bill "mark" only flags bills for the firm) were traced and post nothing hidden. Owner 2026-12-14: checks stay allowed in Simple Mode.
  - `guard.ts` — runs in `authenticate` after the report-area check: blocked writes and reports → 403 `SIMPLE_MODE_RESTRICTED`; `/transactions` by body or stored `txnType`; Bank Deposit = `sourceTransactionId` or Payments Clearing line; feed lines posted to Payments Clearing, feed match and classification apply blocked.
  - `mcp.ts` + `mcp/server.ts` — every MCP company write tool classified; MCP judged as its user (C4).
  - `GET /company` adds `company.simpleModeRestricted` for the caller (the web's single source for D5).
  - With edits `allow` (ClientLedger), a PUT that turns a stored transaction into a blocked type is still refused.
  - Tests: `simple-mode.guard.test.ts` (11, incl. a table test sending every fixed-kind door through `authenticate`: business user 403, firm staff through), `simple-mode.routes.test.ts` (6). Also covered: a plain API key over HTTP, v2 with a session, feed categorize to Payments Clearing and a match, bulk-update (guard test now 13).
- **Full api suite** (4 shards in parallel on separate test databases, 2026-12-14): 8,963 passed, 11 failed. Failures: `restore-local.test.ts` (symlink) and `local.provider.traversal.test.ts` (backslash key) fail the same on clean engine main on Windows (not this change); `tags/aggressive-e2e.test.ts` timed out under the parallel load and passes alone; `record-stamps.test.ts` needed `simple_mode` pinned (fixed, d7d89bc7); the shards were not rerun after the fixes, so CI is the real gate. Typecheck, license headers, any baseline, migration policy and openapi check are clean.
- **MyBooks, with the pin bump (not before; the import does not exist at the current pin and the API would not start):** in `packages/sso/src/server.ts`, inside the server-mode branch, `registerSimpleModePolicy(MYBOOKS_SIMPLE_MODE_POLICY)` (imports: `../../../engine/packages/api/src/services/simple-mode/policy.js` and `../../../engine/packages/shared/src/simple-mode/index.js`). The published image (`docker/api/Dockerfile`, docker-publish.yml) and dev compose run `server.ts`; the root `Dockerfile` runs `bootstrap.js` directly and would get neither SSO nor the policy.
- **MyBooks report list** (`MYBOOKS_SIMPLE_MODE_POLICY.reports`): the seven D10 reports plus `bank-reconciliation-summary` and `reconciliation-detail` (the kept reconcile screens link to them). Transaction Range runs on `/transactions/report-plan`, not `/reports`, so it is not limited. The dashboard tax estimate uses `/dashboard` and `/tax-estimator`, not `/reports`.
- **Not done in the engine (later phases or a follow-up):** the D3 impact endpoint (`GET /companies/:id/simple-mode/impact`); hiding `matchCandidateCount` on the feed list (the web hides matching from `simpleModeRestricted` instead); filtering the MCP tool list (the company is chosen per call, so blocked tools are refused at call time, not hidden).

## Phases 2–6 — web (MyBooks `packages/web/src`)

- `simple-mode/index.ts`: `SIMPLE_MODE_HIDDEN_ROUTES` (D7), `SIMPLE_MODE_NEW_MENU` (D13), `SIMPLE_MODE_ENTRY_TYPES`, `SIMPLE_MODE_REPORT_PATHS` (from the engine policy's report slugs + Transaction Range), `isSimpleModeHiddenPath`. `hooks/useSimpleMode.ts` reads `company.simpleModeRestricted` (D5: the API's answer).
- `SimpleModeOutlet` in `AppShell` shows `SimpleModeOffPage` (D15, settings link for the owner) on any hidden path, reports outside D10 included.
- Sidebar drops hidden items and empty groups; New menus (sidebar, Transactions list), register entry types, contact A/P buttons, dashboard quick actions and onboarding invoice step follow the lists.
- `TransactionDetail`: hidden types read-only (no Edit, Duplicate, Void); Make recurring hidden for restricted users; related-record links go to the read-only view.
- Reports page lists only kept reports; dashboard drops A/R, A/P, budget cards and invoice/deposit action items (D11); Bank Feed hides Match and its panel (D12).
- Preferences: `SimpleModeSetting` card, saved on its own; on asks first with the U-346 counts; off saves at once.
- `SetupWizard`: the D14 question; yes sends `simpleMode: true` with cash.
- Knowledge Base article `simple-mode` (static `articles.ts`; installs with DB articles need it added in the editor).
- Tests: 6 new web test files (path rules and D15 page, sidebar/New menu, read-only detail, settings dialog, wizard, reports page). Full web suite 1,308 passed. Not separately tested: the dashboard and bank-feed hiding (covered by the QA walk-through).

## Phase 7 — QA

**API, against the built image** (2026-12-14): `docker/api/Dockerfile` built at engine `d57600c4` (needs the `NODE_AUTH_TOKEN` BuildKit secret); `scripts/boot-check.sh` passed (API answers /health, worker stays up). The image was then run against a test database and driven over HTTP: 19/19 passed — impact counts; owner turns it on → cash; owner restricted, firm staff not (so `server.ts` registers the policy); owner journal entry, invoice, Payments Clearing deposit and A/R aging refused 403 `SIMPLE_MODE_RESTRICTED`; expense and P&L allowed; firm staff journal entry and A/R aging allowed; owner opens an existing journal entry but can't void it; turning off keeps cash and restores posting; audit log has both toggles.

**Browser walk-through** (2026-12-14): the same image behind the web dev server (`VITE_API_URL`), driven in headless Chromium (Playwright) as the owner and as firm staff, with screenshots checked by eye. 17/17 passed:
- Owner: sidebar has no hidden screens and keeps the D8 ones; dashboard has no Receivables or Payables cards; the New menu is Expense, Deposit, Transfer, Write Check; `/invoices/new` and `/reports/ar-aging-summary` show the "turned off" page with the settings link; the Reports page lists only kept reports and Balance Sheet opens; an existing journal entry opens with no Edit, Duplicate or Void; the bank feed line has no match button; Preferences shows the switch on with method Cash; no script errors.
- Firm staff: sidebar has Invoices and Bills; `/invoices/new` opens; the journal entry has Edit; the bank feed has the match button; no script errors.
- Found and fixed: the dashboard's bank feed banner said "or match them" to restricted users.
- Not walked in the browser: the setup wizard's "Yes" (unit-tested; needs a fresh registration).

## Engine and ClientLedger compatibility (2026-12-14)

Schema versions: MyBooks v0.9.246 = 304; ClientLedger main (engine fa437d0c) = 309; this branch (d57600c4) = 310. An archive opens only on an engine at its schema version or newer (otherwise 422 ARCHIVE_TOO_NEW).

Checked with real archives, old engine (fa437d0c) and new engine (d57600c4) side by side on fresh databases (company with two posted entries; totals verified and trial balance compared to the cent):

| From | Into | Transfer file | Backup |
|---|---|---|---|
| ClientLedger engine fa437d0c | MyBooks d57600c4 | ✅ Simple Mode off | ✅ |
| MyBooks d57600c4 (Simple Mode on) | ClientLedger engine fa437d0c | ❌ ARCHIVE_TOO_NEW (310 > 309) | ❌ ARCHIVE_TOO_NEW |
| MyBooks d57600c4 (Simple Mode on) | ClientLedger on d57600c4 | ✅ arrives off (full company) | ✅ stays on |
| ClientLedger on d57600c4 | MyBooks d57600c4 | ✅ | |

So ClientLedger must move to engine d57600c4 before (or with) the MyBooks release that carries this branch: ClientLedger branch `chore/engine-pin-d57600c4` (pin, contract fixtures regenerated, UPSTREAM rows U-343/U-344/U-346; cl-api spec fixture and company tests pass; its models ignore the new response fields). Today, before either ships, a ClientLedger (309) file already cannot be restored into MyBooks v0.9.246 (304); this branch's release fixes that direction.

## Decisions made during build
| Date | Decision | Source |
|---|---|---|
| 2026-12-14 | Merged `origin/main` into `feat/simple-mode` before discovery (branch was 849 commits behind) | Phase 0 |
| 2026-12-14 | Owner: checks stay allowed in Simple Mode; engine PRs merged by Claude when green; impact endpoint built (U-346) | Owner Q&A |
| 2026-12-14 | C1–C11 settled (table above); MODULE.md D2, D5, D9, D10, D12 and the lists section updated | Owner Q&A |
