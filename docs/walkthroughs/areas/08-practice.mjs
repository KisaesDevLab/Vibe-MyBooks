// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Practice menu (accounting-firm tools). Worked tasks: close last
// month in Close Review (run the checks, resolve a finding, preparer sign-off),
// and map expense accounts in the 1099 Center so payments count.
const now = new Date();
const lm = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1));
const lmName = lm.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
const lmYear = lm.getUTCFullYear();
const mainText = async (page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
const tab = (page, name) => page.locator('main').getByRole('button', { name, exact: true }).first();

export const area = {
  order: '08',
  slug: 'practice',
  title: 'Practice',
  menu: 'Practice',
  start: '/',
  // The client-portal and reminder screens probe optional services.
  intro: `The Practice menu holds the tools an accounting firm uses across its clients: the monthly close, categorization work, rules, receipts, 1099s, and the client portal. These features are for firms; an administrator turns them on. We close ${lmName} for this client and set up its 1099 reporting.`,
  steps: [
    {
      title: 'Close Review',
      say: `Open Close Review. It works one client and one month at a time; the period is ${lmName}. The overview lists the close tasks: reconcile every bank and card account, clear the bank feed, work the review findings, and read the statements. Each task links to the screen that does it and has its own sign-off.`,
      run: async (page, c) => {
        await c.click(c.side('Close Review'));
        await c.settle();
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(t.includes(`${lmName} ${lmYear} close`), `period is ${lmName} ${lmYear}`);
      },
    },
    {
      title: 'Run the review checks',
      say: 'Click Run checks now. The checks look for large or round-dollar amounts, missing payees and attachments, entries on weekends, vendors over the 1099 floor without a W-9, unusual swings in the P&L, and more. Each finding lands on the Review tab.',
      run: async (page, c) => {
        await c.click(page.locator('main').getByRole('button', { name: 'Run checks now' }).first());
        await c.settle();
        await page.waitForTimeout(4000);
        await c.click(tab(page, 'Review'));
        await c.settle();
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/\d+ new findings/.test(t), 'checks ran');
        c.expect(!/journal_entry|bill_payment/.test(t), 'no raw type codes');
        c.expect(/1099 vendors missing a W-9 5(?!\d)/.test(t), `W-9 check uses the year's floor (${(t.match(/1099 vendors missing a W-9 \d+/) ?? [''])[0]})`);
      },
    },
    {
      title: 'Work a finding',
      say: 'Pick a report, here Large transactions, and click a finding. The drawer says why it was flagged, what an experienced reviewer would do, and how this customer or vendor was coded before. Open the transaction to fix it, or add a note and click Resolve; the note stays in the activity trail. Ignore keeps it from coming back.',
      run: async (page, c) => {
        await c.click(page.locator('main').getByText('Large transactions', { exact: true }).first());
        await c.settle();
        await c.click(page.locator('main tbody tr', { hasText: 'Sunrise Consulting' }).first());
        await page.waitForTimeout(1200);
        const note = page.locator('textarea').last();
        await c.type(note, 'Agreed to the signed engagement letter.');
        await c.click(page.getByRole('button', { name: 'Resolve', exact: true }));
        await c.settle();
        await page.waitForTimeout(1500);
        await c.click(page.getByRole('button', { name: 'Close drawer' }));
        await page.waitForTimeout(500);
      },
      check: async (page, c) => {
        const row = (await page.locator('main tbody tr', { hasText: 'Sunrise Consulting' }).count());
        c.expect(row === 0, 'resolved finding leaves the To review list');
      },
    },
    {
      title: 'Preparer sign-off',
      say: 'Back on the overview, the preparer signs off when the month is ready, with an optional note. Open items stay on record. A second person then reviews and signs off to close the month.',
      run: async (page, c) => {
        await c.click(tab(page, 'Overview'));
        await c.settle();
        await c.type(page.getByPlaceholder('Note for the record (optional)'), `${lmName} ready for review.`);
        await c.click(page.getByRole('button', { name: 'Sign off as preparer' }));
        await c.settle();
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/Preparer sign-off.{0,120}(signed|Signed|by )/.test(t) || /Sign off as reviewer/.test(t), `preparer signed (${t.slice(t.indexOf('Preparer sign-off'), t.indexOf('Preparer sign-off') + 160)})`);
      },
    },
    {
      title: 'Uncategorized',
      say: 'Uncategorized gathers everything waiting on a category: bank lines not yet posted, amounts parked in suspense, and answers from the client. Here nothing is waiting.',
      run: async (page, c) => {
        await c.click(c.side('Uncategorized'));
        await c.settle();
      },
    },
    {
      title: 'Rules and Client Rules Overview',
      say: 'Rules categorize bank lines as they arrive: match on payee, amount, or description, then set the account, vendor, tag, or a split. Rules can belong to one client, to the firm, or apply everywhere. Client Rules Overview shows how rules fire across clients.',
      run: async (page, c) => {
        await c.click(c.side('Rules'));
        await c.settle();
        await page.waitForTimeout(1200);
        await c.click(c.side('Client Rules Overview'));
        await c.settle();
      },
    },
    {
      title: 'Receipts Inbox',
      say: 'Receipts Inbox collects receipts you upload or the client sends from the portal. Each is read, matched to its transaction where possible, and waits here for you to attach or dismiss it.',
      run: async (page, c) => {
        await c.click(c.side('Receipts Inbox'));
        await c.settle();
      },
    },
    {
      title: '1099 Center',
      say: 'The 1099 Center tracks vendors you may need to file 1099s for, their W-9s, and what you paid them. Only payments coded to accounts mapped to a 1099 box count, and nothing is mapped yet, so the page says so.',
      run: async (page, c) => {
        await c.click(c.side('1099 Center'));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect((await mainText(page)).includes('No expense accounts are mapped to a 1099 box yet'), 'unmapped notice shows');
      },
    },
    {
      title: 'Map accounts to a 1099 box',
      say: 'Under 1099 account mapping, choose the box, here 1099-NEC box 1 for nonemployee compensation, tick the accounts contractors are paid from: Advertising, Contractors, and Professional Services. Then click Save mapping.',
      run: async (page, c) => {
        const panel = page.locator('#account-mapping');
        await panel.scrollIntoViewIfNeeded();
        for (const name of ['Advertising', 'Contractors', 'Professional Services']) {
          await c.click(panel.getByRole('checkbox', { name: new RegExp(`\\b${name}$`) }));
        }
        await c.click(panel.getByRole('button', { name: 'Save mapping' }));
        await c.settle();
        await page.waitForTimeout(800);
      },
      check: async (page, c) => {
        c.expect((await page.locator('#account-mapping').innerText()).includes('3 of'), 'three accounts mapped');
      },
    },
    {
      title: 'Totals and W-9 requests',
      say: 'The totals update. For payments made from 2026 on, the 1099 floor is two thousand dollars. BrightAds is over it with no W-9, so it is blocked; Crawford Legal is close, so it shows a warning. Request W-9 sends the vendor a secure link to fill it in; Edit records a tax ID or an exclusion, such as a corporation. TechWorks bills go to Office, which is not mapped, so it stays at zero.',
      run: async (page, c) => {
        await page.locator('main').evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
        await page.waitForTimeout(900);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(!t.includes('No expense accounts are mapped'), 'notice gone after mapping');
        const ytd = (await page.locator('main tr', { hasText: 'BrightAds Marketing' }).first().innerText()).replace(/\s+/g, ' ');
        c.expect(/\$[1-9][\d,]*\.\d\d/.test(ytd), `BrightAds has a YTD total (${ytd})`);
        c.expect(/blocked/.test(ytd), 'BrightAds is blocked (over the floor, no W-9)');
        const crawford = (await page.locator('main tr', { hasText: 'Crawford Legal' }).first().innerText());
        c.expect(/warning/.test(crawford), 'Crawford Legal is a warning (near the floor)');
      },
    },
    {
      title: 'Client Portal and Reminders',
      say: 'Client Portal gives the client a login of their own, at no license cost, to answer your questions, upload documents, and read reports you publish. Reminders nudges them about open questions, missing W-9s, and requested documents; email delivery needs the server mail settings.',
      run: async (page, c) => {
        await c.click(c.side('Client Portal'));
        await c.settle();
        await page.waitForTimeout(1200);
        await c.click(c.side('Reminders'));
        await c.settle();
      },
    },
  ],
};
