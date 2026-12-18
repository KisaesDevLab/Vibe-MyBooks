// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Transactions menu.
const cashBalance = async (c) => {
  const { body } = await c.api('/accounts?limit=500');
  return Number((body.data ?? body.accounts).find((x) => x.accountNumber === '10100').balance);
};
export const area = {
  order: '01',
  slug: 'transactions',
  title: 'Transactions',
  menu: 'Transactions',
  start: '/',
  intro: 'The Transactions menu is where day to day bookkeeping happens. In this walkthrough we look at registers, the transaction list, entering an expense, batch entry, journal templates, recurring entries, duplicate review, and bulk import. The company on screen is a fictional demo business.',
  steps: [
    {
      title: 'Registers',
      say: 'Open Registers from the Transactions menu. Every balance sheet account that has a register is listed here, grouped into bank accounts, credit cards, other assets, and liabilities, with its current balance.',
      run: async (page, c) => { await c.click(c.side('Registers')); },
    },
    {
      title: 'Open a register',
      say: 'Click an account to open its register. It opens on the last ninety days; choose All to see everything. The register lists every posting to the account in date order, with a running balance, just like a checkbook. You can add an entry right here, too.',
      run: async (page, c) => { await c.click(page.getByText('Cash', { exact: true }).first()); await c.settle(); await c.click(page.getByRole('button', { name: 'All', exact: true })); },
    },
    {
      title: 'The transaction list',
      say: 'Transactions shows every entry in the company: invoices, expenses, deposits, journal entries, and more. Each row shows the date, type, number, payee or customer, memo, category, tag, amount, and status.',
      run: async (page, c) => { await c.click(c.side('Transactions')); },
    },
    {
      title: 'Search and filter',
      say: 'Use the search box and filters to narrow the list. Here we search for payroll. You can also filter by type, status, account, contact, tag, basis, and date range, and export the result to CSV or PDF.',
      run: async (page, c) => { await c.type(page.getByPlaceholder(/Memo, number, contact/), 'payroll'); await page.waitForTimeout(900); },
    },
    {
      title: 'Start a new transaction',
      say: 'To record something new, click New Transaction in the menu. A list of transaction types opens: expense, bill, deposit, transfer, cash sale, invoice, check, and journal entry.',
      run: async (page, c) => { await c.click(page.locator('aside').getByRole('button', { name: 'New Transaction' })); },
    },
    {
      title: 'Enter an expense',
      say: 'Choose Expense. Pick the vendor, the account the money came from, and a reference number, then add a line for each category the purchase belongs to.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Expense', exact: true }).or(page.getByRole('menuitem', { name: 'Expense', exact: true })).first());
        await page.waitForURL('**/transactions/new/expense');
        c.cashBefore = await cashBalance(c);
        await c.settle();
        await c.pick(page.getByPlaceholder('Search contacts...'), 'Summit');
        await c.pick(page.getByPlaceholder('Search accounts...').first(), 'Cash');
        await c.type(page.locator('#ref-no\\.'), '1042');
        await c.type(page.locator('#memo'), 'Printer paper and toner');
        await c.pick(page.getByPlaceholder('Search accounts...').nth(1), 'Office Supplies');
        await c.type(page.locator('main input[type=text]:not([placeholder]):not([id])').first(), '84.50');
        await c.type(page.getByPlaceholder('Description'), 'Paper and toner');
      },
    },
    {
      title: 'Record it',
      say: 'Check the total, then click Record Expense. The entry posts to the ledger at once: the expense account goes up and the cash account goes down by the same amount. The new expense is now at the top of the transaction list. Attach a receipt in the Attachments section if you have one.',
      run: async (page, c) => { await c.click(page.getByRole('button', { name: 'Record Expense' })); await c.settle();
        const clear = page.getByRole('button', { name: /Clear filters/ });
        if (await clear.isVisible().catch(() => false)) await c.click(clear);
      },
      // The expense posted: one entry, 84.50, cash down by exactly that.
      check: async (page, c) => {
        const after = await cashBalance(c);
        c.expect(Math.round((c.cashBefore - after) * 100) === 8450, `Cash down by 84.50 (before ${c.cashBefore}, after ${after})`);
        const t = await c.api('/transactions?search=Printer%20paper&limit=5');
        const rows = t.body.data ?? t.body.transactions ?? [];
        c.expect(rows.length === 1 && Number(rows[0].total) === 84.5, `one expense of 84.50 (got ${JSON.stringify(rows.map((r) => r.total))})`);
      },
    },
    {
      title: 'Batch Entry',
      say: 'Batch Entry is for keying many entries at once, such as a month of checks. Choose the type and the bank account, fill one row per entry, then click Validate and Save All. You can also load rows from a CSV file and choose which columns to show.',
      run: async (page, c) => { await c.click(c.side('Batch Entry')); },
    },
    {
      title: 'Journal Templates',
      say: 'Journal Templates hold entries you make again and again with different amounts, such as monthly accruals. Pick a template, set the date, fill in this period\'s amounts, and post. Use Manage templates to create or edit them.',
      run: async (page, c) => { await c.click(c.side('Journal Templates')); },
    },
    {
      title: 'Recurring',
      say: 'Recurring lists schedules that post an entry automatically, for example rent each month. Set one up from a transaction\'s detail page. Schedules can be paused, resumed, or archived, and the list shows when each will run next.',
      run: async (page, c) => { await c.click(c.side('Recurring')); },
    },
    {
      title: 'Duplicates',
      say: 'Duplicates finds pairs of entries with the same amount and payee within three days of each other. Choose a date range. For each pair you can merge, which voids one and keeps the other, or mark it as not a duplicate.',
      run: async (page, c) => { await c.click(c.side('Duplicates')); await c.click(page.getByRole('button', { name: 'All time' })); },
    },
    {
      title: 'Bulk Import',
      say: 'Bulk Import brings in data from another system. Choose the source, such as a generic Excel template, QuickBooks Online, or QuickBooks Desktop, then what you are importing: chart of accounts, contacts, an opening trial balance, or general ledger transactions. Upload the file and review the preview before you commit.',
      run: async (page, c) => { await c.click(c.side('Bulk Import')); },
    },
  ],
};
