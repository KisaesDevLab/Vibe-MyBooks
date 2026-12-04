// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Checks menu. Worked task: write a check to the phone company,
// queue it, print it, and confirm the print.
const bal = async (c) => {
  const { body } = await c.api('/accounts?limit=500');
  const a = body.data ?? body.accounts;
  const get = (n) => Number(a.find((x) => x.accountNumber === n).balance);
  return { cash: get('10100'), phone: get('62610') };
};
const cents = (n) => Math.round(n * 100);
const findCheck = async (c) => {
  const { body } = await c.api('/checks?limit=50');
  const rows = body.data ?? body.checks ?? [];
  return rows.find((r) => (r.payeeNameOnCheck ?? r.payee_name_on_check) === 'Lakeside Telecom' && Number(r.total ?? r.amount) === 189.45);
};

export const area = {
  order: '05',
  slug: 'checks',
  title: 'Checks',
  menu: 'Checks',
  start: '/',
  intro: 'The Checks menu writes and prints paper checks. You can save a check with a number you write by hand, or queue it and print a batch on check stock. We write a check to the phone company, print it, and check the books.',
  steps: [
    {
      title: 'Write Check',
      say: 'Open Write Check from the Checks menu. Choose the bank account, then the payee. The name on the check and the mailing address fill in from the vendor record, and the amount is written out in words as you type.',
      run: async (page, c) => {
        c.before = await bal(c);
        await c.click(c.side('Write Check'));
        await c.settle();
        await c.pick(page.getByPlaceholder('Search accounts...').first(), 'Cash');
        await c.pick(page.getByPlaceholder('Search contacts...'), 'Lakeside');
        await page.waitForTimeout(800);
        await c.type(page.locator('#amount'), '189.45');
        await page.locator('#amount').press('Tab');
      },
      check: async (page, c) => {
        c.expect((await page.locator('#payee-address').inputValue()).includes('Springfield, IL'), 'mailing address filled from the vendor');
        c.expect(await page.getByText('One Hundred Eighty-Nine and 45/100').count() === 1, 'amount in words');
      },
    },
    {
      title: 'Memo and expense account',
      say: 'The printed memo goes on the check; the internal memo stays in the books. Under Expense Line Items, choose the account the check pays for. One line with no amount takes the whole check; to split a check, add lines that add up to it.',
      run: async (page, c) => {
        await c.type(page.locator('#printed-memo'), 'Account 55-1290, November');
        await c.pick(page.getByPlaceholder('Search accounts...').last(), 'Communications');
      },
    },
    {
      title: 'Save and queue for print',
      say: 'Click Save and Queue for Print. The check is posted now: the bank balance drops and the expense is recorded. It waits in the print queue without a number until it is printed. To record a check you wrote by hand, enter its number and click Save instead.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Save & Queue for Print' }));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(await page.getByRole('alert').count() === 0 || !(await page.getByRole('alert').first().innerText()).includes('expense lines'), 'no line error');
        const now = await bal(c);
        c.expect(cents(c.before.cash - now.cash) === 18945, `Cash down 189.45 (was ${c.before.cash}, now ${now.cash})`);
        c.expect(cents(now.phone - c.before.phone) === 18945, `Telephone expense up 189.45 (was ${c.before.phone}, now ${now.phone})`);
      },
    },
    {
      title: 'Print Checks',
      say: 'Open Print Checks and choose the bank account. The queue lists the checks waiting to print. The starting check number follows the last one printed; match it to the first check in your printer. Choose the format of your check stock: check on top, check in the middle, or a Z fold pressure seal form.',
      run: async (page, c) => {
        await c.click(c.side('Print Checks'));
        await c.settle();
        await c.pick(page.getByPlaceholder('Search accounts...').first(), 'Cash');
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(await page.locator('main tbody tr', { hasText: 'Lakeside Telecom' }).count() === 1, 'the new check is queued');
      },
    },
    {
      title: 'Print',
      say: 'Tick the checks to print and click Print. The checks open as a PDF to send to your printer, and each one gets its number.',
      run: async (page, c) => {
        c.number = await page.locator('#starting-check-number').inputValue();
        await c.click(page.locator('main tbody tr', { hasText: 'Lakeside Telecom' }).locator('input[type=checkbox]'));
        const popup = page.context().waitForEvent('page', { timeout: 8000 }).catch(() => null);
        await c.click(page.getByRole('button', { name: /^Print 1 Check/ }));
        const p = await popup;
        if (p) await p.close().catch(() => {});
        await page.bringToFront();
        await page.getByText('Did the checks print correctly?').waitFor();
      },
      check: async (page, c) => {
        c.expect(await page.getByText(`Check number ${c.number} has been assigned.`).count() === 1, `dialog names check ${c.number}`);
      },
    },
    {
      title: 'Confirm the print',
      say: 'Look at the printed checks, then confirm. If a check jammed or printed wrong, choose No, return to queue: the checks go back in the queue to print again. Print number 10 envelopes prints the payee addresses for window envelopes.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Yes, all printed correctly' }));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(await page.locator('main tbody tr', { hasText: 'Lakeside Telecom' }).count() === 0, 'printed check left the queue');
        const chk = await findCheck(c);
        const num = chk && String(chk.checkNumber ?? chk.check_number);
        c.expect(num === c.number, `check carries number ${c.number} (got ${num})`);
      },
    },
  ],
};
