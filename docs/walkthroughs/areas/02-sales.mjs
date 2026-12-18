// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Sales menu. Worked task: invoice -> receive payment -> bank deposit.
const bal = async (c) => {
  const { body } = await c.api('/accounts?limit=500');
  const a = body.data ?? body.accounts;
  const get = (n) => Number(a.find((x) => x.accountNumber === n).balance);
  return { ar: get('10200'), clearing: get('10150'), cash: get('10100') };
};
const cents = (n) => Math.round(n * 100);

export const area = {
  order: '02',
  slug: 'sales',
  title: 'Sales',
  menu: 'Sales',
  start: '/',
  intro: 'The Sales menu covers money coming in: invoices, customer payments, bank deposits, daily point of sale totals, and the products and services you sell. We follow one sale from invoice to bank deposit, and check the books at each step.',
  steps: [
    {
      title: 'Invoices',
      say: 'Open Invoices from the Sales menu. Each invoice shows its customer, date, due date, status, total, and balance due. Invoices past their due date are flagged as overdue. Filter by status, customer, tag, or date.',
      run: async (page, c) => { c.before = await bal(c); await c.click(c.side('Invoices')); },
    },
    {
      title: 'Create an invoice',
      say: 'Click New Invoice. Choose the customer; the invoice number, date, and due date fill in from the payment terms. Add a line for each charge, either by income account or by product, with quantity and rate.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'New Invoice' }).or(page.getByRole('link', { name: 'New Invoice' })).first());
        await page.waitForURL('**/invoices/new');
        await c.settle();
        await c.pick(page.getByPlaceholder('Search contacts...'), 'Sunrise');
        await c.pick(page.getByPlaceholder('Search accounts...').first(), 'Service Revenue');
        await c.type(page.getByPlaceholder('Description').first(), 'Website maintenance, December');
        const rate = page.locator('main input[type=text]:not([placeholder]):not([id])').nth(1);
        await c.type(rate, '1250');
        await c.type(page.locator('#memo-to-customer'), 'Thank you for your business.');
      },
    },
    {
      title: 'Save the invoice',
      say: 'Click Create Invoice. The invoice posts at once: Accounts Receivable goes up by the total and the income account is credited. From the invoice page you can print it, email it, or record a payment.',
      run: async (page, c) => { await c.click(page.getByRole('button', { name: 'Create Invoice' })); await c.settle(); },
      check: async (page, c) => {
        const now = await bal(c);
        c.expect(cents(now.ar - c.before.ar) === 125000, `Accounts Receivable up 1,250.00 (was ${c.before.ar}, now ${now.ar})`);
        c.afterInvoice = now;
      },
    },
    {
      title: 'Receive a payment',
      say: 'When the customer pays, open Receive Payment. Choose the customer to see their open invoices. Enter the amount, the date, the payment method, and the check number, and tick the invoice it pays.',
      run: async (page, c) => {
        await c.click(c.side('Receive Payment'));
        await c.settle();
        await c.pick(page.getByPlaceholder('Search contacts...'), 'Sunrise');
        await c.settle();
        await c.type(page.locator('#amount-received'), '1250');
        await c.pick(page.getByPlaceholder('Search accounts...').first(), 'Payments Clearing');
        await page.locator('main select').first().selectOption({ label: 'Check' });
        await c.type(page.locator('[id="ref-#"]'), '4417');
        await c.click(page.locator('tr', { hasText: '$1,250.00' }).locator('input[type=checkbox]').first());
      },
    },
    {
      title: 'Save the payment',
      say: 'Click Save Payment. The invoice is now paid. The money waits in Payments Clearing, a holding account for payments you have received but not yet taken to the bank, so several checks can be deposited together, just as they appear on the bank statement.',
      run: async (page, c) => { await c.click(page.getByRole('button', { name: 'Save Payment' })); await c.settle(); },
      check: async (page, c) => {
        const now = await bal(c);
        c.expect(cents(c.afterInvoice.ar - now.ar) === 125000, `Accounts Receivable down 1,250.00 after the payment (now ${now.ar})`);
        c.expect(cents(now.clearing - c.afterInvoice.clearing) === 125000, `Payments Clearing up 1,250.00 (now ${now.clearing})`);
        c.afterPayment = now;
      },
    },
    {
      title: 'Bank Deposit',
      say: 'Open Bank Deposit to record taking payments to the bank. Choose the bank account, then tick the payments in this deposit. The selected total should match the deposit on your bank statement.',
      run: async (page, c) => {
        await c.click(c.side('Bank Deposit'));
        await c.settle();
        await c.pick(page.getByPlaceholder('Search accounts...').first(), 'Cash');
        await c.type(page.locator('#memo'), 'Deposit of check 4417');
        await c.click(page.locator('tr', { hasText: '$1,250.00' }).locator('input[type=checkbox]').first());
      },
    },
    {
      title: 'Save the deposit',
      say: 'Click Save Deposit. The amount moves from Payments Clearing into the bank account, and this deposit will match the bank feed line when you review it under Banking.',
      run: async (page, c) => { await c.click(page.getByRole('button', { name: 'Save Deposit' })); await c.settle(); },
      check: async (page, c) => {
        const now = await bal(c);
        c.expect(cents(c.afterPayment.clearing - now.clearing) === 125000, `Payments Clearing down 1,250.00 (now ${now.clearing})`);
        c.expect(cents(now.cash - c.before.cash) === 125000, `Cash up 1,250.00 overall (was ${c.before.cash}, now ${now.cash})`);
      },
    },
    {
      title: 'Daily Sales',
      say: 'Daily Sales is for businesses with a cash register or point of sale system. First set up a template that maps each line of your end of day report, such as sales, sales tax, card payments, and cash, to an account. Then enter each day\'s totals, and each day posts one balanced entry.',
      run: async (page, c) => { await c.click(c.side('Daily Sales (POS)')); },
    },
    {
      title: 'Items',
      say: 'Items lists the products and services you sell. An item carries a name, a description, a price, and the income account it posts to, so invoice lines fill in when you pick it. Here we add a monthly maintenance service.',
      run: async (page, c) => {
        await c.click(c.side('Items'));
        await c.settle();
        await c.click(page.getByRole('button', { name: 'New Item' }));
        await c.settle();
        await c.type(page.locator('#name'), 'Website maintenance (monthly)');
        await c.type(page.locator('textarea').first(), 'Updates, backups, and monitoring for one month.');
        await c.type(page.locator('#unit-price'), '1250');
        await c.pick(page.getByPlaceholder('Search accounts...').last(), 'Service Revenue');
      },
    },
    {
      title: 'Save the item',
      say: 'Click Create Item. The item is now available on invoices and cash sales. Choose Item instead of Category on an invoice line to use it.',
      run: async (page, c) => { await c.click(page.getByRole('button', { name: 'Create Item' })); await c.settle(); },
      check: async (page, c) => {
        const { body } = await c.api('/items?search=Website%20maintenance');
        const rows = body.data ?? body.items ?? [];
        c.expect(rows.length === 1 && Number(rows[0].unitPrice) === 1250, `one item at 1,250.00 (got ${JSON.stringify(rows.map((r) => r.unitPrice))})`);
      },
    },
  ],
};
