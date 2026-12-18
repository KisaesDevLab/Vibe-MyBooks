// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Signs the demo owner in through the login screen, moves them into the demo
// company, and saves the browser state for the recordings.
//   WALK_EMAIL=... WALK_PASSWORD=... node login.mjs [tenantId]
// The demo sign-in comes from the environment; it is never committed.
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.WALK_BASE ?? 'http://127.0.0.1:5199';
const { WALK_EMAIL, WALK_PASSWORD } = process.env;
if (!WALK_EMAIL || !WALK_PASSWORD) {
  console.error('Set WALK_EMAIL and WALK_PASSWORD to the demo owner sign-in.');
  process.exit(1);
}
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.getByLabel(/email/i).fill(WALK_EMAIL);
await page.getByLabel(/password/i).fill(WALK_PASSWORD);
await page.getByRole('button', { name: /sign in|log in/i }).click();
await page.waitForLoadState('networkidle');
await page.waitForTimeout(1500);

const demoTenant = process.argv[2];
if (demoTenant) {
  const result = await page.evaluate(async (tenantId) => {
    const r = await fetch('/api/v1/auth/switch-tenant', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${localStorage.getItem('accessToken')}` },
      body: JSON.stringify({ tenantId }),
    });
    const j = await r.json();
    const t = j.accessToken ?? j.tokens?.accessToken;
    if (t) localStorage.setItem('accessToken', t);
    return { status: r.status, ok: !!t };
  }, demoTenant);
  console.log('switch-tenant', result);
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
}
await page.screenshot({ path: path.join(HERE, 'login-check.png') });
await context.storageState({ path: path.join(HERE, 'auth-state.json') });
console.log('url', page.url());
await browser.close();
