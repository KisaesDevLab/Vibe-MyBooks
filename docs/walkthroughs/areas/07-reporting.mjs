// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Reporting menu. Worked task: read last month's Profit and Loss
// and the Balance Sheet at its end, then set a budget for the year and compare
// it with the actuals.
const now = new Date();
const lm = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1));
const iso = (d) => d.toISOString().slice(0, 10);
const lmStart = iso(lm);
const lmEnd = iso(new Date(Date.UTC(lm.getUTCFullYear(), lm.getUTCMonth() + 1, 0)));
const lmName = lm.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
const year = now.getFullYear();
const cents = (n) => Math.round(Number(n) * 100);
const money = (n) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const rowText = async (page, label) => (await page.locator('main tr, main div', { hasText: label }).last().innerText()).replace(/\s+/g, ' ');
const setDates = async (page, c, from, to) => {
  const d = page.locator('main input[type=date]');
  await c.click(d.nth(0)); await d.nth(0).fill(from);
  await c.click(d.nth(1)); await d.nth(1).fill(to);
  await d.nth(1).press('Tab');
  await c.settle();
  await page.waitForTimeout(800);
};

export const area = {
  order: '07',
  slug: 'reporting',
  title: 'Reporting',
  menu: 'Reporting',
  start: '/',
  intro: `The Reporting menu turns the books into statements and plans. Reports holds the standard reports, from the Profit and Loss to the General Ledger. Budgets and Budget versus Actuals plan the year and track it. Report Builder and the trial balance reports are for accounting firms. We read ${lmName}'s results, then set a budget for ${year} and compare it with what happened.`,
  steps: [
    {
      title: 'The Reports page',
      say: 'Open Reports. The reports are grouped: financial statements, receivables, sales, expenses, payables, banking, tax, budgets, and general reports such as the General Ledger and Trial Balance. Report Packs at the top bundle several reports into one PDF you can regenerate each month.',
      run: async (page, c) => {
        await c.click(c.side('Reports'));
        await c.settle();
      },
      check: async (page, c) => {
        const t = await page.locator('main').innerText();
        for (const r of ['Profit and Loss', 'Balance Sheet', 'Cash Flow Statement', 'General Ledger', 'Trial Balance']) c.expect(t.includes(r), `Reports lists ${r}`);
      },
    },
    {
      title: 'Profit and Loss',
      say: `Click Profit and Loss. Quick buttons pick this month, quarter, or year, or enter your own dates; here, ${lmName}. You can switch between accrual and cash basis, compare with an earlier period, and filter by tag. Revenue comes first, then expenses, then net income.`,
      run: async (page, c) => {
        await c.click(page.locator('main').getByRole('button', { name: 'Profit and Loss', exact: true }));
        await c.settle();
        await setDates(page, c, lmStart, lmEnd);
      },
      check: async (page, c) => {
        const { body } = await c.api(`/reports/profit-loss?start_date=${lmStart}&end_date=${lmEnd}`);
        c.pl = body;
        const t = await page.locator('main').innerText();
        c.expect(t.includes(money(body.netIncome)), `page shows net income ${money(body.netIncome)}`);
        c.expect(t.includes(money(body.totalRevenue)), `page shows total revenue ${money(body.totalRevenue)}`);
        c.expect(!body.revenue.some((r) => /refund|discount/i.test(r.name)), 'no sales posted to Refunds & Discounts');
      },
    },
    {
      title: 'Drill into an amount',
      say: 'Every amount is a link. Click the rent figure to see the entries behind it, then come back to the report.',
      run: async (page, c) => {
        const rent = c.pl?.expenses.find((r) => /rent/i.test(r.name));
        const btn = page.locator('main').getByRole('button', { name: money(rent?.amount ?? 2500), exact: true }).first();
        await c.click(btn);
        await c.settle();
        await page.waitForTimeout(1200);
      },
      check: async (page, c) => {
        c.expect(!/profit-loss$/.test(new URL(page.url()).pathname) || (await page.locator('.fixed').count()) > 0, `drill-down opened (${page.url()})`);
      },
    },
    {
      title: 'Balance Sheet',
      say: `Back on Reports, open the Balance Sheet, dated the last day of ${lmName}. Assets are listed first, then liabilities and equity; net income for the year appears in equity until the year is closed. The two sides must be equal.`,
      run: async (page, c) => {
        await c.go('/reports');
        await c.settle();
        await c.click(page.locator('main').getByRole('button', { name: 'Balance Sheet', exact: true }));
        await c.settle();
        const d = page.locator('main input[type=date]');
        await c.click(d.last()); await d.last().fill(lmEnd); await d.last().press('Tab');
        await c.settle();
        await page.waitForTimeout(800);
      },
      check: async (page, c) => {
        const { body } = await c.api(`/reports/balance-sheet?as_of_date=${lmEnd}`);
        c.expect(cents(body.totalAssets) === cents(body.totalLiabilitiesAndEquity), `balance sheet balances (${body.totalAssets} vs ${body.totalLiabilitiesAndEquity})`);
        c.expect(body.liabilities.every((l) => Number(l.balance ?? l.amount ?? 0) >= 0), 'liabilities show as positive amounts');
        const t = await page.locator('main').innerText();
        c.expect(t.includes(money(body.totalAssets)), `page shows total assets ${money(body.totalAssets)}`);
      },
    },
    {
      title: 'Cash Flow Statement',
      say: 'The Cash Flow Statement shows where cash came from and went, in operating, investing, and financing activities. For this year, the net change matches the change in the bank accounts.',
      run: async (page, c) => {
        await c.go('/reports');
        await c.settle();
        await c.click(page.locator('main').getByRole('button', { name: 'Cash Flow Statement', exact: true }));
        await c.settle();
      },
      check: async (page, c) => {
        const t = await page.locator('main').innerText();
        c.expect(/Net Change in Cash/.test(t), 'Cash Flow shows net change');
      },
    },
    {
      title: 'Create a budget',
      say: `Open Budgets and click Create Budget for ${year}. Choose how to start: blank, last year's actuals, or last year plus a growth percentage. We start blank and enter annual amounts: sales of one hundred fifty thousand, rent of thirty thousand, and utilities of three thousand. Each is spread evenly across the months. Click Save.`,
      run: async (page, c) => {
        await c.click(c.side('Budgets'));
        await c.settle();
        await c.click(page.getByRole('button', { name: /Create Budget/ }));
        await c.settle();
        await c.click(page.getByRole('button', { name: /Start Blank/ }));
        await page.waitForTimeout(600);
        for (const [acct, v] of [['40100', '150000'], ['61900', '30000'], ['62600', '3000']]) {
          const cell = page.locator('tr', { hasText: acct }).locator('input').first();
          await c.click(cell);
          await cell.fill('');
          await cell.pressSequentially(v, { delay: 55 });
          await cell.press('Tab');
        }
        await c.click(page.getByRole('button', { name: 'Save', exact: true }));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect((await page.locator('main').innerText()).includes('Budget saved'), 'budget saved message');
        const { body } = await c.api('/budgets');
        const b = (body.budgets ?? []).find((x) => Number(x.fiscalYear) === year);
        c.expect(!!b, `a ${year} budget exists`);
        c.budgetId = b?.id;
      },
    },
    {
      title: 'Budget vs. Actuals',
      say: 'Open Budget versus Actuals. Revenue comes first, then expenses, each with its own total, and net income at the bottom. Each month shows the actual with the budget under it, in red when it is worse than plan. Click any amount to see its entries.',
      run: async (page, c) => {
        await c.click(c.side('Budget vs. Actuals'));
        await c.settle();
        await page.waitForTimeout(800);
      },
      check: async (page, c) => {
        const rent = await rowText(page, 'Rent or Lease');
        c.expect(rent.includes('of $2,500.00') && rent.includes('$30,000.00'), `rent row shows the monthly and yearly budget (${rent.slice(0, 120)})`);
        const sales = await rowText(page, '40100');
        c.expect(sales.includes('of $12,500.00') && sales.includes('$150,000.00'), 'sales row shows the budget');
        const t = await page.locator('main').innerText();
        for (const s of ['Total Revenue', 'Total Expenses', 'Net Income']) c.expect(t.includes(s), `shows ${s}`);
        c.expect(!/\$-\d/.test(t), 'negatives read -$, not $-');
      },
    },
    {
      title: 'Totals and net income',
      say: 'Scroll down and to the right. Each section has its own total, and net income is revenue less expenses, for each month and for the year. Variance is positive when the result is better than plan: more revenue, or less spending.',
      run: async (page, c) => {
        const net = page.locator('main tr', { hasText: 'Net Income' }).last();
        await net.scrollIntoViewIfNeeded();
        await page.waitForTimeout(900);
        const box = page.locator('main .overflow-x-auto').first();
        for (let i = 1; i <= 6; i++) {
          await box.evaluate((el, f) => { el.scrollLeft = (el.scrollWidth - el.clientWidth) * f; }, i / 6);
          await page.waitForTimeout(150);
        }
      },
      check: async (page, c) => {
        const net = (await page.locator('main tr', { hasText: 'Net Income' }).last().innerText()).replace(/\s+/g, ' ');
        // Year budget: 150,000 sales less 30,000 rent and 3,000 utilities.
        c.expect(net.includes('$117,000.00'), `net income budget for the year is $117,000.00 (${net.slice(-80)})`);
      },
    },
    {
      title: 'Report Builder and TB Reports',
      say: 'Report Builder composes key figures, charts, and summaries into advisory packets for a client. TB Reports holds the trial balance family used at year end: the workpaper, leadsheets, tax-basis reports, and adjusting entry listings. Both are for accounting firms; the next chapters cover Practice and the Trial Balance.',
      run: async (page, c) => {
        await c.click(c.side('Report Builder'));
        await c.settle();
        await page.waitForTimeout(1200);
        await c.click(c.side('TB Reports'));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect((await page.locator('main').innerText()).includes('Trial Balance Workpaper'), 'TB workpaper shows');
      },
    },
  ],
};
