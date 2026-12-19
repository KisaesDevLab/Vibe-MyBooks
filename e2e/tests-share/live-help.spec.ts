// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
// Live Help E2E (docs/build-plans/live-help-plan.md, Phase 5): a client
// company's user asks the firm for help, a firm staff member joins from
// Firm -> Help, and the mirrored page never carries the seeded sensitive
// values. Three browser contexts: the client, the firm admin and a colleague.
//
// Needs a dev stack with Redis (screen sharing on) and LH_E2E_DB, the API's
// database URL: the firm, its members and the client assignment are seeded
// in SQL, since creating a firm takes a super admin.

import { test, expect, type Page, type BrowserContext, type WebSocket } from '@playwright/test';
import pg from 'pg';

const API = (process.env['SHARE_E2E_API'] || 'http://localhost:3111') + '/api/v1';
const DB = process.env['LH_E2E_DB'] || 'postgresql://kisbooks:kisbooks@localhost:5446/lh_e2e';
const PASSWORD = 'vibe-mybooks-e2e-live-help-passphrase-2026';
const runId = Date.now();

// Values that must never leave the client's browser.
const SSN = '123-45-6789';
const EIN = '12-3456789';
const CARD = '4111 1111 1111 1111';
const ROUTING = '021000021';
const ACCOUNT = '987654321012';
const TYPED = `typed-secret-${runId}`;
const SENSITIVE = [SSN, EIN, CARD, CARD.replace(/ /g, ''), ROUTING, ACCOUNT, TYPED];
const MARKER = `LH-VISIBLE-${runId}`;

interface Actor {
  email: string;
  name: string;
  userId: string;
  tenantId: string;
  token: string;
  context: BrowserContext;
  page: Page;
}

async function api<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
  });
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

async function login(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  // A fresh registration may land on the setup wizard: skip it if shown.
  const shell = page.getByRole('link', { name: 'Go to dashboard' });
  const skip = page.getByRole('button', { name: 'Skip for now' });
  await expect(shell.or(skip)).toBeVisible({ timeout: 30_000 });
  if (await skip.isVisible()) await skip.click();
  await expect(shell).toBeVisible({ timeout: 30_000 });
}

