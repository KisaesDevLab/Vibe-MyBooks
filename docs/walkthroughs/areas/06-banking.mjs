// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Banking menu. Worked task: import November's bank statement
// (made-up CSV), match what is already in the books, categorize the rest,
// then reconcile Cash for November.
const bal = async (c) => {
  const { body } = await c.api('/accounts?limit=500');
  const a = body.data ?? body.accounts;
  const get = (n) => Number(a.find((x) => x.accountNumber === n).balance);
  return { cash: get('10100'), fees: get('60300'), meals: get('61500') };
};
const cents = (n) => Math.round(n * 100);
const row = (page, text) => page.locator('main tbody tr', { hasText: text });
const matchTo = async (page, c, itemText, candidateText) => {
  await c.click(row(page, itemText).getByRole('button', { name: /^Match/ }));
  const modal = page.locator('.fixed', { hasText: 'Match to Existing Transaction' }).last();
  await modal.waitFor();
  const pick = candidateText ? modal.locator('tr', { hasText: candidateText }) : modal.locator('tbody tr').first();
  await c.click(pick.getByRole('button', { name: 'Match' }));
  await c.settle();
};
const categorize = async (page, c, itemRow, account) => {
  await c.click(itemRow.getByTitle('Click to set the category'));
  await page.keyboard.type(account, { delay: 55 });
  await page.waitForTimeout(600);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  await c.click(itemRow.getByRole('button', { name: 'Approve' }));
  await c.settle();
};

