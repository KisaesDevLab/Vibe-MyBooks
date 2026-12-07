// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Firm (the CPA firm that manages client books).
// Worked task: write a client rule, promote it to a firm-wide Global rule,
// and see it under Firm → Rules.
const tab = (page, name) => page.locator('main').getByRole('link', { name, exact: true });
const mainText = async (page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
const RULE = 'City Power → Utilities';

export const area = {
  order: '11',
  slug: 'firm',
  title: 'Firm',
  menu: 'Firm',
  start: '/',
  intro: 'The Firm menu is for an accounting firm that keeps books for several clients. A firm has its own staff, the clients it manages, and rules it applies across those clients. Here the firm is Rivera & Lane CPAs, and Demo Bookkeeping Co is one of its clients.',
  steps: [
    {
      title: 'Your firms',
      say: 'Open Firms. Each card is a firm you belong to. Click Rivera and Lane CPAs.',
      run: async (page, c) => {
        await c.click(c.side('Firms'));
        await c.settle();
        await page.waitForTimeout(800);
        await c.click(page.locator('main').getByRole('link', { name: /Rivera & Lane CPAs/ }));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(/\/firm\/[0-9a-f-]{36}\/staff$/.test(page.url()), `staff page (${page.url()})`);
      },
    },
    {
      title: 'Staff',
      say: 'Staff lists the firm\'s people and their firm role. A Firm admin runs the firm and sees every client it manages. Staff work the clients they are assigned and write firm rules. Read-only members see the firm rules only. Tenant access chooses which clients a staff member works, and Access rights fine-tunes what they may do.',
      run: async (page, c) => {
        await page.waitForTimeout(1500);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(t.includes('Firm admin') && !/firm_staff|tenant_firm/.test(t), 'roles named for people');
      },
    },
    {
      title: 'Invite staff',
      say: 'Invite staff adds a colleague by email, with a role. The colleague must already have a Vibe MyBooks account. We have no colleague in this demo, so we will cancel.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: /Invite staff/ }));
        await page.waitForTimeout(1500);
      },
      check: async (page, c) => {
        const t = (await page.getByRole('dialog').last().innerText()).replace(/\s+/g, ' ');
        c.expect(t.includes('Vibe MyBooks account') && !/firm_|tenant_firm/.test(t), 'invite dialog in plain words');
      },
    },
    {
      title: 'Managed clients',
      say: 'Managed tenants lists the clients the firm keeps books for. Assign tenant brings in a company you own or already work on. When a client invites you as their accountant, they send an eight-character code; you enter it under Firm, Join a client.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Cancel' }));
        await page.waitForTimeout(400);
        await c.click(tab(page, 'Managed tenants'));
        await c.settle();
        await page.waitForTimeout(1000);
        await c.click(page.getByRole('button', { name: /Assign tenant/ }));
        await page.waitForTimeout(1500);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/Demo Bookkeeping Co demo-walk/.test(t), 'client listed');
        c.expect(!/tenant_firm|global_firm/.test(t), 'tiers named for people');
        c.expect(await page.getByRole('dialog', { name: 'Assign tenant' }).count() === 1, 'assign dialog');
      },
    },
    {
      title: 'Write a firm rule',
      say: 'Rules come in three tiers: Mine, for you on one client; Firm, for all firm staff on one client; and Global, for every client the firm manages. Open Practice, Rules, and click New rule. Choose Firm, name it City Power to Utilities, set the condition to descriptor contains CITY POWER, and the action to set the account Utilities.',
      run: async (page, c) => {
        await c.click(page.getByRole('dialog', { name: 'Assign tenant' }).getByRole('button', { name: 'Cancel' }));
        await page.waitForTimeout(400);
        await c.click(c.side('Rules'));
        await c.settle();
        await c.click(page.locator('main').getByRole('button', { name: 'New rule' }));
        await page.waitForTimeout(800);
        const d = page.getByRole('dialog').last();
        await c.click(d.getByText('Firm', { exact: true }));
        await c.type(d.getByPlaceholder('e.g. Amazon → Office Supplies'), RULE);
        await c.type(d.locator('input[type=text]').nth(1), 'CITY POWER');
        const acct = d.getByPlaceholder('Search accounts...');
        await c.click(acct);
        await acct.pressSequentially('Utilities', { delay: 60 });
        await page.waitForTimeout(700);
        await page.keyboard.press('Enter');
        await page.waitForTimeout(1500);
      },
    },
    {
      title: 'Promote to Global',
      say: 'Click Create rule; the rule is listed with the Firm tier. Promote moves it up a tier, here to Global. Each client has its own chart of accounts, so at another client the account is matched by a mapping you choose in Client Rules Overview, or by its standard tag. The dialog warns that Utilities has no tag: the rule uses it here as is, and at other clients it sets it only once mapped.',
      run: async (page, c) => {
        await c.click(page.getByRole('dialog').last().getByRole('button', { name: 'Create rule' }));
        await c.settle();
        await page.waitForTimeout(1200);
        c.expect(new RegExp(`${RULE} Firm Active`).test(await mainText(page)), 'firm rule listed');
        const r = (await c.api('/practice/conditional-rules')).body ?? {};
        const rule = (r.rules ?? []).find((x) => x.name === RULE);
        c.expect(rule && rule.scope === 'tenant_firm', `stored as a firm rule (${rule?.scope})`);
        await c.click(page.getByRole('button', { name: `Promote ${RULE}` }));
        await page.waitForTimeout(800);
        await page.getByRole('dialog').last().getByTestId('untagged-targets').scrollIntoViewIfNeeded();
        await page.waitForTimeout(1500);
      },
      check: async (page, c) => {
        const t = await page.getByTestId('untagged-targets').innerText();
        c.expect(t.includes('Utilities has no standard tag'), 'warning names Utilities');
      },
    },
    {
      title: 'Firm rules',
      say: 'Tick the box and click Promote to Global. Back under Firm, the Rules tab lists the firm\'s Global rules, applied to every client it manages. A client that needs a variation can fork a Global rule for its own books.',
      run: async (page, c) => {
        const d = page.getByRole('dialog').last();
        await c.click(d.getByRole('checkbox'));
        await c.click(d.getByRole('button', { name: 'Promote to Global' }));
        await c.settle();
        await page.waitForTimeout(800);
        await c.click(c.side('Firms'));
        await c.settle();
        await c.click(page.locator('main').getByRole('link', { name: /Rivera & Lane CPAs/ }));
        await c.settle();
        await c.click(tab(page, 'Rules'));
        await c.settle();
        await page.waitForTimeout(1000);
      },
      check: async (page, c) => {
        const r = (await c.api('/practice/conditional-rules')).body ?? {};
        const rule = (r.rules ?? []).find((x) => x.name === RULE);
        c.expect(rule && rule.scope === 'global_firm', `now global (${rule?.scope})`);
        c.expect((await mainText(page)).includes(RULE), 'global rule on the firm page');
      },
    },
    {
      title: 'Firm settings',
      say: 'Settings holds firm-wide connections, both off until a firm admin turns them on: Tax1099 e-filing, which files the 1099s of every client the firm manages, and Vibe Practice Management, which lets the firm\'s client portal show these books to clients.',
      run: async (page, c) => {
        await c.click(tab(page, 'Settings'));
        await c.settle();
        await page.waitForTimeout(1500);
        await page.locator('main').getByText('Vibe Practice Management').first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(1200);
      },
      check: async (page, c) => {
        c.expect((await mainText(page)).includes('Tax1099'), 'settings shown');
      },
    },
    {
      title: 'Join a client',
      say: 'Join a client is where a firm member enters the code from a client\'s invitation. The client sends it from Settings, Team, Invite your accountant; the code is good for fourteen days, and accepting links the client\'s books to your firm.',
      run: async (page, c) => {
        await c.click(c.side('Join a client'));
        await c.settle();
        await page.waitForTimeout(1500);
      },
      check: async (page, c) => {
        c.expect(await page.getByLabel('Invitation code').count() === 1, 'code field');
      },
    },
  ],
};
