# MyBooks Live Help plan

Owner decisions 2026-12-18. Working copy of the "MyBooks Live Help plan" doc,
updated as the build settles details.

## Summary

A user of a client company clicks **Get help** during the firm's help hours,
and any firm staff member can join from a new **Firm → Help** page to see that
user's MyBooks screen live, view-only, with sensitive values hidden in the
user's browser. It replaces MyBooks' **Share screen** button, which made the
user start a share, read out a code and approve each viewer.

The pattern is Vibe Portal's Live Help (Addendum 07), shown to staff in
Firm → Help the way Portal shows its staff Live Help page. Underneath, it keeps
MyBooks' screen-share engine: the rrweb DOM capture, the WebSocket relay over
Redis, masking, the append-only audit and the kill switch. Nothing is recorded;
each request writes a row to the firm's Help log, kept 1 year.

## Decisions

| Topic | Decision |
| --- | --- |
| Client consent | Clicking Get help is the consent. Firm staff join from the queue without a per-viewer Approve; the client sees who joined and can end at any time. |
| Who can help | firm_admin and firm_staff of the firm that manages the client company. firm_readonly sees the queue and log but cannot join. |
| Staff alerts | In MyBooks only: Firm → Help queue, a sidebar badge and a browser notification while MyBooks is open. No Vibe Notes. |
| When offered | The firm's help hours: a weekly schedule plus closed dates, in the firm's time zone. The button is hidden outside them. |
| Existing Share screen | Replaced by Get help. The code-and-approve share flow is removed. |
| Company with no firm | No screen sharing. |
| Who can ask | Every user of the client company. Members of the answering firm never see Get help. |
| Viewers | One staff member takes the session; they may invite one colleague, and the client is told. |
| No answer in time | Re-alert at 3 minutes, expire at 10. The client sees the firm's phone and email and can leave a callback note (500 characters), which waits in Firm → Help until marked done. |
| Turning it on | A firm admin turns Help on and sets hours in Firm → Help → Settings. |
| Capture library | rrweb 1.1.3 → 2.4.0, with a leak test. |
| Pointer | The staff pointer stays. |
| Viewer | Hide details (remembered in the browser) and Full screen (the browser's own; Esc leaves; fitted to the height below the bar; up to 2× in full screen), as in Portal 0.5.43. |
| Not included | Join by code and a phone-sized viewer. |
| Log retention | 1 year (help_requests). The share audit keeps its existing 3 years. |

## Where the code lives

- **Engine** (`engine/`, kisaes-gl-engine): data, services, routes, sweeper, tests.
  Engine pull requests may land per phase: nothing shows until a firm admin turns Help on.
- **MyBooks** (`packages/web`): rrweb 2, masking fix, Firm → Help, Get help, removal of
  Share screen. One branch, merged once with owner approval, because the merge publishes
  the `latest` image.

## Data (migration 0313, additive)

| Table | Purpose |
| --- | --- |
| `firm_help_settings` (new) | One row per firm: enabled, time_zone, weekly_hours (jsonb), closed_dates (date[]), contact_phone, contact_email, updated_by, updated_at. |
| `help_requests` (new) | The queue and the log: firm, company, requester, status (waiting, active, ended, expired, cancelled), share_session_id, page_path (route pattern only), re-alert, answered by/at, colleague, ended at/reason, callback note/at, callback done by/at. One open request per user (partial unique index). |
| `share_sessions.origin` | 'share' or 'help'. |
| `share_session_participants.approved_via` | 'client' or 'help_request'. |

Only help_requests points at share_sessions. Both new tables are server-feature
tables in the tenant-portability plan, keyed by firm, outside tenant export.

## API

Client (`/api/v1/help`, any signed-in user of the company; refused to MCP agents):

- `GET /state`: show Get help or not, the firm's name and contact, this user's latest request.
- `POST /requests` `{pagePath}`: refused with no active firm, Help off or closed, a request
  already open, or when the user belongs to the answering firm. Rate limited 10 an hour.
- `POST /requests/:id/stop` (cancel while waiting, end while active), `/ticket` (the
  sharer's socket ticket), `/callback` `{note}` (only after expiry, once).

Firm (`/api/v1/firms/:firmId/help`, firm members; joining needs firm_admin or firm_staff):

- `GET /settings`, `PUT /settings` (firm admin).
- `GET /queue`, `GET /waiting` (the badge), `GET /log` (paged, with total), `GET /log.csv`.
- `POST /requests/:id/join`: row lock, so two staff clicking at once get one winner;
  re-checks the company still belongs to the firm; adds the joiner as an approved
  participant with approved_via = help_request.
- `POST /requests/:id/ticket` (helper and colleague only), `GET /colleagues`,
  `POST /requests/:id/invite` `{userId}` (helper only, one colleague, firm admin or staff),
  `POST /requests/:id/end` (helper ends; colleague leaves), `POST /requests/:id/callback-done`.

Sweeper (the existing share sweeper, 15 s, under the scheduler lock): re-alert at 3 min,
expire at 10 min, close requests whose share session ended (idle, time limit, kill
switch), delete closed requests after 365 days.

## Server switch

`SHARE_ENABLED` unset now means **on when REDIS_URL is set** (off without Redis, and the
desktop app keeps setting it false). An install that sets `SHARE_ENABLED=false` keeps Help
off for every firm. `SHARE_SCOPE=tenant` also turns Help off, since firm staff view from
their own company. The database kill switch still ends everything.

## Capture and masking

- `@rrweb/record` / `@rrweb/replay` 2.4.0 with `maskAllInputs` on.
- **Leak found and fixed (Phase 0).** The leak test showed that both rrweb 1.1.3 (today's
  Share screen) and 2.x ran MyBooks' text masking only inside elements already marked for
  masking, so SSN, EIN, card and routing numbers in plain page text reached viewers, marked
  cells kept bare account numbers, and native select options were sent in clear. Text
  masking now runs on every text node: bullets inside marked elements and selects, pattern
  redaction everywhere else. Only installs that turned `SHARE_ENABLED` on were exposed.
- **Attributes (Phase 5).** rrweb 2.4 sends attribute values as they are and has no hook
  for them, so title, aria-label, placeholder, alt, data-* and links leaked too. The
  recorder now cleans every event before it is sent (`maskEventAttributes`): readable
  attributes follow the text rule (bullets inside masked elements, pattern redaction
  elsewhere), other attributes are pattern-redacted, and a masked element keeps its class.
- Tests: the jsdom leak test (`leak.test.ts`) and the browser test
  `e2e/tests-share/live-help.spec.ts`, which checks every frame staff receive and the
  rendered replay for the seeded SSN, EIN, card, routing and account numbers, typed text,
  select options and attributes.

## Phases

0. **rrweb 2 and the leak test** (MyBooks web). Done on the branch: jsdom leak test passes.
1. **Data and Firm → Help settings** (engine): migration, schemas, hours check (time zones,
   daylight saving, closed dates), settings routes.
2. **Request API and sweeper** (engine), with tests for isolation, no firm, outside hours,
   two staff joining at once, firm_readonly refused, a firm member asking refused.
3. **Firm → Help view** (web): Queue, Log with CSV, Settings, sidebar badge, browser
   notifications, viewer with Hide details and Full screen.
4. **Client Get help** (web): header button, dialogs, banner, expiry and callback; Share
   screen, join-by-code and the per-user and per-company share settings removed. Admin →
   Screen share keeps only the kill switch. `.env.example` and `docs/screen-share.md` updated.
5. **QA and release**: two-browser walk (request, join, pointer, invite, stop, expiry with
   callback, outside hours, Help off), Playwright leak test against the built image, engine
   pin, release notes, owner approval of the merge.

## Risks

| Risk | Mitigation |
| --- | --- |
| No per-viewer approval: a stolen firm-staff login could watch a client who asks for help during hours. | Only a waiting request can be joined, only by its own firm's admin or staff. The client sees the name and can Stop. Every join is audited; the kill switch stays. |
| Browser notifications reach staff only while MyBooks is open. | Accepted; the 3-minute re-alert and the callback catch misses. |
| Companies with no firm lose screen sharing. | Accepted by decision; release notes say so. |
| The page path could reveal what the client was looking at. | Only the route pattern is stored; a query string or record id is refused. |
| ClientLedger and older archives | New tables are server-feature tables outside tenant export. |

## Changes made during the build (2026-12-18)

From the code review and the browser test:

- **Opt-outs kept.** A company's "Allow Get help" switch and the per-user switch in
  Settings → Screen Sharing still apply; Admin → Screen share keeps the kill switch,
  which now ends live sessions before it turns sharing off.
- **Old code flow removed (owner, 2026-12-19).** Join codes, approve/deny, eject, extend,
  the capabilities probe and their routes are gone from the engine and the web app; Live
  Help creates and joins every session.
- **Joining** runs in one transaction with a row lock, checks real firm_admin or
  firm_staff membership (a super admin who is not in the firm cannot join), and refuses a
  session that has already ended. Two staff joining at once: one gets in, the other is told.
- **The client's browser** opens its connection only after someone joins, and only in one
  tab (the others follow it); a dropped connection has 20 seconds to come back before the
  session ends. It sends only after the server has accepted its ticket, and sends the
  whole page each time it connects; the staff viewer asks again until the page arrives.
- **Hours** may close at 24:00; impossible closed dates are refused; the log's date filter
  uses the firm's time zone.
- **The client sees staff names only**, never their email.
- **Re-alert** raises the badge and a browser notification for staff.
- **The log purge** runs even where screen sharing is off.

