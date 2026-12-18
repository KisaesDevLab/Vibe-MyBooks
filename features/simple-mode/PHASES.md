# PHASES.md — MyBooks Simple Mode

Complete in order. Each phase ends with: passing tests, `tsc --noEmit` clean in every touched workspace, `scripts/check-license-headers.sh`, `scripts/check-any-baseline.sh`, `engine/scripts/check-migration-policy.sh` (for engine migrations) green, a conventional commit on `feat/simple-mode`, and a PROGRESS.md update. MODULE.md is authoritative.

---

## Phase 0 — Discovery
- Repo map in PROGRESS.md: company settings route + page, role model (who is "owner"), `isFirmMember`/`isSuperAdmin` sources client and server, `api-key-auth.ts` caller shape, every route that creates the D9 types, bank-feed match-suggestion service, Reports page registry, dashboard card list, new-company flows.
- Resolve OQ1–OQ4 in MODULE.md.

**Acceptance:** repo map written; open questions answered.

## Phase 1 — Data + shared lists
- Engine U-343 (`companies.simple_mode`) and U-344 (policy middleware) merged in kisaes-gl-engine (shared with ClientLedger ADD-13); bump the engine pin.
- `simpleMode` on company schema/types/DTO.
- `packages/shared/src/simple-mode/` with the four lists and `isSimpleModeRestricted()`; unit tests for the helper (owner, business staff, readonly, firm staff, super admin, API key × on/off).

**Acceptance:** migration applies/reverses cleanly; helper tests pass.

## Phase 2 — Toggle, impact summary, audit
- PATCH company accepts `simpleMode` from owner or firm staff; others 403.
- Turning on sets `accounting_method = 'cash'` in the same transaction (D4). Turning off leaves it.
- `GET /companies/:id/simple-mode/impact` → counts of open invoices, unpaid bills, active items, inventory items with quantity.
- Audit entries for both changes.
- Settings UI: switch + help text + D3 summary dialog before confirming "on".

**Acceptance:** API tests for permission, cash switch, impact counts, audit; UI test for the dialog.

## Phase 3 — API enforcement
- Configure the engine's U-344 policy for MyBooks Online (`exempt = firm_staff, super_admin, api_key`, `edits = block`) → `403 SIMPLE_MODE_RESTRICTED` with a plain message.
- Mount on create/update/delete/void for every D9 type; mount on report endpoints outside `SIMPLE_MODE_REPORTS`. On the shared `/transactions` routes, decide by `txnType` (block `journal_entry`, `cash_sale`, `credit_memo`, `customer_refund`; allow `expense`, `deposit`, `transfer`), see MODULE.md D9.
- Reads stay open.
- Bank feed: skip match suggestions for restricted callers; accept/apply endpoints reject hidden types; rules creating hidden types are skipped with a reason.

**Acceptance:** a table-driven test hits every blocked endpoint as business user (403), firm staff (2xx), API key (2xx), and with Simple Mode off (2xx); and `POST /transactions` as a business user saves an expense, deposit and transfer but refuses a journal entry.

## Phase 4 — Navigation + route guard
- `useSimpleMode()` hook.
- `Sidebar.tsx`: filter items whose `to` is in `SIMPLE_MODE_HIDDEN_ROUTES` when restricted; hide empty groups (Sales, Payables, Payroll disappear; Transactions keeps Registers + Transactions; Checks keeps both).
- New menu uses `SIMPLE_MODE_NEW_MENU` when restricted.
- `SimpleModeGuard` + friendly page (D15).
- Transaction detail: hidden-type records open read-only for restricted users.

**Acceptance:** sidebar/new-menu snapshot tests for restricted vs firm; guard test on each hidden route; detail page read-only test.

## Phase 5 — Reports, dashboard, bank feed UI
- ReportsPage shows only `SIMPLE_MODE_REPORTS` when restricted.
- Dashboard hides A/R/A/P cards (D11).
- Bank feed row actions limited to Expense / Deposit / Transfer / Exclude; no match panel.

**Acceptance:** UI tests for each; manual check in PROGRESS.md.

## Phase 6 — Setup wizard + knowledge base
- D14 question in `FirstRunSetupWizard` and any other new-company flow (OQ3); cash-basis COA template if available (OQ2).
- Knowledge Base article "Simple Mode": what it hides, who can turn it off, what the accountant still sees.

**Acceptance:** wizard test (yes → simple_mode + cash); article renders.

## Phase 7 — QA
Run QA-CHECKLIST below, record results in PROGRESS.md.

### QA-CHECKLIST
- [ ] Owner turns on with open invoices/bills → summary shown, saves, method = cash.
- [ ] Business user sees only D8 screens; every D7 URL shows the friendly page.
- [ ] Business user API calls for D9 types → 403; firm user and API key → success.
- [ ] Existing invoice opens read-only for business user from the register.
- [ ] Bank feed: no match suggestions; can only categorize as Expense/Deposit/Transfer.
- [ ] Reports page lists only D10 reports; direct URL to Balance Sheet → 403/friendly page.
- [ ] Dashboard shows no A/R/A/P cards.
- [ ] Firm staff on same company: everything visible, match suggestions back.
- [ ] Turn off → all screens back, method unchanged, no data changed.
- [ ] Audit log shows both toggles.
- [ ] New company via wizard, "Yes" → Simple Mode on, cash basis.
