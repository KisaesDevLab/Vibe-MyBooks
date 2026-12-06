// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Manage (chart of accounts, contacts, tags, attachments,
// settings, help). Worked task: add an expense account and make it a
// vendor's default category.
const mainText = async (page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
const ACCT = 'Software Subscriptions';

export const area = {
  order: '12',
  slug: 'manage',
  title: 'Manage',
  menu: 'Manage',
  start: '/',
  intro: 'Manage holds the lists and settings the rest of the books rely on: the chart of accounts, contacts, tags, the attachment library, company settings, and the knowledge base. We add an account for software subscriptions and make it the default for the software vendor.',
  steps: [
    {
      title: 'Chart of Accounts',
      say: 'Open Chart of Accounts. Each account shows its number, type, detail type and balance. Register opens a balance-sheet account\'s register; Report opens an income or expense account\'s activity. Import, Export, Merge and Bulk Edit work on many accounts at once.',
      run: async (page, c) => {
        await c.click(c.side('Chart of Accounts'));
        await c.settle();
        await page.waitForTimeout(1500);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/10100 Cash Asset Bank/.test(t), 'detail types named');
      },
    },
    {
      title: 'Add an account',
      say: 'Click New Account. Name it Software Subscriptions, number 62650, type Expense. The detail type is optional and groups the account on reports.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'New Account' }));
        await page.waitForTimeout(700);
        await c.type(page.getByLabel('Account Name'), ACCT);
        await c.type(page.getByLabel('Account Number (optional)'), '62650');
        await page.locator('label:has-text("Account Type") ~ select').first().selectOption('expense');
        await page.waitForTimeout(1500);
      },
    },
    {
      title: 'Find it',
      say: 'Click Create. To find an account, type in Search and press Enter. The list keeps your sort and filters while you work.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Create' }));
        await c.settle();
        const r = (await c.api('/accounts?search=Software&limit=20')).body ?? {};
        const a = (r.data ?? []).find((x) => x.name === ACCT);
        c.expect(a && a.accountType === 'expense' && a.accountNumber === '62650', `account stored (${a?.accountType} ${a?.accountNumber})`);
        const s = page.locator('main').getByPlaceholder('Search accounts...');
        await c.type(s, 'Software');
        await s.press('Enter');
        await c.settle();
        await page.waitForTimeout(1200);
      },
      check: async (page, c) => {
        c.expect(/62650 Software Subscriptions Expense/.test(await mainText(page)), 'search finds the account');
      },
    },
    {
      title: 'Contacts',
      say: 'Contacts lists customers and vendors. A vendor\'s default category is the account its bills and expenses start in. Set the category for Cloudbase Software: type Software and press Enter.',
      run: async (page, c) => {
        await c.click(c.side('Contacts'));
        await c.settle();
        await page.waitForTimeout(800);
        const row = page.locator('main tr', { hasText: 'Cloudbase' });
        await c.click(row.getByText('Set category…'));
        await page.waitForTimeout(400);
        const inp = row.getByPlaceholder('Search accounts...');
        await inp.pressSequentially('Software', { delay: 70 });
        await page.waitForTimeout(900);
        await page.keyboard.press('Enter');
        await c.settle();
        await page.waitForTimeout(1000);
      },
      check: async (page, c) => {
        const t = (await page.locator('main tr', { hasText: 'Cloudbase' }).innerText()).replace(/\s+/g, ' ');
        c.expect(t.includes(`62650 · ${ACCT}`), `default category set (${t})`);
      },
    },
    {
      title: 'Tags',
      say: 'Tags label transactions across accounts, for example by location or project, and reports can filter by them. Tag Manager creates tags and groups, and merges duplicates. This company has none yet.',
      run: async (page, c) => {
        await c.click(c.side('Tags'));
        await c.settle();
        await page.waitForTimeout(1500);
      },
    },
    {
      title: 'Attachments',
      say: 'The attachment library holds every receipt and document attached anywhere in the books, searchable by contact, transaction type and date.',
      run: async (page, c) => {
        await c.click(c.side('Attachments'));
        await c.settle();
        await page.waitForTimeout(1500);
      },
    },
    {
      title: 'Settings',
      say: 'Settings holds the company\'s configuration: preferences such as the accounting method and fiscal year, the company profile, invoice template, email, AI processing, report headings, custom detail types, the suspense account, online payments, and the team, where an owner invites their accountant.',
      run: async (page, c) => {
        await c.click(c.side('Settings'));
        await c.settle();
        await page.waitForTimeout(1200);
        await page.mouse.wheel(0, 600);
        await page.waitForTimeout(1500);
      },
      check: async (page, c) => {
        c.expect((await mainText(page)).includes('Company Profile'), 'settings hub');
      },
    },
    {
      title: 'Knowledge Base',
      say: 'The Knowledge Base has step-by-step guides and accounting concepts, starting with setting up a company. That completes the tour of the menu.',
      run: async (page, c) => {
        await c.click(c.side('Knowledge Base'));
        await c.settle();
        await page.waitForTimeout(1500);
      },
      check: async (page, c) => {
        c.expect((await mainText(page)).includes('Getting Started'), 'knowledge base');
      },
    },
  ],
};
