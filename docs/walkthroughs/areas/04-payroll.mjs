// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Payroll menu. Worked task: import a payroll register (made-up
// generic CSV), map its columns and accounts, post the journal entry.
const bal = async (c) => {
  const { body } = await c.api('/accounts?limit=500');
  const a = body.data ?? body.accounts;
  const get = (n) => Number(a.find((x) => x.accountNumber === n).balance);
  return { cash: get('10100'), liab: get('20400'), wages: get('61770') };
};
const cents = (n) => Math.round(n * 100);

export const area = {
  order: '04',
  slug: 'payroll',
  title: 'Payroll',
  menu: 'Payroll',
  start: '/',
  intro: 'The Payroll menu brings in payroll you run elsewhere. You export the payroll register from your payroll service and import it here; the import turns it into one balanced journal entry per pay date. We import a pay run for three employees and check the books.',
  steps: [
    {
      title: 'Import Payroll',
      say: 'Open Import Payroll from the Payroll menu. Below the upload area are guides for common payroll services, with the report to export from each. Any service works: for an export that does not match a guide, choose Generic, Manual Mapping as the template.',
      run: async (page, c) => {
        c.before = await bal(c);
        await c.click(c.side('Import Payroll'));
        await c.settle();
        await page.locator('main select').first().selectOption({ label: 'Generic / Manual Mapping' });
        await page.locator('input[type=file]').first().setInputFiles('files/payroll-register-2026-11-30.csv');
      },
    },
    {
      title: 'Map the columns',
      say: 'Click Upload and Analyze. The Map step lists each payroll field, such as employee name, check date, gross pay, each tax, each deduction, and net pay, with the column from your file and its first values. Columns with standard names are matched for you; change any that are wrong, and leave the rest skipped.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Upload & Analyze' }));
        await c.settle();
        c.expect(await page.getByText('Provider: gusto').count() === 0, 'a chosen generic template is not labelled Gusto');
        const roth = page.locator('div', { has: page.getByText('Roth 401(k) (Employee)', { exact: true }) }).locator('select').last();
        c.expect(await roth.inputValue() === '', 'Roth 401(k) is not mapped to the 401(k) column');
      },
    },
    {
      title: 'Validate',
      say: 'Click Apply Mapping and Continue. Each row is checked: required fields, dates, and that gross pay less taxes and deductions equals net pay. Errors must be fixed in the file; warnings let you continue.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Apply Mapping & Continue' }));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(await page.getByText('This file has been imported before').count() === 0, 'no duplicate-file warning on a first import');
      },
    },
    {
      title: 'Preview the journal entry',
      say: 'Click Continue to Preview. The import totals the pay run into one journal entry: wages and employer taxes as expenses, each withholding as a liability, and net pay out of the bank. Here every line is still unmapped, so the note explains that Post is off until each payroll line has an account.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: /Continue/ }).last());
        await c.settle();
        c.expect(await page.getByRole('alert').filter({ hasText: 'no account yet' }).count() === 1, 'unmapped note shown');
      },
    },
    {
      title: 'Payroll Account Mapping',
      say: 'Follow the link to Payroll Account Mapping. You set this up once. Click Auto Map to fill in accounts from your chart: here wages and employer taxes go to Employee Wages and Taxes, every withholding to Payroll Liabilities, and net pay to Cash. Adjust any line, then save.',
      run: async (page, c) => {
        await c.click(page.getByRole('link', { name: 'Payroll Account Mapping' }));
        await c.settle();
        await c.click(page.getByRole('button', { name: 'Auto-Map' }));
        await page.waitForTimeout(800);
        await c.click(page.getByRole('button', { name: 'Save Mappings' }));
        await c.settle();
      },
      check: async (page, c) => {
        const vals = await page.locator('main select').evaluateAll((xs) => xs.map((x) => x.options[x.selectedIndex].text));
        const unmapped = vals.filter((v) => v.includes('Unmapped')).length;
        c.expect(vals.slice(0, 16).filter((v) => v.includes('Unmapped')).length <= 3, `payroll lines mapped (unmapped: ${unmapped} of ${vals.length})`);
      },
    },
    {
      title: 'Resume the import',
      say: 'Open Import History. An import that is not posted yet shows Resume; click it to return to where you left off, and continue to the preview. Every line now has an account and the entry balances.',
      run: async (page, c) => {
        await c.click(c.side('Import History'));
        await c.settle();
        await c.click(page.getByRole('link', { name: 'Resume' }).first());
        await c.settle();
        await c.click(page.getByRole('button', { name: /Continue/ }).last());
        await c.settle();
      },
    },
    {
      title: 'Post',
      say: 'Click Post Journal Entry, then Confirm Post. The entry posts on the pay date. Bank balance drops by net pay, payroll liabilities hold the withholdings and employer taxes until you pay them, and wages and employer taxes show as expenses.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Post Journal Entry' }));
        await c.click(page.getByRole('button', { name: 'Confirm Post' }));
        await c.settle();
      },
      check: async (page, c) => {
        const now = await bal(c);
        c.expect(cents(c.before.cash - now.cash) === 607740, `Cash down 6,077.40 net pay (was ${c.before.cash}, now ${now.cash})`);
        c.expect(cents(c.before.liab - now.liab) === 324240, `Payroll Liabilities up 3,242.40 (stored credit; was ${c.before.liab}, now ${now.liab})`);
        c.expect(cents(now.wages - c.before.wages) === 931980, `wages and employer taxes up 9,319.80 (was ${c.before.wages}, now ${now.wages})`);
      },
    },
    {
      title: 'Import History',
      say: 'Import History lists every payroll import with its pay dates, rows, and status. Open one to see its entry; a posted import can be reversed, which voids its entry so you can import a corrected file.',
      run: async (page, c) => { await c.click(c.side('Import History')); },
    },
  ],
};
