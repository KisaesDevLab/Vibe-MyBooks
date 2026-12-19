// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
// @vitest-environment jsdom

// Leak test for screen share and Live Help. The real recorder (recorder.ts)
// runs over a page seeded with known sensitive values, in the places MyBooks
// shows them, and then over changes to those places. Not one seeded value may
// appear in anything the recorder hands to the socket.

import { describe, it, expect, afterEach } from 'vitest';
import { startRecorder, type RecorderHandle } from './recorder';

const SSN = '123-45-6789';
const EIN = '12-3456789';
const CARD = '4111 1111 1111 1111';
const CARD_BARE = '4111111111111111';
const ROUTING = '021000021';
const ACCOUNT = '987654321012';
const TYPED = 'S3cret-typed-value';
const SEEDED = [SSN, EIN, CARD, CARD_BARE, ROUTING, ACCOUNT, TYPED];

/** A page like MyBooks' contact, bank and payroll screens, values in place. */
function seedPage(): void {
  document.body.innerHTML = `
    <main>
      <h1>Vendor: Harbor Supply</h1>
      <p>Tax ID ${EIN}. Owner SSN ${SSN}.</p>
      <table><tbody>
        <tr><td>Card on file</td><td>${CARD}</td></tr>
        <tr><td>Routing</td><td>${ROUTING}</td></tr>
        <tr><td>Account</td><td data-share-mask>${ACCOUNT}</td></tr>
        <tr><td>Account (class)</td><td class="rr-mask">${ACCOUNT}</td></tr>
      </tbody></table>
      <form>
        <input id="typeless" value="${SSN}">
        <input id="text" type="text" value="${ACCOUNT}">
        <input id="num" type="number" value="${ROUTING}">
        <input id="pw" type="password" value="${TYPED}">
        <textarea id="memo">${CARD}</textarea>
        <select id="acct"><option value="a">${ACCOUNT}</option><option value="b" selected>Checking ${ROUTING}</option></select>
      </form>
      <div id="late"></div>
    </main>`;
}

let handle: RecorderHandle | null = null;
afterEach(() => {
  handle?.stop();
  handle = null;
  document.body.innerHTML = '';
});

async function record(): Promise<{ stream: () => string }> {
  const batches: unknown[] = [];
  handle = await startRecorder({ onBatch: (b) => batches.push(...b), bufferedAmount: () => 0 });
  return { stream: () => JSON.stringify(batches) };
}

const settle = () => new Promise((r) => setTimeout(r, 400));

function expectNoLeak(stream: string): void {
  for (const v of SEEDED) expect(stream, `leaked ${v}`).not.toContain(v);
}

describe('screen share leak test', () => {
  it('leaks nothing from the first snapshot', async () => {
    seedPage();
    const r = await record();
    await settle();
    expect(r.stream().length).toBeGreaterThan(1000);
    expectNoLeak(r.stream());
  });

  it('leaks nothing typed after the snapshot, in any kind of field', async () => {
    seedPage();
    const r = await record();
    for (const id of ['typeless', 'text', 'num', 'pw', 'memo']) {
      const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement;
      el.value = id === 'num' ? ROUTING : TYPED;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const sel = document.getElementById('acct') as HTMLSelectElement;
    sel.value = 'a';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expectNoLeak(r.stream());
  });

  it('leaks nothing added or changed on the page later', async () => {
    seedPage();
    const r = await record();
    const late = document.getElementById('late')!;
    late.innerHTML = `<p>New contact SSN ${SSN}, EIN ${EIN}</p><span data-share-mask>${ACCOUNT}</span><input value="${TYPED}">`;
    const input = document.getElementById('typeless') as HTMLInputElement;
    input.setAttribute('value', TYPED);
    document.querySelector('h1')!.textContent = `Card ${CARD}`;
    await settle();
    expectNoLeak(r.stream());
  });

  it('leaks nothing from attribute text (title, aria-label, placeholder, alt, data-*)', async () => {
    document.body.innerHTML = `
      <main>
        <span title="SSN ${SSN}">Owner</span>
        <span data-share-mask class="font-mono"><button aria-label="Copy account ${ACCOUNT}" title="${ACCOUNT}">Copy</button></span>
        <input placeholder="e.g. ${EIN}">
        <img alt="Card ${CARD}" src="">
        <div data-routing="${ROUTING}">Bank</div>
        <a href="/contacts?ssn=${SSN}">Contact</a>
        <div id="later"></div>
      </main>`;
    const r = await record();
    document.getElementById('later')!.setAttribute('title', `Card ${CARD}`);
    const late = document.createElement('span');
    late.setAttribute('aria-label', `EIN ${EIN}`);
    document.getElementById('later')!.appendChild(late);
    await settle();
    expectNoLeak(r.stream());
    // A masked element keeps its class, so the viewer's layout holds.
    expect(r.stream()).toContain('font-mono');
  });
});
