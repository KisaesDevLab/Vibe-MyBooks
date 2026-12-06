// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Trial Balance menu (the firm's year-end workpapers). Worked
// tasks: set the return form, map accounts to tax lines, post an adjusting
// entry and see it in the workpaper, seed leadsheets, check M-1/M-2 and the
// export validation.
const now = new Date();
const lmEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 0));
const lmEndIso = lmEnd.toISOString().slice(0, 10);
const lmName = lmEnd.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
const mainText = async (page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
const row = (page, name) => page.locator('main tr', { hasText: name }).first();
const cells = async (page, name) => (await row(page, name).innerText()).replace(/\s+/g, ' ');

export const area = {
  order: '09',
  slug: 'trial-balance',
  title: 'Trial Balance',
  menu: 'Trial Balance',
  start: '/',
  intro: 'The Trial Balance menu is where an accountant takes the books to a tax return: a working trial balance with adjusting entries, tax-line mapping, leadsheets, financial statements, the M-1 and M-2, and exports for tax software. It is a firm feature; an administrator turns it on. We set this client up as a sole proprietor, map its accounts, and post an adjusting entry.',
  steps: [
    {
      title: 'TB Settings: the return form',
      say: 'Start in TB Settings. The return form decides which tax lines you can map to. This client is a sole proprietor, so choose 1040 with a Business activity, which is Schedule C, and click Save.',
      run: async (page, c) => {
        await c.click(c.side('TB Settings'));
        await c.settle();
        await page.locator('main select').first().selectOption({ label: '1040' });
        await page.waitForTimeout(600);
        await c.click(page.locator('main').getByRole('button', { name: 'Save', exact: true }).first());
        await c.settle();
      },
      check: async (page, c) => {
        const r = await c.api('/tb/tax-codes/available');
        c.expect(r.status === 200 && r.body?.returnForm === '1040', `profile saved as 1040 (${r.status} ${r.body?.returnForm})`);
      },
    },
    {
      title: 'Tax Mapping',
      say: 'Tax Mapping lists every account with its balance. Pick a tax line for each one: type a few words and choose. Advertising goes to Schedule C line 8, Professional Services to line 17, legal and professional fees, and Rent to line 20b. Auto-assign can suggest the rest when AI is turned on.',
      run: async (page, c) => {
        await c.click(c.side('Tax Mapping'));
        await c.settle();
        await page.waitForTimeout(800);
        for (const [acct, q] of [['Advertising', 'Advertising'], ['Professional Services', 'Legal and prof'], ['Rent or Lease', 'Rental - other']]) {
          await c.pick(row(page, acct).locator('input').first(), q);
          await c.settle();
          await page.waitForTimeout(500);
        }
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/3 of 16 accounts mapped/.test(t), `three mapped (${(t.match(/\d+ of \d+ accounts mapped/) ?? [''])[0]})`);
        c.expect((await row(page, 'Rent or Lease').locator('input').first().inputValue()).startsWith('880'), 'rent on 880');
        c.expect(!/No tax codes are loaded|set the return form/.test(t), 'no codes notice');
      },
    },
    {
      title: 'The trial balance workpaper',
      say: 'Trial Balance is the working trial balance for the year: the unadjusted balances from the books, adjusting entries, the adjusted balance, then tax-only adjustments and the tax column. Click an amount to see the entries behind it. The triangle button lists what still needs attention, such as accounts without a tax line.',
      run: async (page, c) => {
        await c.click(c.side('Trial Balance'));
        await c.settle();
        await page.waitForTimeout(800);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/TOTALS 236,666\.58 236,666\.58/.test(t), 'unadjusted totals balance');
        c.expect((await cells(page, 'Cash')).includes('Asset'), 'category spelled out');
      },
    },
    {
      title: 'Post an adjusting entry',
      say: `Consulting fees of twelve hundred dollars were coded to Office. Open Adjusting Entries and click New AJE. Date it ${lmName} ${lmEnd.getUTCDate()}, add a memo, debit Professional Services and credit Office for 1,200. The totals must match before Post AJE turns on. The entry posts to the books as AJE 1, and the client sees it read-only.`,
      run: async (page, c) => {
        await c.click(c.side('Adjusting Entries'));
        await c.settle();
        await c.click(page.getByRole('button', { name: /New AJE/ }).first());
        await c.settle();
        await page.locator('main input[type=date]').first().fill(lmEndIso);
        await c.type(page.locator('main input').nth(1), 'Reclassify consulting fees coded to Office');
        await c.pick(page.getByPlaceholder('Search accounts...').nth(0), 'Professional');
        await c.pick(page.getByPlaceholder('Search accounts...').nth(1), 'Office');
        await c.type(page.locator('main input').nth(4), '1200');
        await c.type(page.locator('main input').nth(9), '1200');
        await page.keyboard.press('Tab');
        await page.waitForTimeout(800);
        await c.click(page.getByRole('button', { name: 'Post AJE' }));
        await c.settle();
        await page.waitForTimeout(800);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/AJE-001 posted/.test(t), 'AJE-001 posted');
        c.expect(/Totals \$1,200\.00 \$1,200\.00/.test(t), 'balanced lines');
      },
    },
    {
      title: 'The AJE in the workpaper',
      say: 'Back on the trial balance, the entry shows in the AJE column: Office drops to 3,322.12 and Professional Services rises to 5,400. The adjusted totals still balance, and net income does not change, because this was a reclassification.',
      run: async (page, c) => {
        await c.click(c.side('Trial Balance'));
        await c.settle();
        await row(page, 'Professional Services').scrollIntoViewIfNeeded();
        await page.waitForTimeout(800);
      },
      check: async (page, c) => {
        c.expect(/1,200\.00 3,322\.12/.test(await cells(page, 'Office')), 'Office adjusted 3,322.12');
        c.expect(/1,200\.00 — 5,400\.00/.test(await cells(page, 'Professional Services')), 'Professional Services adjusted 5,400.00');
        const t = await mainText(page);
        c.expect(/\(37,920\.29\)/.test(t), 'net loss unchanged');
        const pl = await c.api(`/reports/profit-loss?start_date=${now.getFullYear()}-01-01&end_date=${now.getFullYear()}-12-31`);
        c.expect(pl.status === 200, `P&L reads (${pl.status})`);
      },
    },
    {
      title: 'Leadsheets',
      say: 'Leadsheets group accounts the way a file is reviewed: cash, receivables, payables, equity, income and expenses. Click Seed default leadsheets to create the standard set; accounts join their group automatically. Each leadsheet carries tickmarks, notes, and sign-offs for this period end, and a sign-off is flagged if the books change later.',
      run: async (page, c) => {
        await c.click(c.side('Leadsheets'));
        await c.settle();
        await c.click(page.getByRole('button', { name: /Seed default leadsheets/ }));
        await c.settle();
        await page.waitForTimeout(1200);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(!/No groupings yet/.test(t), 'leadsheets seeded');
      },
    },
    {
      title: 'Financial Statements and Tax Adjustments',
      say: 'Financial Statements builds report-ready statements on the leadsheets: balance sheet, income statement, equity, cash flows, and schedules, from the built-in layout or a firm template. Tax Adjustments holds tax-only entries, such as the nondeductible half of meals. They change the tax column and the M-1, never the books.',
      run: async (page, c) => {
        await c.click(c.side('Financial Statements'));
        await c.settle();
        await page.waitForTimeout(1500);
        await c.click(c.side('Tax Adjustments'));
        await c.settle();
      },
    },
    {
      title: 'Schedule M-1 and M-2',
      say: 'Schedule M-1 reconciles book income to tax income from the workpaper; with no tax adjustments they match. The M-2 rolls equity forward: beginning equity plus income, less distributions, and checks the result against the general ledger. Here it ties.',
      run: async (page, c) => {
        await c.click(c.side('Schedule M-1 / M-2'));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect((await mainText(page)).includes('Rollforward ties to the general ledger'), 'M-2 ties');
      },
    },
    {
      title: 'TB Reports',
      say: 'TB Reports prints the workpaper set: the five-column trial balance, grouped and leadsheet views, the AJE listing, a letter to the bookkeeper listing the entries to record, flux analysis, and the M-1 and M-2. Each downloads as CSV or PDF, and Report Packs can bundle them.',
      run: async (page, c) => {
        await c.click(c.side('TB Reports'));
        await c.settle();
        await page.waitForTimeout(1000);
      },
    },
    {
      title: 'Tax Exports',
      say: 'Tax Exports sends the tax-basis balances to UltraTax CS, Lacerte, CCH Axcess, GoSystem, or a generic Excel file. Validation runs first: the trial balance must balance and every account needs a tax line. Here it lists the accounts still unmapped, so the next step is to finish Tax Mapping.',
      run: async (page, c) => {
        await c.click(c.side('Tax Exports'));
        await c.settle();
        await page.waitForTimeout(1000);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/Balance status ✓ Balanced/.test(t), 'balanced');
        c.expect(/Unmapped accounts Cash/.test(t), 'lists unmapped accounts');
      },
    },
  ],
};
