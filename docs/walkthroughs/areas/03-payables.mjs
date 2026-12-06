// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Payables menu. Worked task: enter a bill, then pay it with Pay Bills.
const bal = async (c) => {
  const { body } = await c.api('/accounts?limit=500');
  const a = body.data ?? body.accounts;
  const ap = a.find((x) => x.systemTag === 'accounts_payable');
  return { ap: Number(ap.balance), cash: Number(a.find((x) => x.accountNumber === '10100').balance) };
};
const cents = (n) => Math.round(n * 100);

export const area = {
  order: '03',
  slug: 'payables',
  title: 'Payables',
  menu: 'Payables',
  start: '/',
  intro: 'The Payables menu covers money you owe: vendor bills, paying them, and credits vendors give you. We enter one bill, pay it, and check the books after each step.',
  steps: [
    {
      title: 'Bills',
      say: 'Open Bills from the Payables menu. Each bill shows the vendor, the vendor\'s invoice number, the dates, the status, and the balance. Filter by status to see what is unpaid, partly paid, or overdue.',
      run: async (page, c) => { c.before = await bal(c); await c.click(c.side('Bills')); },
    },
    {
      title: 'Enter a bill',
      say: 'Click Enter Bill. Choose the vendor and type their invoice number; the due date follows the payment terms. Add a line for each expense account, with an amount and a description.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Enter Bill' }).or(page.getByRole('link', { name: 'Enter Bill' })).first());
        await page.waitForURL('**/bills/new');
        await c.settle();
        await c.pick(page.getByPlaceholder('Search contacts...'), 'Summit');
        await c.type(page.locator('[id="vendor-invoice-#"]'), 'SO-88213');
        await c.pick(page.getByPlaceholder('Search accounts...').first(), 'Office Supplies');
        await c.type(page.locator('main input[type=text]:not([placeholder]):not([id])').first(), '642.18');
        await c.type(page.getByPlaceholder('Description').first(), 'Desk chairs and filing cabinet');
      },
    },
    {
      title: 'Save the bill',
      say: 'Click Create Bill. The bill posts at once: the expense is recorded and Accounts Payable goes up by the total, until you pay it.',
      run: async (page, c) => { await c.click(page.getByRole('button', { name: 'Create Bill' })); await c.settle(); },
      check: async (page, c) => {
        const now = await bal(c);
        c.expect(cents(now.ap - c.before.ap) === -64218, `Accounts Payable up 642.18 (stored credit balance; was ${c.before.ap}, now ${now.ap})`);
        c.expect(cents(now.cash - c.before.cash) === 0, 'Cash unchanged by the bill');
        c.afterBill = now;
      },
    },
    {
      title: 'Bill Capture',
      say: 'Bill Capture reads bills from a scan or a forwarded email and fills in the bill for you to review. It ships turned off; an administrator turns it on, along with an AI provider, before it appears in this menu.',
      run: async (page, c) => { await page.locator('aside').getByRole('link', { name: 'Pay Bills', exact: true }).hover(); },
    },
    {
      title: 'Pay Bills',
      say: 'Open Pay Bills. Choose the account to pay from, the date, and the method: a check to print later, a hand-written check, A C H, card, or cash. Tick the bills to pay. Each payment fills in with the full balance, and you can pay part of a bill instead.',
      run: async (page, c) => {
        await c.click(c.side('Pay Bills'));
        await c.settle();
        await c.pick(page.getByPlaceholder('Search accounts...').first(), 'Cash');
        await page.locator('main select').first().selectOption({ label: 'ACH' });
        await c.click(page.locator('tr', { hasText: 'SO-88213' }).locator('input[type=checkbox]').first());
      },
    },
    {
      title: 'Pay the bill',
      say: 'Click Pay Selected. One payment is made per vendor. The bill is marked paid, Accounts Payable goes down, and the bank balance drops by the payment. Checks set to print later wait under Checks, Print Checks.',
      run: async (page, c) => { await c.click(page.getByRole('button', { name: 'Pay Selected' })); await c.settle(); },
      check: async (page, c) => {
        const now = await bal(c);
        c.expect(cents(now.ap - c.before.ap) === 0, `Accounts Payable back where it started (was ${c.before.ap}, now ${now.ap})`);
        c.expect(cents(c.before.cash - now.cash) === 64218, `Cash down 642.18 (was ${c.before.cash}, now ${now.cash})`);
        const { body } = await c.api('/bills?search=SO-88213');
        const rows = body.data ?? body.bills ?? [];
        c.expect(rows.length === 1 && rows[0].billStatus === 'paid', `bill SO-88213 paid (got ${JSON.stringify(rows.map((r) => r.billStatus))})`);
      },
    },
    {
      title: 'Vendor Credits',
      say: 'Vendor Credits records a credit from a vendor, such as a return or a pricing adjustment. An open credit appears in Pay Bills next to that vendor\'s bills, and applying it reduces what you pay.',
      run: async (page, c) => { await c.click(c.side('Vendor Credits')); },
    },
  ],
};