export const area = {
  order: '06',
  slug: 'banking',
  title: 'Banking',
  menu: 'Banking',
  start: '/',
  intro: 'The Banking menu brings your bank activity in and checks it against the books. Bank lines arrive in the Bank Feed, from a bank connection or a file you download from your bank. You match each line to an entry already in the books, or categorize it to post a new one, and then reconcile to the statement. We import November, work the feed, and reconcile Cash.',
  steps: [
    {
      title: 'Bank Connections',
      say: 'Open Banking. Connect Bank links an account through Plaid, so new lines arrive by themselves; an administrator sets Plaid up first. Without a connection, download a file from your bank and use Import File.',
      run: async (page, c) => {
        c.before = await bal(c);
        await c.click(c.side('Banking').first());
        await c.settle();
      },
    },
    {
      title: 'Import a bank file',
      say: 'Click Import File, choose the bank account, and pick the file: a CSV, OFX, or QFX download. For a CSV, check that the date, description, and amount columns are the right ones, and say how the file writes money out: negative for most banks. The preview marks each line In or Out, so a payment or fee should read Out.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Import File' }));
        await c.pick(page.locator('.fixed').getByPlaceholder('Search accounts...'), 'Cash');
        await page.locator('.fixed input[type=file]').setInputFiles('files/bank-statement-2026-11.csv');
        await page.waitForTimeout(800);
      },
      check: async (page, c) => {
        const sel = await page.locator('.fixed select').evaluateAll((xs) => xs.map((x) => x.options[x.selectedIndex].text));
        c.expect(sel.join(' | ') === 'Column 1 — Date | Column 2 — Description | Column 3 — Amount', `columns picked by header (${sel.join(' | ')})`);
      },
    },
    {
      title: 'The Bank Feed',
      say: 'Click Import. The Bank Feed lists each line with the bank\'s description, a cleaned-up name, and the amount: money out in red. Where an entry with the same amount is already in the books, the line offers Match.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Import', exact: true }));
        await page.waitForURL(/banking\/feed/);
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(await page.locator('main tbody tr').count() === 9, 'nine bank lines in the feed');
        c.expect((await row(page, 'MONTHLY SERVICE FEE').innerText()).includes('-$15.00'), 'a withdrawal shows as money out');
      },
    },
    {
      title: 'Match to the books',
      say: 'The rent was entered when it was paid, so click Match and choose that entry. Matching links the bank line to the entry and posts nothing new. Use Match, not Approve, for anything already in the books, or it is counted twice. We match the insurance, internet, and electricity the same way.',
      run: async (page, c) => {
        await matchTo(page, c, 'DOWNTOWN OFFICE LEASE');
        await matchTo(page, c, 'COMMERCIAL INS');
        await matchTo(page, c, 'LAKESIDE TELECOM');
        await matchTo(page, c, 'CITY POWER');
      },
    },
    {
      title: 'Pick the right entry',
      say: 'Payroll went out twice in the same amount, so Match lists both payroll entries. Pick the one on the right date: the first half of the month for the line on the sixteenth.',
      run: async (page, c) => {
        await matchTo(page, c, '2026-11-16', '2026-11-15');
        await matchTo(page, c, 'PAYROLL TRANSFER', '2026-11-30');
      },
      check: async (page, c) => {
        c.expect(await page.locator('main tbody tr').count() === 3, 'three lines left after six matches');
        const now = await bal(c);
        c.expect(cents(now.cash) === cents(c.before.cash), `matching posts nothing (Cash ${now.cash})`);
      },
    },
    {
      title: 'Categorize new activity',
      say: 'The bank fee and the coffee are not in the books yet. Click Set category, choose the account, and click Approve: the entry posts from the bank line. Here the fee goes to Bank Charges and Fees, and both coffees to Meals and Entertainment.',
      run: async (page, c) => {
        await categorize(page, c, row(page, 'MONTHLY SERVICE FEE'), 'Bank Charges');
        await categorize(page, c, row(page, 'CORNER BEAN CAFE').first(), 'Meals & Ent');
        await categorize(page, c, row(page, 'CORNER BEAN CAFE').first(), 'Meals & Ent');
      },
      check: async (page, c) => {
        c.expect(await page.getByText('All caught up').count() === 1, 'feed is caught up');
        const now = await bal(c);
        c.expect(cents(c.before.cash - now.cash) === 5715, `Cash down 57.15 (was ${c.before.cash}, now ${now.cash})`);
        c.expect(cents(now.fees - c.before.fees) === 1500, `Bank Charges up 15.00 (now ${now.fees})`);
        c.expect(cents(now.meals - c.before.meals) === 4215, `Meals up 42.15 (now ${now.meals})`);
      },
    },
    {
      title: 'Start the reconciliation',
      say: 'Open Reconcile. Under Start Manually, choose the account and enter the statement date and ending balance from the bank statement. With AI turned on, you can instead upload the statement PDF and the lines are read for you.',
      run: async (page, c) => {
        await c.click(c.side('Reconcile').first());
        await c.settle();
        await c.pick(page.getByPlaceholder('Search accounts...').nth(1), 'Cash');
        await page.locator('#statement-date').fill('2026-11-30');
        await c.type(page.locator('#statement-ending-balance'), '34740.44');
        await page.locator('#statement-ending-balance').press('Tab');
      },
    },
    {
      title: 'Clear what is on the statement',
      say: 'Click Start Reconciliation. The beginning balance carries over from October. Tick every line that appears on the bank statement. The office supplies payment is not on it yet, so it stays unticked as outstanding. When the difference reaches zero, the books agree with the bank.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Start Reconciliation' }));
        await c.settle();
        await c.click(page.locator('main thead input[type=checkbox]').first());
        await page.waitForTimeout(600);
        await c.click(row(page, 'Office supplies').locator('input[type=checkbox]'));
        await page.waitForTimeout(1000);
      },
      check: async (page, c) => {
        const diff = (await page.locator('main').innerText()).match(/DIFFERENCE\s*\n?\s*\$?([\d,.-]+)/i)?.[1];
        c.expect(diff === '0.00', `difference is 0.00 (${diff})`);
      },
    },
    {
      title: 'Complete',
      say: 'Click Complete Reconciliation. The cleared lines are locked to this statement, and the office supplies payment carries forward to December.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Complete Reconciliation' }));
        await c.settle();
      },
    },
    {
      title: 'Reconcile History',
      say: 'Reconcile History lists each completed reconciliation for an account, with its report. The latest one can be undone if a correction is needed.',
      run: async (page, c) => {
        await c.click(c.side('Reconcile History'));
        await c.settle();
        await c.pick(page.getByPlaceholder('Search accounts...').first(), 'Cash');
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(await page.locator('main').getByText('2026-11-30').count() > 0 || await page.locator('main').getByText('11/30/2026').count() > 0, 'November reconciliation listed');
      },
    },
    {
      title: 'Statements and rules',
      say: 'Import Statement and Statement Processing read PDF bank statements with AI, which ships turned off; an administrator turns it on. Rules categorize recurring bank lines for you, such as the monthly fee, so they arrive ready to approve.',
      run: async (page, c) => {
        await c.click(c.side('Rules').first());
        await c.settle();
      },
    },
  ],
};
