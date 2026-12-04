// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Walkthrough: Tax Estimator (owner's quarterly estimates from the books).
// Worked task: create a taxpayer, link this company, enter the year's outside
// wages, withholding and prior-year figures, and read the estimate.
const year = new Date().getFullYear();
const tabs = (page, name) => page.getByRole('navigation', { name: 'Estimator sections' }).getByRole('link', { name, exact: true });
const mainText = async (page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ');

export const area = {
  order: '10',
  slug: 'tax-estimator',
  title: 'Tax Estimator',
  menu: 'Tax Estimator',
  start: '/',
  intro: `The Tax Estimator projects an owner's income tax for the year from the books of the businesses they own, and works out the estimated payments due. It is a firm feature; an administrator turns it on. We set up the owner of this client, Alex Rivera, and run the ${year} estimate.`,
  steps: [
    {
      title: 'Create a taxpayer',
      say: 'Open Taxpayers and click New taxpayer. Enter the name as it should appear, the filing status, here married filing jointly, and the resident state, Ohio. Click Create taxpayer.',
      run: async (page, c) => {
        await c.click(c.side('Taxpayers'));
        await c.settle();
        await c.click(page.getByRole('button', { name: /New taxpayer/ }));
        await page.waitForTimeout(600);
        await c.type(page.locator('#display-name'), 'Alex Rivera');
        await page.locator('#new-tp-filing').selectOption({ label: 'Married filing jointly' });
        await page.locator('#new-tp-state').selectOption({ label: 'Ohio (OH)' });
        await page.waitForTimeout(500);
        await c.click(page.getByRole('button', { name: 'Create taxpayer' }));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(/\/tax-estimator\/taxpayers\/[0-9a-f-]{36}$/.test(page.url()), `taxpayer page (${page.url()})`);
      },
    },
    {
      title: 'Add the person',
      say: 'Each taxpayer has people: the primary taxpayer, a spouse, and dependents. Dependents drive the child and dependent credits. Enter Alex\'s name and date of birth and click Add primary taxpayer. The months below matter only for self-employed health insurance.',
      run: async (page, c) => {
        await c.type(page.getByLabel('Primary taxpayer first name'), 'Alex');
        await c.type(page.getByLabel('Primary taxpayer last name'), 'Rivera');
        await page.getByLabel('Primary taxpayer date of birth').fill('1982-04-15');
        await page.waitForTimeout(400);
        await c.click(page.getByRole('button', { name: 'Add primary taxpayer' }));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(await page.getByRole('button', { name: 'Save primary taxpayer' }).count() === 1, 'person saved');
      },
    },
    {
      title: 'Link the company',
      say: 'Under Entity links, click Link a company. Choose Demo Bookkeeping Co, Alex\'s share of profit and loss, here 100 percent, and the activity type. Click Add link. The estimate now reads this company\'s books as a Schedule C business.',
      run: async (page, c) => {
        await c.click(page.getByRole('button', { name: 'Link a company' }));
        await page.waitForTimeout(500);
        await c.type(page.locator('#company-picker'), 'Demo');
        await page.waitForTimeout(700);
        await c.click(page.getByText('Demo Bookkeeping Co — Demo Bookkeeping Co'));
        await c.type(page.getByLabel('Profit %'), '100');
        await c.type(page.getByLabel('Loss %'), '100');
        await c.click(page.getByRole('button', { name: 'Add link' }));
        await c.settle();
      },
      check: async (page, c) => {
        c.expect(/Demo Bookkeeping Co Primary 100% 100% Active/.test(await mainText(page)), 'link listed');
      },
    },
    {
      title: 'Annual settings',
      say: `Open Annual settings and click Set up ${year}; that creates the Base scenario. Alex also has a job outside the business: enter W-2 wages of 150,000 and federal withholding of 18,000. Add last year's total tax and AGI for the safe harbor, then click Save annual settings. Below, States shows Ohio as the resident state. It is filled in from the taxpayer but not saved yet, so click Save states as well.`,
      run: async (page, c) => {
        await c.click(page.locator('main').getByRole('link', { name: 'Annual settings' }).first());
        await c.settle();
        await c.click(page.getByRole('button', { name: `Set up ${year}` }));
        await c.settle();
        await page.waitForTimeout(800);
        await c.type(page.getByLabel('Alex — W-2 wages (box 1)'), '150000');
        await c.type(page.getByLabel('Federal withholding (annual)'), '18000');
        await c.type(page.getByLabel('Prior-year total tax'), '21400');
        await c.type(page.getByLabel('Prior-year AGI'), '162000');
        await c.click(page.getByRole('button', { name: 'Save annual settings' }));
        await c.settle();
        await page.waitForTimeout(800);
        const note = page.getByText('Not saved yet: click Save states so the estimate uses these state settings.');
        c.expect(await note.count() === 1, 'unsaved state row is flagged');
        await note.scrollIntoViewIfNeeded();
        await page.waitForTimeout(1500);
        await c.click(page.getByRole('button', { name: 'Save states' }));
        await c.settle();
        await page.waitForTimeout(800);
      },
      check: async (page, c) => {
        c.expect((await mainText(page)).includes('Saved'), 'saved');
        c.expect(await page.getByText('Not saved yet:').count() === 0, 'state rows saved');
      },
    },
    {
      title: 'The estimate',
      say: 'The tabs along the top lead back to the estimate: click Summary. Books readiness lists what to tidy first, each item once, with a link: unreconciled accounts, accounts without a tax treatment, and the entity type. The tiles show the projected tax for the year, federal and Ohio, what has been paid and withheld, and the next payment.',
      run: async (page, c) => {
        await c.click(tabs(page, 'Summary'));
        await c.settle();
        await page.waitForTimeout(2500);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/Projected \d{4} total tax \$11,147 Federal \$8,676 · State \$2,471/.test(t), `totals (${(t.match(/Projected \d{4} total tax.{0,60}/) ?? [''])[0]})`);
        const banner = (await page.getByRole('status', { name: 'Books readiness' }).innerText());
        c.expect(banner.split('Entity tax type taken').length - 1 === 1, 'entity type listed once');
        c.expect(!banner.includes('no TB tax-code assignment'), 'unmapped count listed once');
      },
    },
    {
      title: 'How it was computed',
      say: 'The calculation runs from the books to the tax. The business lost about 38,000 so far; projected over the year that is about 41,000, which offsets the wages. Less the standard deduction, taxable income is 76,432, and the federal tax is 8,676. Click Trace on any line to see the figures and rules behind it.',
      run: async (page, c) => {
        const row = page.locator('main').getByText('Taxable income', { exact: true }).first();
        await row.scrollIntoViewIfNeeded();
        await page.waitForTimeout(600);
        await c.click(page.locator('main tr', { hasText: 'Taxable income' }).getByRole('button', { name: 'Trace' }).first());
        await page.waitForTimeout(2000);
      },
      check: async (page, c) => {
        const t = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
        c.expect(/76,432/.test(t), 'taxable income 76,432');
      },
    },
    {
      title: 'Safe harbor and payments',
      say: 'Estimated payments and vouchers compares the safe harbors. Last year\'s AGI was over 150,000, so the prior-year harbor is 110 percent of last year\'s tax. The lower one, 90 percent of this year, is recommended. Withholding already covers it, so no federal estimates are due; Ohio still needs payments. Finalize and issue vouchers saves a snapshot and the vouchers for the client.',
      run: async (page, c) => {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
        await page.locator('main').getByText('Safe harbor', { exact: true }).first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(1200);
      },
      check: async (page, c) => {
        const t = await mainText(page);
        c.expect(/Federal none required/.test(t), 'no federal estimates required');
        c.expect(/110% of prior year/.test(t), 'high-AGI prior-year harbor');
      },
    },
    {
      title: 'Scenarios and Payments',
      say: 'Scenarios clones the Base settings to try a what-if, such as a bonus or a larger retirement contribution, and compares up to three side by side. Payments lists estimates paid: those posted to an estimated-tax account in the books appear on their own, and Add payment records the rest.',
      run: async (page, c) => {
        await page.locator('main').evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
        await page.waitForTimeout(600);
        await c.click(tabs(page, 'Scenarios'));
        await c.settle();
        await page.waitForTimeout(1200);
        await c.click(tabs(page, 'Payments'));
        await c.settle();
      },
    },
  ],
};