test.describe.serial('Live Help — full flow', () => {
  let client: Actor;
  let admin: Actor;
  let colleague: Actor;
  let firmId = '';
  const db = new pg.Client({ connectionString: DB });
  /** Every WebSocket frame the staff browsers received. */
  const frames: string[] = [];

  const watch = (page: Page) =>
    page.on('websocket', (ws: WebSocket) => {
      ws.on('framereceived', (f) => frames.push(typeof f.payload === 'string' ? f.payload : f.payload.toString('utf8')));
    });

  test.beforeAll(async ({ browser }) => {
    await db.connect();
    const mk = async (label: string, name: string, company: string): Promise<Actor> => {
      const email = `lh-e2e-${label}-${runId}@test.com`;
      await api('/auth/register', { method: 'POST', body: JSON.stringify({ email, password: PASSWORD, displayName: name, companyName: company }) });
      const { rows } = await db.query<{ id: string; tenant_id: string }>('select id, tenant_id from users where email = $1', [email]);
      const context = await browser.newContext();
      const page = await context.newPage();
      await login(page, email);
      const token = (await page.evaluate(() => localStorage.getItem('accessToken'))) ?? '';
      return { email, name, userId: rows[0]!.id, tenantId: rows[0]!.tenant_id, token, context, page };
    };
    client = await mk('client', 'Rosa Client', `Harbor Bakery ${runId}`);
    admin = await mk('admin', 'Dana Admin', `Acme books ${runId}`);
    colleague = await mk('colleague', 'Jo Colleague', `Acme staff ${runId}`);

    const f = await db.query<{ id: string }>(
      'insert into firms (name, slug) values ($1, $2) returning id',
      [`Acme CPA ${runId}`, `acme-${runId}`],
    );
    firmId = f.rows[0]!.id;
    await db.query("insert into firm_users (firm_id, user_id, firm_role) values ($1, $2, 'firm_admin'), ($1, $3, 'firm_staff')", [firmId, admin.userId, colleague.userId]);
    // A new company starts under the server's default firm: move it to ours.
    await db.query('update tenant_firm_assignments set is_active = false where tenant_id = $1 and is_active', [client.tenantId]);
    await db.query('insert into tenant_firm_assignments (tenant_id, firm_id) values ($1, $2)', [client.tenantId, firmId]);
    watch(admin.page);
    watch(colleague.page);
  });

  test.afterAll(async () => {
    await client?.context.close();
    await admin?.context.close();
    await colleague?.context.close();
    await db.end();
  });

  test('a firm admin turns Help on; the client then sees Get help', async () => {
    const a = admin.page;
    await a.goto(`/firm/${firmId}/help?tab=settings`);
    await expect(a.getByText('Offer Get help to our clients')).toBeVisible({ timeout: 20_000 });
    // Open all week so the run does not depend on the time of day.
    const allDay = { open: '00:00', close: '24:00' };
    await api(`/firms/${firmId}/help/settings`, {
      method: 'PUT', token: admin.token,
      body: JSON.stringify({
        enabled: true, timeZone: 'UTC',
        weeklyHours: { sun: allDay, mon: allDay, tue: allDay, wed: allDay, thu: allDay, fri: allDay, sat: allDay },
        closedDates: [], contactPhone: '(555) 010-0100', contactEmail: 'help@example.com',
      }),
    });
    await a.reload();
    await expect(a.getByText('Open now')).toBeVisible({ timeout: 20_000 });

    const c = client.page;
    await c.goto('/');
    await expect(c.getByRole('button', { name: 'Get help' })).toBeVisible({ timeout: 70_000 });
  });

  test('the client asks; staff see it in the queue with a badge', async () => {
    const c = client.page;
    await c.getByRole('button', { name: 'Get help' }).click();
    await expect(c.getByText(/Ask Acme CPA .* for help\?/)).toBeVisible();
    await c.getByRole('button', { name: 'Ask for help' }).click();
    await expect(c.getByText(/Asking Acme CPA/)).toBeVisible({ timeout: 10_000 });

    const a = admin.page;
    await a.goto(`/firm/${firmId}/help`);
    await expect(a.getByText(`Harbor Bakery ${runId}`)).toBeVisible({ timeout: 15_000 });
    await expect(a.getByTestId('firm-help-link')).toContainText('1', { timeout: 20_000 });
  });

  test('staff join; the page mirrors, masked; the client sees who is viewing', async () => {
    const c = client.page;
    // Seed sensitive values on the client's page before anyone joins.
    await c.evaluate(({ marker, ssn, ein, card, routing, account }) => {
      const box = document.createElement('div');
      box.id = 'lh-e2e-seed';
      box.innerHTML = `<p>${marker}</p><p>SSN ${ssn} EIN ${ein}</p><p>Card ${card} routing ${routing}</p>
        <table><tr><td data-share-mask>${account}</td></tr></table>
        <input id="lh-e2e-input" type="text"><select><option>${account}</option></select>
        <span title="SSN ${ssn}" aria-label="EIN ${ein}">Owner</span>
        <input placeholder="Card ${card}"><a href="/contacts?routing=${routing}">Bank</a>
        <span data-share-mask><button aria-label="Copy ${account}" title="${account}">Copy</button></span>`;
      document.querySelector('main')?.prepend(box);
    }, { marker: MARKER, ssn: SSN, ein: EIN, card: CARD, routing: ROUTING, account: ACCOUNT });

    const a = admin.page;
    await a.getByRole('button', { name: 'Join' }).click();
    await expect(a).toHaveURL(/\/help\/session\//);
    await expect(a.getByText('Live', { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(c.getByText(/Dana Admin from Acme CPA .* is viewing your screen/)).toBeVisible({ timeout: 15_000 });

    // The client types a value after the join.
    await c.locator('#lh-e2e-input').fill(TYPED);
    await expect
      .poll(async () => {
        for (const f of a.frames()) {
          const text = await f.evaluate(() => document.body?.innerText ?? '').catch(() => '');
          if (text.includes(MARKER)) return true;
        }
        return false;
      }, { timeout: 20_000, message: 'the replay should show the client page' })
      .toBe(true);
    // Let the typed value's events reach the viewer, then check everything received.
    await a.waitForTimeout(2000);
    const all = frames.join('\n');
    expect(all).toContain(MARKER);
    for (const v of SENSITIVE) expect(all, `leaked ${v}`).not.toContain(v);
    for (const f of a.frames()) {
      const html = await f.evaluate(() => document.documentElement?.outerHTML ?? '').catch(() => '');
      for (const v of SENSITIVE) expect(html, `leaked ${v} in the replay`).not.toContain(v);
    }
  });

  test('the staff pointer shows on the client; Hide details is remembered', async () => {
    const a = admin.page;
    const stage = a.locator('[title="Click to point here for the client"]');
    await stage.click({ position: { x: 40, y: 40 } });
    await expect(client.page.getByText('Dana is pointing here')).toBeVisible({ timeout: 10_000 });

    await a.getByRole('button', { name: 'Hide details' }).click();
    await expect(a.getByRole('button', { name: 'Show details' })).toBeVisible();
    await a.reload();
    await expect(a.getByRole('button', { name: 'Show details' })).toBeVisible({ timeout: 20_000 });
    await a.getByRole('button', { name: 'Show details' }).click();
    await expect(a.getByText('Live', { exact: true })).toBeVisible({ timeout: 30_000 });
  });

  test('the helper invites a colleague, and the client is told', async () => {
    const a = admin.page;
    await a.getByRole('button', { name: 'Invite a colleague' }).click();
    await a.getByLabel('Invite a colleague').selectOption({ label: 'Jo Colleague' });
    await a.getByRole('button', { name: 'Invite', exact: true }).click();
    await expect(client.page.getByText(/with Jo Colleague/)).toBeVisible({ timeout: 15_000 });

    const k = colleague.page;
    await k.goto(`/firm/${firmId}/help`);
    await k.getByRole('link', { name: 'Open' }).click();
    await expect(k.getByText('Live', { exact: true })).toBeVisible({ timeout: 30_000 });
    const all = frames.join('\n');
    for (const v of SENSITIVE) expect(all, `leaked ${v}`).not.toContain(v);
  });

  test('the client stops; both staff see the session end', async () => {
    await client.page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(admin.page.getByText(/session has ended|ended the session/)).toBeVisible({ timeout: 20_000 });
    await expect(colleague.page.getByText(/session has ended|ended the session/)).toBeVisible({ timeout: 20_000 });
    await expect(client.page.getByRole('button', { name: 'Get help' })).toBeVisible({ timeout: 20_000 });
  });

  test('no one joins: the client leaves a callback note; staff mark it done', async () => {
    const c = client.page;
    await c.getByRole('button', { name: 'Get help' }).click();
    await c.getByRole('button', { name: 'Ask for help' }).click();
    await expect(c.getByText(/Asking Acme CPA/)).toBeVisible({ timeout: 10_000 });
    // Age it past the 10 minutes; the sweeper (every 15 s) expires it.
    // Earlier requests move back too, so this one stays the client's newest.
    await db.query("update help_requests set created_at = created_at - interval '1 hour' where requester_user_id = $1 and status <> 'waiting'", [client.userId]);
    await db.query("update help_requests set created_at = now() - interval '11 minutes' where requester_user_id = $1 and status = 'waiting'", [client.userId]);
    await expect(c.getByText(/No one at Acme CPA .* is free right now/)).toBeVisible({ timeout: 90_000 });
    await expect(c.getByText('(555) 010-0100')).toBeVisible();
    await c.getByLabel('Leave a note and they will call you back').fill('Please call me about the bank feed.');
    await c.getByRole('button', { name: 'Send note' }).click();
    await expect(c.getByText(/Your note was sent/)).toBeVisible({ timeout: 10_000 });
    await c.getByRole('button', { name: 'Close' }).click();

    const a = admin.page;
    await a.goto(`/firm/${firmId}/help`);
    await expect(a.getByText('“Please call me about the bank feed.”')).toBeVisible({ timeout: 15_000 });
    await a.getByRole('button', { name: 'Mark done' }).click();
    await expect(a.getByText('No callbacks waiting.')).toBeVisible({ timeout: 10_000 });
  });

  test('the log lists both requests and exports CSV', async () => {
    const a = admin.page;
    await a.goto(`/firm/${firmId}/help?tab=log`);
    await expect(a.getByRole('cell', { name: /^Helped/ })).toBeVisible({ timeout: 15_000 });
    await expect(a.getByRole('cell', { name: 'Dana Admin, Jo Colleague' })).toBeVisible();
    await expect(a.getByRole('cell', { name: /^Missed · called back/ })).toBeVisible();
    const csv = await (await fetch(`${API}/firms/${firmId}/help/log.csv`, { headers: { authorization: `Bearer ${admin.token}` } })).text();
    expect(csv).toContain(`Harbor Bakery ${runId}`);
  });
});
