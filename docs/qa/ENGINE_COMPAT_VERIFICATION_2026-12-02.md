# Engine compatibility release: verification results (2026-12-02)

What was tested, on what, and what was not. This goes with the PRs into
`release/engine-compat` and the engine PRs listed below.

## What was combined

A local integration build, not pushed:

- **Engine**: engine `main` 9f049120 with all seven engine PRs merged
  (#100, #19, #17, #20, #21, #134, #135). They merge without conflicts and
  the regenerated `openapi.json` matches the merged one.
- **MyBooks**: `release/engine-compat` (6833dfa1) with nine web PRs merged
  (#242, #241, #244, #245, #246, #257, #258, #259, #260; #261 came later and
  was verified on its own, see below),
  with the `engine` submodule pointed at the combined engine above and the
  lockfile regenerated with npm 11.19.1 (`uuid` present).

## Results

| Check | Result |
|---|---|
| Web `tsc -b`, worker `tsc --noEmit` against the combined engine | pass |
| Web vitest, full suite (213 files, 1,219 tests) | pass |
| `any:check`, licence headers | pass |
| Engine `tsc`, `openapi:check`, `any:check` on each engine branch | pass |
| Engine tests touched by #134/#135 (130 + 80 tests) | pass; full suite runs in engine CI |
| Web/worker API calls matched against the combined engine's spec | no new mismatches (the 9 unmatched are the same against the released engine: matcher artefacts for dynamic paths) |
| API image built from the combined code; carries version and engine commit (env and label) | pass |
| `scripts/boot-check.sh`: API answers `/health`, worker stays up 30 s | pass |
| Upgrade rehearsal: database created by the released **v0.9.244** API image, then the new image | pass: migrations 292 -> 301 applied at boot |
| After the upgrade: the v0.9.244 owner signs in; an old entry reads back; trial balance renders | pass |
| After the upgrade: an entry v0.9.244 posted at 10.005 saves with amounts unchanged, refuses a different sub-cent amount, and duplicates | pass |
| Staff in server mode (#134), on the upgraded stack: a bookkeeper undoes a reconciliation and changes the closing date with the password; a read-only user gets 403 on both; a bookkeeper cannot replace the closing password | pass (10 checks) |
| `/health` with the worker running | `ok`, worker heartbeat counted (degraded until the worker's first heartbeat, as designed) |

### Scripted smoke on the upgraded stack (25 checks, all pass)

- new 10.005 line refused with `AMOUNT_SUBCENT`; whole-cent entry posts
- stored 10.0050 entry: memo edit with amounts unchanged saves; changed sub-cent amount refused; duplicates; stored lines stay 10.0050
- credit card reconciliation: printed 100.00 stored as -100.0000; editing with the printed figure keeps the sign
- bank reconciliation: Finish refused at a 0.004 difference, completes at exactly zero
- closing date password and closing date set by the owner; Undo in the closed period answers 423 with `closingPasswordRequired`; a wrong password is 403 `CLOSING_PASSWORD_INVALID`; the right one succeeds
- Sales Tax Liability answers the `agencies` shape the web now renders; Taxable Sales Summary answers a `data` list
- `GET /recurring/attention` lists skipped entries
- ledger invariants on the smoke data: every transaction balances; `accounts.balance` equals the journal sum

## Not run here (say so plainly)

- **Playwright (`e2e/`)** was not run locally. In CI the e2e job was failing on
  every PR because `ubuntu-latest` moved to 26.04 with no Chromium build for
  this Playwright release; #261 pins the runner to 24.04.
- **Staff import commit** after #134 is covered by the engine tests only (the
  staff checks above cover reconciliation Undo and the closing date).
- **Web screens in a browser**: the prompts, notices and report columns are
  covered by component tests; nobody has clicked through them against the stack.
- **Rule split notice, match by journal line, percentage-split migration, import
  running message, Sales Tax consolidated scope**: covered by the engine and web
  tests in their PRs, not by the smoke script.
- **The pin itself**: the engine PRs are not merged yet, so the real pin commit
  does not exist. After they merge, the pin PR repeats the type-check, the
  endpoint match, the lockfile check and the boot check against that commit.

## Sub-cent bills (decided 2026-12-02)

Paying a bill whose stored balance has a fraction of a cent (e.g. 100.005): in
server mode a whole-cent payment that leaves less than a cent writes that
remainder off to the bill discount account and the bill closes; the bank line
stays whole cents (engine #135). Pay Bills pre-fills the whole-cent part and
says so (#263). Covered by engine tests (pay, refuse without a discount account,
void restores, desktop unchanged) and web tests; not part of the smoke run above.
