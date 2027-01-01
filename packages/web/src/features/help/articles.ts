// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

export interface Article {
  id: string;
  title: string;
  category: string;
  summary: string;
  body: string;
}

export const categories = [
  'Getting Started',
  'Transactions',
  'Sales & Invoicing',
  'Banking',
  'Checks',
  'Reports',
  'Trial Balance',
  'Tax Estimator',
  'Client Portal',
  'Settings',
  'Security',
  'AI Processing',
  'API & Integrations',
  'Accounting Concepts',
] as const;

export const articles: Article[] = [
  // ─── Getting Started ──────────────────────────────────────────
  {
    id: 'setup-company',
    title: 'Setting Up Your Company',
    category: 'Getting Started',
    summary: 'How to configure your company profile, logo, and basic settings after registration.',
    body: `
## Setting Up Your Company

After registering your account, your company is created with default settings. Here's how to customize it:

### Company Profile
Navigate to **Settings > Company Profile** to update:
- **Business Name** and **Legal Name**
- **EIN / Tax ID** (used for 1099 reporting)
- **Address, Phone, Email, and Website**
- **Company Logo** — upload a PNG or JPEG image, displayed on invoices

### Preferences
Go to **Settings > Preferences** to configure:
- **Fiscal Year Start** — the month your fiscal year begins (default: January)
- **Accounting Method** — Accrual or Cash basis
- **Default Sales Tax Rate**
- **Currency** — 3-letter code (USD, EUR, GBP, etc.)
- **Category Filter Mode** — choose whether transaction forms show all accounts or only type-relevant ones

### Chart of Accounts
Your company is seeded with a default Chart of Accounts. You can customize it under **Chart of Accounts** in the sidebar:
- Add new accounts as needed
- Edit account names and numbers
- System accounts (marked with a shield icon) cannot be deleted
- To see accounts that were deactivated, set the status filter to **Inactive**. Each inactive row has **Reactivate**. Contacts and Items work the same way

### Next Steps
Once your company is configured, you can start recording transactions, setting up contacts, and creating invoices.
`,
  },
  {
    id: 'understanding-dashboard',
    title: 'Understanding the Dashboard',
    category: 'Getting Started',
    summary: 'A guide to the dashboard widgets and what the key metrics mean.',
    body: `
## Understanding the Dashboard

The Dashboard gives you a quick overview of your company's financial health and one-click access to the screens you use every day.

### Quick Actions
The row of shortcut cards under the page title jumps straight to the most common entry screens: **Enter Expense**, **Write Check**, **Enter Deposit**, **Transfer Funds**, **Enter Bill**, **Pay Bills**, **Print Checks**, **Bank Feed**, **Create Invoice**, and **Receive Payment**. Only shortcuts you have permission to use are shown, so a restricted bookkeeper sees a shorter row.

### Key Metrics
- **Net Income (YTD)** — revenue minus expenses for the year to date (month-to-date shown beneath)
- **Revenue (YTD)** and **Expenses (YTD)** — year-to-date totals with the month-to-date figure beneath
- **Cash Position** — combined balance of all bank accounts, with total credit-card balances beneath

### Revenue vs Expenses
A bar chart comparing monthly revenue and expenses. Use the period picker to show the last 3, 6, 12, or 24 months, or year to date — the choice is remembered on this browser.

### Cash Position
Lists every active bank account and credit card with its current balance. **Click any line to open that account's register**, where you can review and add transactions. Click a row in the register to open that transaction for editing.

### Receivables, Payables, and Action Items
- **Receivables** — outstanding and overdue invoice totals, with a link to the AR Aging report
- **Payables** — total and overdue bills, plus available vendor credits, with a link to the AP Aging report
- **Action Items** — things that need attention: bank-feed items to review, overdue invoices, accounts due for reconciliation, payments waiting to be deposited, checks in the print queue, and bills overdue or due this week. Each row links to the screen where you handle it.

### Alerts
Banners appear at the top when a bank connection needs attention, when unprocessed bank-feed transactions are waiting, or (for firms) when client-portal activity needs a reply. A **Budget Performance** panel appears when the company has an active budget.

### Tips
- The dashboard reflects data for the **active company** shown in the company switcher at the top of the sidebar
- All amounts are in your company's configured currency
- The **Refresh** icon (circular arrows) at the top right of every screen, next to the Dashboard icon, reloads the data on the screen you're looking at. Use it when a change made elsewhere — by another user, in another tab, or by a bank sync — hasn't shown up yet. It keeps your place and anything you've typed, unlike reloading the browser
`,
  },
  {
    id: 'chart-of-accounts',
    title: 'Chart of Accounts Basics',
    category: 'Getting Started',
    summary: 'Learn about account types, how they are organized, and how to add new accounts.',
    body: `
## Chart of Accounts Basics

The Chart of Accounts (COA) is the foundation of your bookkeeping. It lists every account where financial activity is recorded.

### Account Types
Vibe MyBooks uses these standard account types:

| Type | Normal Balance | Examples |
|------|---------------|----------|
| **Asset** | Debit | Cash, Accounts Receivable, Equipment |
| **Liability** | Credit | Accounts Payable, Loans, Credit Cards |
| **Equity** | Credit | Owner's Equity, Retained Earnings |
| **Revenue** | Credit | Sales, Service Revenue, Interest Income |
| **Expense** | Debit | Rent, Utilities, Office Supplies |

### Adding an Account
1. Go to **Chart of Accounts** in the sidebar
2. Click **Add Account**
3. Enter the account number, name, and type
4. Optionally add a description and parent account (for sub-accounts)

### Adding an Account While Entering a Transaction
Accountants working for your firm can add an account without leaving the screen they're on. Type the new name in any account or category dropdown and click **Add "…"** at the bottom of the list. The **Quick Add Account** window opens with the name filled in. Enter an optional account number, pick the detail type, and click **Add Account**. The new account is selected right away. The account type is limited to the kinds of account that field accepts. For example, an expense line only offers Expense.

### System Accounts
Some accounts are created automatically and marked as system accounts. These cannot be deleted or have their type changed because other features depend on them (e.g., Accounts Receivable, Accounts Payable, Retained Earnings).

### Account Numbers
Account numbers help organize your COA. A common numbering scheme:
- **1000-1999** — Assets
- **2000-2999** — Liabilities
- **3000-3999** — Equity
- **4000-4999** — Revenue
- **5000-6999** — Expenses
`,
  },
  {
    id: 'simple-mode',
    title: 'Simple Mode',
    category: 'Getting Started',
    summary: 'A short, cash-basis MyBooks for businesses that only track money coming in and going out.',
    body: `
## Simple Mode

Simple Mode is for businesses that don't send invoices, enter bills or track inventory. Business users see only what they need to record money coming in and going out. Your accountant still sees all of MyBooks.

### What business users see
- **Dashboard** (without the receivables, payables and budget cards)
- **Registers** and the **Transactions** list
- **Expense**, **Deposit**, **Transfer**, **Write Check** and **Print Checks**
- **Banking**: Bank Feed, Import Statement, Statement Processing, Uncategorized, Rules, Reconcile and Reconcile History
- **Reports**: Profit and Loss, Expenses by Category, Revenues by Category, Check Register, General Ledger, Balance Sheet, Trial Balance, Transaction Report and the reconciliation reports
- **Chart of Accounts**, **Contacts**, **Tags**, **Settings** and the **Knowledge Base**

### What is hidden from business users
Invoices, Receive Payment, Bank Deposit, Cash Sale, Daily Sales, Items, Bills, Bill Capture, Pay Bills, Vendor Credits, Journal Entries, Journal Templates, Recurring, Duplicates, Batch Entry, Bulk Import, Payroll, the Attachments page, Budgets and the other reports. In the Bank Feed, business users categorize, transfer or exclude lines but don't match them to existing transactions.

Records you already have are not deleted or changed. Business users can still open them from a register or the Transactions list, but can't edit, void or copy them. Opening a hidden screen directly shows a short note instead.

### Who sees everything
Your accountant (staff of the firm that serves your company) and super admins always see full MyBooks, including matching in the Bank Feed. API keys are not limited. An AI assistant connection has the same limits as the person who set it up.

### Turning it on or off
Anyone who can change company settings can turn it on or off in **Settings > Preferences**, under **Simple Mode**. Before it turns on, MyBooks shows how many open invoices, unpaid bills and items will be hidden from business users.

- Turning it on switches the company to **cash basis**. Your accountant can change the method back later.
- Turning it off brings every screen back. The accounting method stays as it is, and no data changes.

New companies are asked about Simple Mode in the setup wizard ("Do you only track money coming in and going out?").
`,
  },
  {
    id: 'multi-company',
    title: 'Managing Multiple Companies',
    category: 'Getting Started',
    summary: 'How to add and switch between companies under a single login.',
    body: `
## Managing Multiple Companies

Vibe MyBooks supports multiple companies under a single user account — ideal for freelancers with side businesses or CPAs managing clients.

### Adding a Company
1. Click the **company switcher** at the top of the sidebar
2. Choose **New Company** at the bottom of the list. Everyone on your firm's staff and system administrators see it; read-only firm members see it only while they work as accountant or bookkeeper in the open client. The company gets its own books, users and settings. No users are added; invite an owner or bookkeeper from **Settings > Team** after switching to it
3. Enter the business name, entity type, and business type (restaurant, consulting, retail, etc.)
4. The new company is created, and the Chart of Accounts is seeded from the template for that business type (industry revenue and expense accounts included). You can add, rename or deactivate accounts afterward.

### Switching Companies
- Click the **company switcher** dropdown in the sidebar
- Select the company you want to work in
- All data (transactions, contacts, invoices, reports) updates immediately — no re-login needed

### What Each Company Keeps Separate
Each company has its own:
- Transactions, invoices and bills
- Email (SMTP) settings
- Preferences (fiscal year, tax rate, etc.)

The Chart of Accounts, contacts and tags are shared by every company in the same client file. Reports and the transaction, invoice, bill and bank feed lists show only the company you are working in.

### The Clients Screen
If you work across several clients, **View all clients…** at the bottom of the
switcher opens the **Clients** page: every client you have access to in one
sortable table. Click a row to switch into it.

Two columns tell you where the work is without opening each client:

- **Unprocessed bank txns** — bank feed items still waiting on someone. It counts
  untouched items *and* ones with a category staged but not yet approved, which is
  the same set the Bank Feed shows with "Hide processed" turned on — so the number
  matches what you'll see after clicking through. Sort by it to find the biggest
  backlog first.
- **Last bank sync** — when this client's bank connections last synced with Plaid,
  or "No Plaid connection" (clients whose transactions arrive by CSV/OFX import
  have no Plaid connection, so this column stays blank for them). An amber warning triangle means a connection is failing
  or the client needs to re-enter their bank login. Note the time shown is the last
  sync *attempt*: a broken connection can show a recent time even though no
  transactions came in, which is exactly what the warning is telling you. Sort
  ascending to bring the quietest feeds to the top.
`,
  },
  {
    id: 'bulk-import',
    title: 'Bulk Import from Excel or QuickBooks',
    category: 'Getting Started',
    summary: 'Import your chart of accounts, contacts, trial balance, and transactions from Excel templates or another accounting system, and undo an import.',
    body: `
## Bulk Import from Excel or QuickBooks

**Bulk Import** (in the sidebar) migrates data from another system — or from a spreadsheet — in a staged, preview-before-commit flow.

### What You Can Import
- **Chart of Accounts**
- **Contacts** (customers / vendors). For a simple list you can also use **Import** on the **Contacts** page ("Import Contacts from CSV"). It reads quoted values, so a name such as "Smith, John" in quotes stays one field
- **Trial Balance** — posted as a balanced opening journal entry
- **GL Transactions** — historical activity

### Supported Sources
- **Generic (Excel template)** — our own fixed-header .xlsx/.csv templates
- **Accounting Power**, **QuickBooks Online**, and **QuickBooks Desktop** exports

### The Generic Excel Templates
With **Generic** selected, click **Download template** for a ready-to-fill workbook (headers, an example row, and instructions):
- **Transactions are one row each:** Date, Account, Amount, Offset Account, plus optional Description / Name / Reference / Tag
- A **positive Amount debits the Account** and credits the Offset; a **negative Amount** does the reverse
- Account and Offset accept an **account number or account name** (number matched first)
- A name in the **Tag** column is applied to the transaction — the tag is created automatically if it doesn't exist

### How the Import Runs
1. Choose what to import and the source system, then upload your file
2. Review the **validation preview** — row counts, matched accounts, and any problems are shown before anything is written
3. Click **Commit** to post. A success link takes you straight to the transactions that were just imported

### Undoing an Import
A committed import has an **Undo import** button on its page. Only an owner or an accountant sees it. A bookkeeper who has the Bulk Import permission is told to ask one of them.

1. Take a backup first (**Settings > Backup & Restore**)
2. Open the import and click **Undo import**
3. Confirm. The undo permanently removes every entry, contact, item, tag and account the import created. It cannot be reversed
4. The undo runs in the background. The page shows progress and then "Import undone"

An import cannot be undone once something it created has been used, for example reconciled, deposited, paid or edited. The page lists the reasons and nothing is removed. Reverse those items first, or restore the backup you took before the import. An import with entries in a closed period is not undone either.

Imports made by older versions may have no **Undo import** button.
`,
  },

  // ─── Transactions ─────────────────────────────────────────────
  {
    id: 'recording-transactions',
    title: 'Recording Transactions',
    category: 'Transactions',
    summary: 'How to create expenses, deposits, transfers, journal entries, and cash sales.',
    body: `
## Recording Transactions

Vibe MyBooks supports several transaction types. Navigate to **Transactions** and click **New Transaction** to choose one.

### Transaction Types

**Expense**
Record a payment for goods or services. Select the bank/credit card account it was paid from, a vendor (contact), category (expense account), and amount.

**Deposit**
Record money received into a bank account. This could be a customer payment, owner contribution, or other income.

**Transfer**
Move money between two accounts (e.g., checking to savings). Both sides are recorded automatically.

**Journal Entry**
The most flexible type — manually specify debit and credit lines. Used for adjustments, corrections, and complex transactions. Debits must equal credits.

**Cash Sale**
Record an immediate sale with payment received (no invoice). Useful for retail or one-time sales.

### Common Fields
- **Date** — when the transaction occurred
- **Contact** — the vendor or customer (optional)
- **Category** — the account to classify the transaction
- **Memo** — a note for your reference
- **Tags** — optional labels for extra categorization

### Editing & Voiding
- Click any transaction to view its details and journal lines
- Use **Void** to reverse a transaction (creates offsetting entries — the original is never deleted)
`,
  },
  {
    id: 'table-sort-filter',
    title: 'Sorting & Filtering Any Table',
    category: 'Getting Started',
    summary: 'Every list in the app sorts by column, most offer a header filter, and the view is remembered while you work.',
    body: `
## Sorting & Filtering Any Table

Every table view — Transactions, Bank Feed, Contacts, Items, Chart of Accounts, Bills, Invoices, Vendor Credits, Print Checks, statement imports, recurring schedules, receipts, document requests, portal questions, the practice queues, AJEs, daily sales, payroll history, every report, and the admin lists — works the same way.

### Sort
- Click a **column header** to sort by it; click again to reverse. The arrow shows the current direction.
- Lists that page through the server (anything with a **Show** dropdown) sort the **whole** list, not just the page you are on — page 2 continues the order.
- Dates, counts and amounts open **newest / largest first**; names open A–Z.

### Filter from the header
- The small **▾** next to a header opens a filter: choose **Sort A–Z / Z–A** (or Oldest / Newest, Low / High), then tick the values to keep and press **Apply**. A count on the ▾ shows how many values are selected; **Clear** removes the filter.
- Where a toolbar already has a matching dropdown (Status, Type, Customer…), the header filter and the dropdown are the **same** filter: picking one value in the popover selects it in the dropdown, and picking several reads as "All" there.
- Reports recompute their totals over the rows left visible.

### Remembered view
Your sort and filters are kept for the browser tab, so refreshing or coming back to the screen restores them. Changing the sort or a filter always returns you to page 1.
`,
  },
  {
    id: 'typing-math-keyboard-entry',
    title: 'Typing Math in Amount Fields & Keyboard Entry',
    category: 'Getting Started',
    summary: 'Every amount and number field works like a calculator (e.g. 145.15-50), and Enter after picking an account jumps to the amount.',
    body: `
## Typing Math in Amount Fields & Keyboard Entry

### Math in any amount or number field
Every amount field (journal entry debits and credits, expense, check, bill, deposit and transfer amounts, register entries, batch entry, budgets, rates and percentages, quantities…) accepts simple math. Type the expression and press **Enter**, **Tab** or click away — the field shows the result.

- \`145.15-50\` → **95.15**
- \`1200/12\` → **100.00**
- \`(250+75.50)*2\` → **651.00**
- \`200+15%\` → **230.00** and \`200-15%\` → **170.00** (adding or subtracting a percent works like a calculator: 15% *of* 200)
- \`200*15%\` → **30.00** and \`200/50%\` → **400.00** (with \`*\` and \`/\`, and on its own, \`%\` just means "divide by 100": \`15%\` = 0.15)
- \`$1,234.50 + 10\` → **1244.50** (dollar signs and thousands commas are fine; a leading \`=\` is optional)

Operators: \`+\` \`-\` \`*\` (or \`x\`, \`×\`) \`/\` (or \`÷\`), parentheses and \`%\`. While you type, a small **= result** preview appears under the field.

- The "percent of" rule only applies when the percent is the whole amount being added or subtracted: \`200+10*15%\` is 200 + 1.5 = **201.50**, and \`200+(15%)\` is **200.15**.
- Money amounts are rounded to the cent (half a cent rounds up); other fields keep their own precision.
- **Enter** only works out the math — it does not save the form. Press **Enter** again (or your usual save shortcut) once the result is shown. **Escape** discards the expression.
- If the math can't be worked out (for example dividing by zero, or a typo), the field turns red with the reason and nothing is saved from it until you fix it.
- Debit, credit and payment amounts can't go below zero — use the other column instead. Fields that allow negatives (statement balances, budgets, opening balances) accept them.
- Fields that are really numbers-as-labels — years, check and invoice numbers, ports, day of month — don't take math.

### Enter moves to the next field
When you pick an account, payee or other item from a search dropdown with the keyboard (type to search, arrow keys, **Enter**), the cursor moves straight to the next field instead of disappearing:

- **Journal Entry** and **Trial Balance AJE**: Account → that line's **Debit**.
- **Expense**, **Write Check**, **Enter Bill**, **Deposit**: a line's Account → that line's **Amount**.
- **Transfer**: From → To → Amount.
- Register entry and bank-feed rows move to the next field on the row; batch entry keeps its own grid movement.

Picking with the mouse works as before, and **Tab** still moves through every field in order.
`,
  },
  {
    id: 'transactions-list',
    title: 'Finding & Bulk-Editing Transactions',
    category: 'Transactions',
    summary: 'Filter, search, and sort the transactions list, change how many rows are shown, export or print it (CSV / PDF), and edit many transactions at once — including moving them to a different account.',
    body: `
## Finding & Bulk-Editing Transactions

The **Transactions** list is the central view of everything posted to your books.

### Filters, Search & Sorting
- Filter by **Type**, **Status**, **Account**, **Contact**, **Tag**, **Basis**, and a **date range**
- **Search** matches memos, numbers, contacts, and amounts
- Click any **column header** to sort by it (click again to reverse)
- Your filters are remembered per company and encoded in the URL, so the Back button and shared links restore the exact view
- Filtering by an **Account** switches the amount column to **Debit / Credit** register style and shows that account's totals

### Rows Per Page
Use the **Show** dropdown next to the pager to display **50, 100, 250, 500, or All** transactions per page. **All** loads the entire filtered set at once — handy for reviewing or bulk-editing a whole account.

### Exporting & Printing the List (CSV / PDF)
The **CSV** and **Print / PDF** buttons at the top of the Transactions page export **everything that matches your current filters, search, date range, and sort** — every page, not just the rows on screen. One row per transaction, in the General Ledger's layout:

**Date · Type · Ref # · Name · Description · Account / Category · Tag · Debit · Credit**, then a **Total** row (total debits and total credits).

- **Filtered by an Account** — Debit / Credit are that account's own debit and credit on each transaction, the same register view the list shows
- **Not filtered by an account** — Debit / Credit are the amounts posted to the transaction's **category** (an expense shows as a debit, a deposit to income as a credit). Transactions with several categories show **Split**
- Transactions with no category side (a **transfer** between two bank accounts, a bill or customer payment) show their full amount in both columns
- **Void** transactions show 0.00 and add nothing to the totals
- **Tag** lists the tags on the transaction's lines (several are separated by semicolons, long names wrap in the PDF); blank when untagged. The **CSV** has Tag after Credit and adds **Status**; money is plain numbers with 2 decimals, ready for a spreadsheet
- The **PDF** opens in a new tab (landscape) with the company name, the date range and filters applied, when it was printed, and page numbers — print it or save it
- Exports are capped at **50,000** transactions (CSV) and **10,000** (PDF). A larger list is cut off with a clear "Export truncated" note — narrow the date range or filters to export the rest
- Exports are recorded in the audit log (the filters used and the row count — not the data)

The same pager with a **Show** dropdown appears on nearly every other list in the app — bills, vendor credits, statement imports, reconciliation statements, daily sales, recurring schedules, the attachment library, practice lists, and the admin tables — so older rows are always reachable.

### Bulk Editing
Tick the checkboxes on one or more rows (or the header checkbox to select the whole page) and a toolbar appears. In one pass you can:

- **Set Category** — recategorize the transaction's single category line (splits are skipped, never collapsed)
- **Set Payee** — assign a contact to all selected transactions
- **Set Tag** — apply or clear a tag (when filtered by an account, only that account's line is tagged)

### Move to Account (reclassify the posting account)
When the list is **filtered by an account**, the toolbar also offers **Move to Account**. It re-points the filtered account's line on each selected transaction to a different account — for example, moving payments that were posted to a **clearing account** onto the correct **loan account**.

- Works on **split transactions**: only the source/money side moves; the category lines are untouched
- Account balances follow automatically and every change is audit-logged
- Rows that can't safely move are skipped and reported: void transactions, locked periods, and lines cleared in a **completed bank reconciliation**
- Accounts Receivable and Accounts Payable can't be bulk-moved (aging and payment application depend on them)

### Drilling Down from Reports
Clicking an amount on the **Balance Sheet**, **P&L**, or other reports lands you on this list pre-filtered to that account and period — ready for review or a bulk fix.
`,
  },
  {
    id: 'batch-entry',
    title: 'Using Batch Entry',
    category: 'Transactions',
    summary: 'Quickly enter multiple transactions at once using the batch entry screen.',
    body: `
## Using Batch Entry

Batch Entry lets you enter multiple transactions quickly in a spreadsheet-like grid.

### How to Use
1. Go to **Transactions > Batch Entry** in the sidebar
2. Choose the **Transaction type** at the top. A batch holds one type: Expenses / Checks, Deposits, Credit Card Charges, Credit Card Credits, Invoices, Bills, Credit Memos, Journal Entries or Customer Payments
3. Each row is a transaction. Fill in the date, contact, account, amount and memo
4. Use **Tab** to move between fields and **Enter** to advance to the next row
5. Click **Save All** when done

### What Save All Does
- **Expenses / checks, deposits, credit card charges, credit card credits and journal entries**: Save All saves every row or none. If one row is refused, nothing is saved, and the rows with problems are listed above the grid.
- **Invoices, bills, credit memos and customer payments**: rows are saved one at a time. If a row is refused, the rows above it stay saved and are removed from the grid. A message says which rows were saved and which row was refused. Fix it and click **Save All** again. The saved rows are not posted twice.
- Rows dated in a closed period: Save All asks for the closing date password, or for a confirmation, and then saves.

### Customer Payments
- Type the invoice number in **Invoice No.** The payment is applied to that open invoice of the customer.
- If the payment is more than the invoice balance, the rest stays a credit for the customer.
- Leave **Invoice No.** empty and the whole payment stays a customer credit. Apply it later on **Receive Payment**.
- An invoice number that is not an open invoice of that customer is an error on the row, and nothing is saved for it.
- **Deposit To** must be a bank account or Payments Clearing.

### Invoices and Journal Entries
- **Invoices**: a number typed in **Invoice No.** becomes the invoice number. Leave it empty for the next automatic number. A number already in use is an error on the row.
- **Journal entries**: lines with the same **Date** and **Ref No.** post as one journal entry, and each entry's debits must equal its credits. A line with no Ref No. is its own entry. The Name on a line can be a customer or a vendor.

### Who Can Use It
Batch Entry needs the Batch Entry permission and the permission for the type being entered: Invoices for invoices and credit memos, Bills for bills, Receive Payment for customer payments, Transactions for expenses, card charges and journal entries, and Banking for deposits and card credits. **Auto-add contacts** also needs the Contacts permission.

### Tips
- The grid starts with 10 rows. Click **+ Add 10 rows** to add more
- **Contact dropdown** supports type-to-search — start typing to filter
- If a contact has a **default category** set, selecting that contact auto-fills the account

### When to Use Batch Entry
- Entering a stack of receipts or invoices at once
- Monthly data entry from paper records
- Migrating historical transactions from another system
`,
  },
  {
    id: 'entry-templates',
    title: 'Journal Entry & Daily Sales Templates',
    category: 'Transactions',
    summary: 'Reusable line layouts for recurring journal entries and daily POS sales: tags, renaming, duplicating, and attaching files.',
    body: `
## Journal Entry & Daily Sales Templates

A template saves the lines of an entry you post again and again: the accounts, debit or credit sides, and which amounts are required. Each time you use it, you only type in the amounts.

- **Journal Entry Templates**: Transactions → Journal Templates. Use **Use template** or **Enter journal** to fill one in.
- **Daily Sales Templates**: Daily Sales → Templates. These map a POS X/Z report to accounts.

### Tags
- **Default tag** (top of the template): stamped on every posted line that has no tag of its own, such as the store location.
- **Line tag** (the Tag column): fixes a tag on one line, such as a Catering sales line that always goes to the Catering department.
- When you enter a journal or a day's sales, the **Tag** field starts at the template's default and can be changed for that entry. Lines with their own template tag keep it, and the tag name shows beside the line.

### Renaming and duplicating
- Change the **Template name** field and click **Save template**.
- Click **Duplicate** to copy the saved template, with its lines, accounts, tags and memo, under a new name. This is handy for a second store or a variation of the same entry.
- **Deactivate** hides a template. Entries you already posted from it are not affected.

### Attaching files
Both entry screens have an **Attachments** section at the bottom, the same one the Journal Entry form has. Drag in or browse to a file (images, PDFs, spreadsheets and documents up to 10 MB), or use **Attach Existing** to pick one from the attachment library.
- **Journal from a template** (Transactions → Journal Templates → Enter journal): files you attach before posting are linked to the journal entry when you click **Post journal entry**. They then show on that transaction, in its Transaction Report and in the attachment library. To add or remove files later, open the posted entry.
- **Daily sales** (Daily Sales → New daily entry): attach the day's Z report, deposit slip or till count. **Save draft** keeps the files with the draft. When the entry is posted, its files move to the posted journal entry, so they show on that transaction and in its Transaction Report. Opening the entry again from the Daily Sales list shows its files, and you can add or remove them there, even after it is posted.
- The Daily Sales list shows a paperclip with the number of files on each day's entry.
`,
  },
  {
    id: 'recurring-transactions',
    title: 'Setting Up Recurring Transactions',
    category: 'Transactions',
    summary: 'Repeat a transaction on a schedule (rent, subscriptions, monthly invoices), and stop, resume or archive a schedule.',
    body: `
## Setting Up Recurring Transactions

A recurring schedule repeats a transaction you have already entered.

### Creating a Schedule
1. Enter the transaction once, in the usual way
2. Open it and click **Make recurring**
3. Give the schedule a name (optional) and choose the **Frequency**
4. Choose the **Mode**: **Auto-post** or **Reminder only**
5. Set the **Start Date** and, if you want one, an **End Date**. The window shows the next 5 dates
6. Save

### The Recurring List
**Transactions > Recurring** lists every schedule with its frequency, mode, next date and status (Active, Paused or Archived). The buttons on a row depend on its status:
- **Edit** — change the name, frequency, mode or dates
- **Post Now** — post the next entry today (active schedules)
- **Stop** — stop the schedule. It shows as Paused and nothing more is posted
- **Resume** — start a stopped schedule again (see below)
- **Archive** — put a stopped schedule away. **Unarchive** brings it back

There is no Delete. Entries a schedule already posted are never removed.

### Resuming a Stopped Schedule
1. Click **Resume** on a Paused schedule
2. The question "Resume this schedule?" shows the next date
3. Click **Resume**

Dates missed while the schedule was stopped are skipped. Nothing is posted for them. The next entry is the first scheduled date on or after today. If you need an entry for a missed date, enter it by hand. A schedule that has ended (past its end date) cannot be resumed.

### How It Works
The system checks for due schedules through the day. With **Auto-post**, the entry is created and posted for you. A recurring invoice is created as a draft and is not emailed; open it and send it.

### Common Uses
- Monthly rent or mortgage payments
- Subscription services (software, utilities)
- Regular payroll entries
- Monthly depreciation entries
`,
  },
  {
    id: 'duplicates',
    title: 'Finding and Voiding Duplicates',
    category: 'Transactions',
    summary: 'How the Duplicates page finds entries posted twice, and how to keep one and void the other.',
    body: `
## Finding and Voiding Duplicates

**Transactions > Duplicates** looks through the entries already posted to your books and lists pairs that look like the same transaction entered twice. It does not check bank lines as they are imported.

### How Detection Works
A pair is listed when two posted entries have:
- the same **amount**
- the same **payee**
- dates within **3 days** of each other

Journal entries and transfers are skipped. Use the **From** and **To** dates to choose the period to scan.

### Reviewing a Pair
Each pair shows both entries side by side. Choose one of:
- **Keep Left / Void Right** — the right entry is voided, the left one is kept
- **Keep Right / Void Left** — the left entry is voided, the right one is kept
- **Not a Duplicate** — hides the pair for good. It will not be listed again

Each Keep button asks first and names the entry that will be voided. Nothing is merged and nothing is deleted: the voided entry stays in the books as void, with reversing lines.

### Things to Know
- A void cannot be reversed on this page. If you voided the wrong entry, enter it again.
- If the voided entry came from a bank line, that line shows **Entry voided** in the Bank Feed. Use **Review again** there to categorize or match the line again.
- Review duplicates after importing data or after a busy month of entry.
`,
  },
  {
    id: 'close-review',
    title: 'Month-End Close Review',
    category: 'Transactions',
    summary: 'Review how a client\'s bank transactions were categorized and run review checks, one month at a time.',
    body: `
## Month-End Close Review

**Practice → Close Review** is where you close one client for one month. Pick the month with the **Period** picker: step with the arrows or choose any month and year. It defaults to the month that just ended.

### Overview
The month's sign-off and the close checklist. The **preparer** signs with **Sign off as preparer** once the work is done (the checks must have been run for the month; until then the button is off with "Run the checks for this month first"). Then a **reviewer** signs with **Sign off as reviewer and close**. Either step can be undone, newest first.

Open work never blocks a sign-off. When something is still open, a question appears first, for example "3 items are still open (2 review items and 1 checklist task). They stay on record as open. Sign anyway?" Click **Sign anyway** to sign, or **Cancel** to go back. If the reviewer is the same person who signed as preparer, the question also says "You also signed as preparer. A second person normally does the review." They can still continue. Every checklist task, including "Review the categorized bank transactions" and "Post this month's accrual entries", can be signed off and reopened. Practice → Clients shows each client's close status for last month. If the review checks haven't been run for the month yet, a banner at the top says so and has a **Run checks now** button.

The bar under the page title shows how many of the month's bank transactions have been reviewed.

### Bank feed
Categorizing happens on **Banking → Bank feed**. If anything dated in the month is still uncategorized, this tab says how many and has an **Open in Banking** button that opens the bank feed filtered to that month.

**Review what was categorized** lists everything already categorized, matched or excluded (usually done on the Banking screen), with the category and payee it was posted with. Filter by how it was coded: **Bank rule**, **AI suggestion**, **Payee history**, **Check image**, **By hand** (a person picked or changed the category — the original suggestion is shown), **Matched** or **Excluded**. Hover over a description to see the bank's original text from the import. Click **Looks right** to mark a row reviewed, or click a row's payee or category to change it in place, like on the Banking screen — picking a new one updates the posted transaction and teaches the payee history (Esc cancels). A change does not mark the row reviewed; click **Looks right** once you're satisfied. Select several rows to mark them all reviewed, or use **Change payee…** or **Change category…** to set one payee or one category on all of them. A split transaction's category is changed on the transaction itself; its payee can be changed here.

If other months still have uncategorized items, a banner lists them — click a month to jump to it. A client with no bank feed (for example, books kept as journal entries) shows a note instead; review those books with the review checks.

### Review
Nothing runs in the background: click **Run checks now** to review the selected month. The left side lists every report by section (Transaction review, Payee review, Final review) with the number still open. Pick a report to see only its rows, and switch between **To review**, **Accepted** and **Dismissed**. Select rows to:
- **Accept** — reviewed and fine for this month
- **Dismiss** — not an issue
- **Exclude payee** — stop flagging that payee in this report for this client
- **Ask the client** — saves a draft question for each transaction. The client sees nothing yet. To send the drafts, go to **Practice > Client Portal > Questions** and click **Send all**. Reminders about a question start only after it has been sent. The button needs full access to Contacts

Click a row for details, including how that payee was coded over the prior 12 months. Duplicate-name rows can be merged right there: every transaction moves to the name you keep.

**AI review.** When AI review is on for the client, the row details have an **Explain this** button. The AI says why the row may be wrong, suggests a fix, and drafts a question you can save for the client with **Ask the client this** (it is saved as a draft, like **Ask the client** above). It only runs when you click, and it says **Out of date** once the books change so you can re-run it. Turning it on takes three switches: (1) a super admin enables the **AI_JUDGMENT_CHECKS_V1** flag for the client under **Admin → Tenants → the client → Feature Flags**, which also shows the **Run AI judgment** button on the Review tab; (2) the client accepts the AI disclosure and ticks **AI review of close findings** under **Settings → AI Processing**; (3) an admin picks the AI provider under **Admin → AI → Task Settings → Close Review AI** — for example DigitalOcean with an open model — or leaves it blank to use the categorization provider.

### Accruals
When accruals are turned on for the client (ACCRUALS_V1), an **Accruals** tab spreads amounts over time: prepaid expenses, deferred revenue, accrued expenses and depreciation.
- **Add schedule**: pick the type, the balance-sheet account, the income or expense account, the total, when service starts, how many months, and how to split it (equal months, half a month at each end, or by days of service). A preview shows the monthly amounts before you save. **Catch up from** posts earlier months together in a later month.
- **Entries for the month**: nothing posts until you click **Post** (or **Post all**). Each post is a journal entry dated the last day of the month. **Unpost** voids it and puts the entry back to draft.
- **Might need a schedule**: payments into prepaid, fixed-asset or deferred revenue accounts that no schedule covers, large expenses whose wording suggests a longer term (annual insurance, a yearly subscription), and regular bills that didn't arrive this month.
- **Tie-out**: each schedule account's balance in the books against what the schedules say it should be.
- **Import CSV** brings over schedules from another system. A schedule's terms can't change once anything has posted; stop it and start a new one instead.

### Who can open what
Close Review follows the **Banking** permission: View opens it, Full is needed to change anything. The **Accruals** tab also needs the Transactions permission, and the **Ask the client** buttons need full access to Contacts. Without them the tab or button is not shown.

Useful defaults: large transactions start at $1,000; the 1099 report leaves out card payments (the card processor reports those); P&L changes flag when an account moves more than 20% **and** $100 from its trailing average.
`,
  },
  {
    id: 'registers',
    title: 'Using Account Registers',
    category: 'Transactions',
    summary: 'View transaction history for any account in a register-style view.',
    body: `
## Using Account Registers

A register shows all transactions for a specific account in chronological order, similar to a checkbook register.

### Accessing Registers
- Go to **Registers** in the sidebar to see a list of all accounts with their balances
- Click any account to open its register
- Alternatively, from **Chart of Accounts**, click the register icon next to any account

### Register View
Each register shows:
- **Date** — transaction date
- **Type** — expense, deposit, transfer, etc.
- **Description / Memo** — what the transaction is for
- **Payment / Deposit** on bank and credit card accounts, or **Decrease / Increase** on other accounts — the amount affecting this account
- **Running Balance** — the account balance after each transaction

### Entering a Line in the Register
The entry row on a register has a tab for each kind of line: Check / Expense, Deposit, Transfer and Journal Entry.
- An amount in **Payment** (or **Decrease**) lowers this account. An amount in **Deposit** (or **Increase**) raises it. This is true for every account type.
- Typing a Payment amount clears the Deposit amount, and the other way round.
- **Ref #** is offered on the Check / Expense and Journal Entry tabs. Deposit and Transfer lines have no reference number.

### Filtering
- Use the **date range** filter to narrow the view
- Search by memo or transaction number
- Filter by transaction type

### Tips
- The running balance helps you verify your records match bank statements
- Click any transaction row to view its full details
- Bank account registers are especially useful for reconciliation preparation
`,
  },

  {
    id: 'bill-capture',
    title: 'Bill Capture (upload bills for AI entry)',
    category: 'Transactions',
    summary: 'Drop a stack of vendor bills, let the AI read them, then review each one beside its image and post it as a bill.',
    body: `
## Bill Capture

Bill Capture is the fast way to enter a pile of vendor bills. Upload the files, the AI reads each one in the background, and you review the details next to the image before posting. Posting creates a normal bill, so it flows into **Pay Bills** and check printing exactly like a bill entered by hand.

### Where to find it
**Payables > Bill Capture** (also the **Capture bills** button on the Bills page). An administrator switches it on per client (tenant) with the \`AP_BILL_CAPTURE_V1\` feature flag, in the Feature Flags card on **Admin > Tenants > the tenant's page**. It is off for a new client until then.

### Uploading
- Drag and drop any number of PDF, JPG, PNG, WEBP, HEIC or TIFF files, up to 10 MB each
- **One file = one bill.** A multi-page PDF is treated as one bill, so split a scan of ten bills before uploading
- The same file uploaded twice is recognised and not added again
- Clients can also send bills from the client portal (see below)

### The queue
Each upload shows its status:
- **Queued / Reading** — the AI is extracting vendor, invoice number, dates, totals and line items
- **Ready to review** — extraction finished; open the row
- **Ready — not scanned** — AI is off or consent is missing for this company; key the bill from the image
- **Read failed** — the AI could not read the file; you can still key it, or click Re-read
- **Duplicate?** — a bill for this vendor with the same invoice number, or the same total and date, already exists
- **Entered** — posted as a bill (click to open the bill)

### Reviewing a bill
Clicking a row opens the document on the left and the bill form on the right, pre-filled from the extraction.
- **Vendor** — matched to your contacts when possible. If the vendor is new, click **Create "…" as a new vendor**; the contact (with the address from the bill) is created when you post
- **Lines** — choose **Detailed** to keep the AI's line items, or **Single line at the total** to categorise the whole bill to one account (the vendor's default expense account and tag are used). Your choice is remembered for that vendor
- **Possible duplicate** — a banner links to the existing bill; tick **Post anyway** if it really is a different bill
- **Post bill** returns to the queue; **Post & next** opens the next bill waiting so you can work through a stack without leaving the screen
- **Discard** removes a capture from the queue (the file is kept)

### Client portal
Give a portal contact **Can upload bills** under Practice > Client Portal. They get a **Send us bills** tile, can drop files, and see each upload as Received, Being processed or Entered — never amounts or accounting detail. Staff are emailed when a client uploads (the company's bill-pay notify user, or the owners).

### Permissions
Bill Capture uses the **Bills** permission. Posting, discarding and re-reading need write access. The **Bill Capture** menu link and the **Capture bills** button are shown to members with write access.
`,
  },

  // ─── Sales & Invoicing ────────────────────────────────────────
  {
    id: 'creating-invoices',
    title: 'Creating and Sending Invoices',
    category: 'Sales & Invoicing',
    summary: 'How to create professional invoices and send them to customers.',
    body: `
## Creating and Sending Invoices

Invoices track money owed to you by customers.

### Creating an Invoice
1. Go to **Invoices** in the sidebar
2. Click **New Invoice**
3. Select a **customer** (contact)
4. Add line items — either by **category** (revenue account) or **item** (from your items catalog)
5. Set the **invoice date**, **due date**, and **payment terms**
6. Add an optional **Memo to Customer** or **Internal Notes**
7. Click **Create Invoice** (or **Create + New** to save and start another)

A line with a price but no account or item stops the save, with a message naming the line. Choose an account or item, or clear the price. Completely blank lines are ignored.

### Line Items
Each line has:
- **Description** — what you're billing for
- **Quantity** and **Rate** — multiplied to calculate the line total (fractional quantities are allowed)
- **Account** — the revenue account to credit

### Invoice Numbers
- Numbers are assigned automatically from your **prefix** and **next number**, set on **Settings > Invoice Template** (Numbering card)
- The **Invoice #** field is editable on the form — type your own to override the automatic number for that invoice (duplicates are rejected)

### Sending Invoices
1. Open the invoice and click **Send**. The **Send Invoice** window opens
2. Check **To Email** (several addresses can be separated by commas), the **Subject** (it starts as "Invoice {number} from {company}") and the **Message**
3. Click **Send Invoice**. The invoice is emailed with the PDF attached, and its status becomes Sent

- Sending needs email to be set up in **Settings > Email (SMTP)**. If it is not, you see "Email is not set up, so the invoice was not sent and its status has not changed", with a link to the email settings. The invoice stays unsent
- **Mark as Sent** (on a draft) is for an invoice you delivered another way, for example printed or handed over. It sends no email
- The PDF uses your invoice template (customizable under **Settings > Invoice Template**): accent color, footer text, and whether payment terms are shown

### Invoice Statuses
- **Draft** — saved and already in the books, but not yet sent
- **Sent** — emailed, or marked as sent
- **Viewed** — the customer opened the online invoice
- **Partially paid** — part of the balance has been paid
- **Paid** — fully paid
- **Void** — cancelled

Overdue is not a status. A red **OVERDUE** label appears beside the due date in the invoice list, from the day after the due date. An invoice due today is not overdue, and a draft is never marked overdue.

### Duplicating an Invoice
**Duplicate** on an invoice makes a new invoice dated today, with its own invoice number and a due date worked out from the original's terms, and opens the copy. The copy can be edited, sent and paid like any invoice. **Duplicate** on the invoice's transaction page (opened from the Transactions list) does the same.

### Payment Terms
Default payment terms are set in **Settings > Preferences** but can be overridden per invoice. Options include Net 15, Net 30, Net 60, Due on Receipt, and more.
`,
  },
  {
    id: 'receiving-payments',
    title: 'Receiving Payments',
    category: 'Sales & Invoicing',
    summary: 'How to record payments received against outstanding invoices, and apply a customer credit to an invoice.',
    body: `
## Receiving Payments

When a customer pays an invoice, record it using Receive Payment.

### Recording a Payment
1. Go to **Receive Payment** in the sidebar
2. Select the **Customer**
3. All outstanding invoices for that customer are listed
4. Enter the **Payment Date** and **Amount Received**
5. Check which invoices the payment applies to
6. Select the **Deposit To** account (a bank account, or Payments Clearing)
7. Click **Save Payment**

### Applying a Customer Credit
A customer has credit when they overpaid, when a payment was not applied to an invoice, or when you gave them a credit memo. Once the customer is chosen, Receive Payment shows an **Available credits** list.

1. Click **Apply** beside the credit
2. The **Apply credit** window lists the customer's open invoices. Type how much of the credit goes to each one. It starts filled in, oldest invoice first
3. Check the **Date applied**
4. Click **Apply credit**

No new payment or deposit is recorded; the credit is moved onto the invoices. The window refuses an amount above the credit or above an invoice balance. If an invoice changed while the window was open, nothing is applied and you are asked to try again. A credit cannot be taken off an invoice again on this screen.

### Partial Payments
If a customer pays less than the full invoice amount:
- Enter the actual amount received
- The system applies it to the selected invoices
- The remaining balance stays on the invoice, which shows as "Partially paid"

### Payments Clearing Account
You choose **Deposit To** on each payment. Pick **Payments Clearing** when the money will go to the bank later as part of a larger deposit, which is how several checks are usually deposited together. Pick the bank account when the payment went straight in.

To move money from Payments Clearing to the bank, use **Bank Deposit** (under Sales).

### Tips
- A confirmation email goes to the customer only for payments made online by card (Stripe), and only when email is set up. Payments you record here send no email
- You can also record a payment from the invoice itself with **Record Payment**
- A customer payment has no Duplicate button. Record a new payment instead
`,
  },
  {
    id: 'managing-items',
    title: 'Managing Items and Products',
    category: 'Sales & Invoicing',
    summary: 'Set up products and services for faster invoice creation.',
    body: `
## Managing Items and Products

Items are products or services you sell. Using items speeds up invoice creation by pre-filling descriptions, rates, and accounts.

### Adding an Item
1. Go to **Items** in the sidebar
2. Click **New Item**
3. Fill in:
   - **Name** — the item name shown on invoices
   - **Description** — detailed description
   - **Unit Price** — the default price
   - **Income Account** — the revenue account to credit when sold

To see items that were deactivated, set the status filter to **Inactive**. Each inactive row has **Reactivate**.

### Using Items on Invoices
When creating an invoice:
1. Set the line entry mode to **Item** (or toggle per line)
2. Select an item from the dropdown
3. The description, rate, and account auto-fill
4. Adjust the quantity as needed

### Tips
- Set **Default Invoice Line Entry Mode** in **Settings > Preferences** to default to items instead of categories
- Items can also be used on Cash Sales
- Edit an item to update its rate — existing invoices are not affected
`,
  },

  // ─── Banking ──────────────────────────────────────────────────
  {
    id: 'bank-connections',
    title: 'Connecting Bank Accounts',
    category: 'Banking',
    summary: 'How to connect your bank for automatic transaction imports.',
    body: `
## Connecting Bank Accounts

Vibe MyBooks can import transactions from your bank automatically.

### Setting Up a Connection
1. Go to **Banking** in the sidebar
2. Click **Connect Bank**
3. Search for your bank and log in with your banking credentials
4. Select which accounts to connect
5. Transactions are imported automatically

### Inviting a Client to Connect (no login needed)
If the bank login belongs to your client, you don't need their credentials — send them a secure link instead:
1. Go to **Banking** and click **Invite client** (requires the Bank Connection Invites feature to be enabled)
2. Enter their name and email and/or mobile number, then send
3. The client opens the link and connects their bank through Plaid in about two minutes — no MyBooks account, and their credentials go to the bank, never to you
4. You get an email when they connect; the new accounts appear under **Connected via Plaid** ready to map to the books
- One link works for multiple banks and expires after 7 days. **Resend** asks "Make a new link for this invite?" first, because the link the client has now stops working; click **Make new link**. **Revoke** also asks first
- If email is not set up on the server (or text messaging, for an invite by phone only), the invite is still created but nothing is sent. A box "Invite created. It was not sent." shows the link with a **Copy link** button. Copy it and send it to the client yourself. The link is shown only once: after **Done** it cannot be shown again. If it is lost, use **Resend** to make a new one. Treat the link like a password and send it only to the client. In the list such an invite shows "not sent" and "link copied by staff"
- If only one of the two ways is set up (for example text but not email), the invite goes out that way and the message says which one is not set up
- The **Client connection invites** list sits at the bottom of the Bank Connections page. Search by name, email, or phone, filter by status (Open, Connected, Expired, Revoked) or type (New connection, Login fix), and page through older invites

### Manual Import
If your bank isn't supported for automatic connection:
1. Download a statement from your bank (CSV, OFX, or QFX format)
2. Go to **Banking** and click **Import File**
3. Upload the file and map the columns
4. Review and accept the imported transactions

### CSV Files
- A description or amount inside quotes may contain commas, for example "ACME, INC." or "1,234.50"
- Amounts may have a currency sign ($12.50) and thousands commas. A negative amount may be written in parentheses, (12.50), or with a trailing minus, 12.50-
- A DR or CR marker is read too: DR is money out, CR is money in
- A quote mark inside a description that is not itself in quotes, such as HOME DEPOT 2" PVC, is read as written
- Rows with no readable date or amount are left out and counted: "N rows could not be read (no date, or an amount that is blank, zero or not a number) and were skipped." If no row can be read, nothing is imported and the window says so

### Bank Feed
Imported transactions appear in the **Bank Feed** where you can:
- **Match** them to existing transactions in Vibe MyBooks
- **Create** new transactions from them
- **Categorize** them with the correct accounts

By default the feed opens with **Hide processed** ticked, so you only see transactions that still need work (pending or assigned). Un-tick it to review items you've already matched, categorized, or excluded; **Clear** returns the filters to that default. The setting is remembered for the browser tab.

### Tips
- Bank rules can suggest the category for recurring transactions; you still approve each line unless a rule is set to confirm on its own (see the Rules article)
- Review the bank feed regularly to keep your books up to date
- Connected accounts sync automatically on a schedule
`,
  },
  {
    id: 'bank-reconciliation',
    title: 'Bank Reconciliation',
    category: 'Banking',
    summary: 'How to reconcile your books against your bank statement.',
    body: `
## Bank Reconciliation

Reconciliation ensures your books match your bank statement.

### Starting a Reconciliation
There are three ways to start, all from **Banking > Reconcile**:

- **From a statement PDF** — click **Import statement (PDF)** and upload the bank statement (PDF or image). The extracted transactions power the Statement Match Engine, which auto-clears exact matches and suggests the rest.
- **From a bank download file** — click **Import bank file (QFX/OFX/QBO)** and upload the file from your bank's website (Quicken, QuickBooks WebConnect, or plain OFX format). It's read instantly — no scanning — and appears under **Statements on File** ready to reconcile. The first file for a new account number asks which account it belongs to, then future files import without asking.
- **Manually** — under **Start Manually**, pick the account and enter the **statement date** and **statement ending balance** yourself. Use this when no statement is on file.

The start screen has two account boxes. **Show statements for (empty = all accounts)** only filters the list of statements on file. The account under **Start Manually** is the one a manual reconciliation is started for.

Reconcile statements in date order. Start with the **oldest** statement that has not been reconciled and work forward. A statement dated on or before the last finished reconciliation of that account is refused.

If you import a statement for a period that is already on file, you are told "A statement for this account ending {date} is already on file. Reconcile that one from Banking > Reconcile." A statement on file cannot be deleted.

### Reconciliation Process
1. A list of uncleared transactions appears
2. Check off each transaction that appears on your bank statement — or, for imported statements, run the matcher and confirm its suggestions
3. The **difference** field shows the gap between your cleared balance and the statement balance
4. When the difference is **$0.00**, your books are reconciled
5. Click **Complete Reconciliation** to save

If a tick cannot be saved, an error message says so; tick it again.

### Keeping the Worksheet Current
- **Refresh transactions** adds anything you entered after starting the reconciliation and removes transactions that were voided in the meantime

### Cancelling or Undoing
- **Cancel it** on a reconciliation in progress asks first ("Cancel this reconciliation?").
- **Undo** on **Banking > Reconcile History** reopens a completed reconciliation. It asks first: every tick is removed and both sign-offs are cancelled. No ledger entry changes.

### Bank-to-Books Reconciliation (the professional format)
Above the Statement / Beginning / Cleared / Difference tiles, the **Bank-to-books reconciliation** panel carries the statement all the way to your general ledger, live while you clear items — the same layout CPAs use:

| Line | What it means |
|---|---|
| Balance per bank statement | The statement's ending balance |
| Add: Deposits in transit | Deposits in your books, dated on or before the statement date, that the bank hasn't shown yet |
| Less: Outstanding checks and payments | Checks / payments in your books the bank hasn't paid yet |
| **Adjusted bank balance** | What the bank balance will be once those items reach it |
| Balance per books (general ledger) | The account's GL balance at the statement date — **every** posted transaction dated on or before it, cleared or not (voided ones excluded) |
| Add/(less): Unrecorded bank items | Statement lines (fees, interest, NSF) with no matching transaction in your books — shown only on an in-progress reconciliation that has an imported statement |
| **Adjusted book balance** | Your books once those items are recorded |
| **Unreconciled difference** | Adjusted bank − adjusted book. **0.00** shows *Reconciled to books* in green |

For a **credit card** (or line of credit) the same layout prints balances as **amounts owed**, and the adjustments read *Charges recorded in books, not yet on statement* and *Payments and credits recorded in books, not yet on statement*.

**Aged items** are flagged in the worksheet and the reports: an outstanding check or payment over **90 days** is *Stale*, over **180 days** *Stale-dated — review / void / escheat*; a deposit in transit over **10 days** is *Investigate*; a credit-card item missing from the statement for over **30 days** is *Investigate*.

### Reading Discrepancies
The **book-side proof** checks that *beginning balance + items cleared on this reconciliation + outstanding items = balance per books*. If it doesn't, a red banner appears on the Reconcile screen (click **Show discrepancy details**) and the reports list the cause:
- **Changes to previously reconciled transactions** — a transaction cleared on an earlier reconciliation was edited, voided or deleted afterwards (the QuickBooks "reconciliation discrepancy"). Each earlier reconciliation shows what it cleared at completion vs. what those same items total now, and the changed items are listed (deleted, voided, moved to another account, re-dated, or edited per the audit log) with links to the transaction.
- **Previously reconciled items now dated after the statement date** — someone re-dated a reconciled transaction.
- **Cleared on this reconciliation but dated after the statement date, voided or moved.**
- **Beginning balance not supported by prior reconciliations** — the opening balance doesn't match the books (e.g. the first reconciliation's beginning balance, or a prior reconciliation's balances were changed).

Fix the cause (restore the original entry, or undo and redo the affected reconciliation) and the difference returns to 0.00.

### Reconciliation Reports
- **Reconciliation Detail** (from Reconciliation History → *Report*, or the Reconcile screen) — the bank-to-books summary, the cleared-activity roll (beginning balance + cleared deposits − cleared payments = cleared balance vs. statement), the supporting schedules (date, type, number, payee, age, amount, flags), the cleared transactions, **subsequent activity** (activity dated after the statement date and today's register balance), the book-side proof, and a **sign-off** block (the electronic preparer / reviewer sign-offs with their dates and times, or *Not signed* / stale, plus who completed it and the statement file reference).
- **Bank Reconciliation Summary** (Reports → Banking, or History → *Summary*) — per account, the same summary for its latest completed reconciliation with schedule totals and the oldest items.
- Both export to **PDF** and **CSV** in the same order, and the **Report Pack**'s Bank Reconciliations section prints the detail layout for each reconciliation.

### Signing Off a Reconciliation
Once a reconciliation is **complete**, it can be signed off electronically — on the Reconcile screen (below the worksheet) or on the Reconciliation Detail report:
- **Sign as preparer** — anyone with write access to Banking. Your name and the date and time are stamped as **/s/ Your Name, 10/12/2026 3:04 PM CDT**.
- **Sign as reviewer** — must be a **different person** than the preparer and a member of the firm's staff (or a system administrator), and only after the preparer has signed.
- Either signer can **Remove my sign-off**; removing the preparer's also clears the reviewer's (it shows as needing a re-sign).
- An in-progress reconciliation can't be signed — the buttons stay disabled until you complete it.

A sign-off goes **stale** (shown in amber: *Signed off by … on … — data changed since; re-sign required*) when the reconciliation changes after it was signed: it is undone/reopened, a cleared transaction is edited, deleted, voided, re-dated or moved, or the balance per books or the outstanding items as of the statement date change (for example a transaction backdated into the period). Activity dated after the statement date, and recategorizing the income/expense side of a cleared transaction, do not affect it. Re-sign to clear the flag. Every sign, removal and invalidation is recorded in the audit log.

The sign-offs print in the reports' **Sign-off** section (screen, PDF and CSV), the **Report Pack**'s bank-reconciliation pages and its summary page (a *Signed off* column: preparer and reviewer, or *Not signed* / *Stale — data changed after sign-off*), and as a badge on **Reconciliation History** (*Prepared & reviewed*, *Prepared — awaiting review*, *Stale — re-sign required*, *Not signed*).

### Handling Duplicates
- An uncleared row with the same amount as an already-cleared transaction (same check number, or dated within a few days) gets a **Likely duplicate** badge — the cleared one matched the statement, so its twin is probably a double entry
- Click the **void icon** on any uncleared row to void it right from the worksheet — a reason is pre-filled, the void posts reversing entries (nothing is deleted), and the row disappears with totals recalculated
- Nothing is ever voided automatically: two identical legitimate charges do happen, so you always confirm
- Transactions cleared in a **completed** reconciliation can't be voided — undo that reconciliation first

### Tips
- If you've never reconciled, start with the oldest statement and work forward, one statement at a time
- Watch **Unreconciled difference** in the bank-to-books panel, not just the worksheet difference — it also catches problems in the books (see *Reading Discrepancies*)
- If the difference isn't zero, look for:
  - Transactions in your books that aren't on the statement (timing differences)
  - Transactions on the statement that aren't in your books (missing entries)
  - Amount discrepancies
- Reconciliation history is saved — you can review past reconciliations under **Banking > Reconcile History**
- Never delete or modify transactions that have been reconciled
`,
  },
  {
    id: 'dashboard-work-queue',
    title: 'What Needs You Today',
    category: 'Getting Started',
    summary: 'The four counts across the top of the dashboard, what each one counts, and where it takes you.',
    body: `
## What Needs You Today

The dashboard opens with four counts of work waiting on a person. Each is the same number the screen behind it shows, and clicking one goes straight there.

- **Uncategorized** \u2014 bank lines nobody has dealt with yet, plus amounts already parked in suspense. The small print splits the two. Goes to Practice \u2192 Uncategorized.
- **Open questions** \u2014 questions asked of clients that are not resolved, which is the Questions tab's own default filter. Goes to Practice \u2192 Client Portal.
- **Open document requests** \u2014 documents you have asked for and not received. A document the client HAS sent that nobody has reviewed is separate; it appears in the portal activity panel further down. Goes to Practice \u2192 Reminders.
- **Statements to review** \u2014 bank statements the AI has finished reading that nobody has accepted yet. Goes to Banking \u2192 Statement imports.

A card turns amber when the count is above zero and greys out at zero, so a quiet row means a quiet day rather than something to read.

A card you do not see is one whose feature is switched off for the firm. It is hidden rather than shown as a zero, because a zero would read as "nothing to do" when the truth is "not turned on".
`,
  },
  {
    id: 'why-a-payee-was-guessed',
    title: 'Why a Payee or Category Was Guessed',
    category: 'Banking',
    summary: 'What the software learns from your corrections, what it deliberately refuses to learn, and how to correct it.',
    body: `
## Why a Payee or Category Was Guessed

When you categorize a bank line, the software remembers the wording and uses it on lines that read the same way later. That is what makes the second month faster than the first.

### What it will not learn from

Some of what a bank prints identifies nobody. "CHECK 3662" says only that a cheque cleared; the next cheque says "CHECK 3663" and goes to someone completely different. The same is true of **deposit**, **transfer**, **payment**, **ACH**, **POS purchase**, a bare reference number, and a card mask like **xx1419**.

The software ignores these. It will not learn a payee from them and will not suggest one because of them. Before September 2026 it did, which is why an account's cheques could all show the same wrong name — and why the payee read off your statement looked like it was being ignored.

If you want every line of a certain kind to go one place, write a **bank rule** instead. A rule is visible on the Rules page, and you can change or delete it; what the software learns quietly is neither.

### Correcting a bad guess

Change the payee or category on the line and save. Your correction is what it learns from next time. If a whole run of lines is wrong, fix a couple and use **Reprocess rules** on the rest.
`,
  },
  {
    id: 'bank-rules',
    title: 'Automating Categorization with Rules',
    category: 'Banking',
    summary: 'Automate transaction categorization with rules that match bank feed descriptions.',
    body: `
## Automating Categorization with Rules

Rules suggest a category for transactions imported from your bank, saving time on repetitive data entry. Firm staff write rules under **Practice > Rules**. Team members of the company who are not firm staff use **Banking > Rules**.

### Creating a Rule
1. Go to **Practice > Rules**
2. Click **New rule**
3. Set the **conditions** — match on description, amount, or both
4. Set the **actions** — assign a category (account), contact, memo, and/or tags
5. Choose the **priority** — the rule with the lowest priority number runs first, and the first match wins

### Who a Rule Applies To
Each rule has a tier, shown as a badge:
- **Mine** — your rule on this client. It is not private: it also runs on this client's bank lines for other staff and on automatic sync. Your own rules win over a colleague's.
- **Firm** — a rule for all staff, on this client.
- **Global** — applied to every client your firm manages. Each client has its own account for the rule.

A rule can be moved up a tier (promoted) or down. When you move a rule down to Mine, you become its owner and the rule keeps applying to this client.

### Condition Types
- **Description contains** — matches if the bank description includes the text
- **Description equals** — exact match only
- **Amount equals** — matches a specific amount
- **Amount between** — matches a range

### How Rules Apply
When new bank feed transactions arrive:
1. Each transaction is checked against your rules (lowest priority number first)
2. The first matching rule fills in the suggested category, contact, and other fields
3. You review and approve in the Bank Feed before anything posts. Only a rule set to confirm on its own posts without you

### Tips
- Create rules for recurring charges (rent, subscriptions, payroll)
- Use specific descriptions to avoid false matches
- Rules are evaluated before AI categorization, so they take priority
`,
  },
  {
    id: 'bank-deposits',
    title: 'Making Bank Deposits',
    category: 'Banking',
    summary: 'How to group multiple payments into a single bank deposit.',
    body: `
## Making Bank Deposits

Bank Deposit lets you combine multiple received payments into a single deposit, matching how deposits work at the bank.

### Why Use Bank Deposit?
When you receive multiple checks or payments, you typically deposit them together at the bank as one lump sum. Bank Deposit lets you record this accurately:
- Individual payments stay as separate transactions
- The bank deposit groups them to match the single amount on your bank statement
- This makes bank reconciliation much easier

### Creating a Deposit
1. Go to **Bank Deposit** in the sidebar
2. Undeposited funds (in Payments Clearing) are listed
3. Check the payments you're depositing together
4. Select the **bank account** to deposit into
5. The total is calculated automatically
6. Click **Save**

### Tips
- Always use **Receive Payment** first, then deposit — don't record income directly to the bank account
- The Payments Clearing account should have a zero balance once all received payments are deposited
`,
  },

  // ─── Checks ───────────────────────────────────────────────────
  {
    id: 'writing-checks',
    title: 'Writing Checks',
    category: 'Checks',
    summary: 'How to record check payments in Vibe MyBooks.',
    body: `
## Writing Checks

The Write Check feature records a payment by check, creating the proper accounting entries.

### Writing a Check
1. Go to **Write Check** in the sidebar
2. Select the **bank account** the check is drawn from
3. Pick the **payee** in *Pay to the Order of* — this must be a vendor contact. Type to search, or add a new vendor from the list. Typing a name in *Payee Name on Check* or an address without selecting a vendor shows a warning, and the check won't save until one is selected (the contact is what links the check to the vendor's history and 1099 totals). When adding a vendor from the list, click **More details** in the Quick Add window to enter the mailing address and the default expense category and tag right there — the check picks them up as soon as the vendor is saved.
4. Enter the **date** and **check number**
5. Add line items with categories and amounts
6. Click **Save**. If **Print Later** is ticked, the button reads **Save & Queue for Print** and the check goes to the print queue (Ctrl+Enter does the same). With it unticked, **Save** records the check without queueing it, and a second **Save & Queue for Print** button is still there

A line with an amount but no account stops the save, with a message naming the line. Choose an account or clear the amount. Completely blank lines are ignored.

### Mailing Address
Selecting a payee fills in their **mailing address** from the vendor's billing
address, falling back to the shipping address if that's all they have on file.
The check keeps its own copy, so you can edit it for a one-off "send it here
instead" without changing the vendor record — **Use address on file** puts it
back. This address prints on the mailing panel of z-fold checks and on #10
envelopes, so it's worth a glance before you save.

### Vendor Account Number on the Memo
If the vendor record has an **Account number** (Contacts → open the vendor →
Edit → *Vendor Details*), picking that vendor fills **Printed Memo** with it —
for example \`Acct 00-4471-A\` — so the vendor can apply your payment. The field
is plain text: dashes, letters and leading zeros print exactly as you typed
them. You can still type over the memo; switching to a different vendor swaps
in that vendor's number (or clears it if they have none) unless you've written
a memo of your own.

### Attachments
Attach the invoice, receipt, or supporting document before saving. The files
follow the check into the ledger and appear on its transaction detail page.

### What Happens
- A transaction is created debiting the expense account(s) and crediting the bank account
- The check number is recorded for reference
- The transaction appears in the bank account register

### Tips
- Check numbers auto-increment based on your check settings
- Checks are written to vendors. Add the payee as a vendor first
- For checks you've already written physically, still record them here to keep your books accurate
`,
  },
  {
    id: 'printing-checks',
    title: 'Printing Checks',
    category: 'Checks',
    summary: 'How to print checks on blank or pre-printed check stock.',
    body: `
## Printing Checks

Vibe MyBooks can print checks on standard check stock.

### Setup
Before printing, configure your check settings at **Settings > Check Printing**:
- **Check format** — Check on Top (check + two voucher stubs, QuickBooks-compatible stock perforated at 3.5" and 7"), Check in Middle (stub / check / stub on the same stock), or Z-Fold Pressure Seal (self-mailer)
- **Bank information** — bank name, address, routing number, account number
- **Company info** — whether to print your company name and address
- **Alignment** — fine-tune horizontal and vertical offsets to align with your check stock

### Printing
1. Go to **Print Checks** in the sidebar
2. Unprinted checks are listed
3. Select the checks you want to print
4. Click **Print** — a PDF is generated for your printer
5. After printing, the box "Did the checks print correctly?" appears. Click **Yes, all printed correctly** if they did
6. If some did not, tick those checks in the box (each is listed with its number, payee and amount) and click **Return N ticked checks to queue**. With none ticked, **No, return all to queue** sends the whole batch back

### The Memo Line
Click a queued check's **Memo** cell to retype what prints on its memo line, then
press Enter or click away to save. Clearing it prints no memo at all.

Checks created by **Pay Bills** start with the vendor invoice numbers they cover
(our bill number where the vendor gave none), so the vendor can tell what the
check is for. When the vendor record has an **Account number**, it comes first —
\`Acct 00-4471-A - INV-1001, INV-1002\` — and is never trimmed away when the invoice
list is too long to fit. You can override that for the whole run in the **Memo on check**
field on Pay Bills, or per check here. Keep it under about 60 characters — the
memo line is only about three inches wide, and anything longer is cut off.

Only checks still waiting in the queue can be edited, because once the memo
exists on paper it is the record. To change it, return the check to the queue
from **Checks > Printed Checks** (see *Reprinting Checks and Spoiled Check Numbers*)
and print it again. Hand-written checks skip the queue entirely, so their
memo is fixed when you record them.

### Signature Images
Owners can upload signature images so checks print pre-signed:

- **Upload** — at **Settings > Check Printing**, the owner adds signatures under
  **Check Signatures** (PNG or JPEG, up to 600×200 pixels). Images are stored
  encrypted and are never shared outside the app.
- **Authorize users** — each signature has its own list of users who may print
  with it. A user with no signature assigned prints checks with a blank
  signature line for hand-signing.
- **Amount limit** — a signature can carry an optional maximum amount. Checks
  over the limit print with a blank signature line instead, and the print page
  warns you which checks those are before you print.
- **Verification** — printing with a signature always requires re-entering your
  password (or your authenticator code if you use two-factor). One verification
  covers about 10 minutes of printing.

At print time, if you're authorized for one signature it's applied
automatically; if you're authorized for several, pick one from the dropdown
(or choose "No signature"). The signature line always prints on top of the
image.

### #10 Envelopes
You can print standard #10 envelopes (9.5" × 4.125") addressed with your
company's return address in the top-left corner and the recipient's mailing
address in the delivery zone:

- **For a check batch** — after printing checks and confirming they printed
  correctly, click **Print #10 Envelopes** to generate one envelope per check,
  addressed to each payee.
- **For any contact** — open the contact from **Contacts** and click
  **Print #10 Envelope** at the top of the detail page. The envelope uses the
  contact's billing address (or shipping address if no billing address is set).

Load envelopes in your printer's envelope feed and print the PDF at 100%
("Actual size").

### Tips
- Print a test page on plain paper first to verify alignment
- If a check didn't print correctly, return it to the queue: in the box after printing, or later from **Checks > Printed Checks**
- The check number on the physical stock should match the number in the system
`,
  },
  {
    id: 'printed-checks-reprint',
    title: 'Reprinting Checks and Spoiled Check Numbers',
    category: 'Checks',
    summary: 'Print a check again from the Printed Checks page, and see which check numbers were given up (spoiled) and why.',
    body: `
## Reprinting Checks and Spoiled Check Numbers

**Checks > Printed Checks** lists the checks already printed for a bank account. Use it when a printed check was damaged, lost or printed wrongly and has to be printed again. There is also a **Go to Print Checks** link at the top of the page.

### The List
1. Choose the **Bank Account**
2. If you want, narrow the list with **Check date from** and **Check date to**

Each row shows the check number, check date, payee, amount and when it was printed. Void checks are listed with a Void badge and cannot be returned to the queue.

### Printing a Check Again
1. Tick the check (or several; the box in the header ticks all)
2. Click **Return to print queue**
3. Confirm
4. Go to **Print Checks** and print it as usual

What happens:
- The check is **not voided** and the books do not change
- The check prints under a **new number**
- The number it had is recorded as **spoiled**
- Destroy the old paper check

If the check is dated in a closed period, the request is refused and the reason is shown in the box.

### Spoiled Check Numbers
The **Spoiled check numbers** list at the bottom of the page shows every number given up for that bank account: the number, the check date, why, when and by whom. The reasons are:
- **Returned to queue** — returned from this page or from the box after printing
- **Batch reprinted**
- **Edited and reprinted**

Use this list to explain gaps in the check numbers, for example to an auditor.

### Who Can Use It
Printed Checks needs full access to Checks, the same as Print Checks. View-only members do not see Write Check, Print Checks or Printed Checks.
`,
  },

  // ─── Reports ──────────────────────────────────────────────────
  {
    id: 'running-reports',
    title: 'Running Reports',
    category: 'Reports',
    summary: 'Overview of available reports and how to filter and export them.',
    body: `
## Running Reports

Navigate to **Reports** in the sidebar to see all available reports organized by category.

### Report Categories
- **Financial Statements** — Profit and Loss, Balance Sheet, Cash Flow Statement, Assets / Liabilities / Equity by Account
- **Receivables** — AR Aging Summary and Detail, Customer Balance Summary and Detail, Invoice List
- **Sales** — Sales by Customer, Sales by Item, Revenues by Category
- **Expenses** — Expenses by Vendor, Expenses by Category, Vendor Balance Summary, Transactions by Vendor
- **Accounts Payable** — AP Aging Summary and Detail, Unpaid Bills, Bill Payment History, 1099 Preparation
- **Banking** — Bank Account Balances, Bank Reconciliation, Deposit Detail, Check Register
- **Tax** — Sales Tax Liability, Taxable Sales Summary, Sales Tax Payments, 1099 Vendor Summary
- **Budgets** — Budget vs Actual, Budget Overview
- **General** — General Ledger, Trial Balance, Account Activity Summary, Transaction List, Transaction Report, Journal Entry Report

### General Ledger account filter
The **General Ledger** has an account dropdown (it reads **All accounts** by default) listing every active account, grouped by type like the chart of accounts, with a search box. Tick one or more accounts, or tick a type heading to select every account of that type, to show only those accounts' sections. Each account still shows its full beginning balance, running balance and ending balance; the totals at the bottom then cover only the selected accounts. **Clear selection** goes back to all accounts. The CSV and PDF exports use the same selection, and the PDF header lists the selected accounts (or just how many when there are more than five). The selection is remembered until you close the browser tab. Report Packs always include the full General Ledger.

### General Ledger Tag column
The General Ledger shows a **Tag** column between Description and Debit — on screen, in the CSV and PDF exports, and in Report Packs. Each line shows its own tag; a line without one is blank, even when other lines of the same transaction are tagged (so the bank side of a tagged expense is blank). That matches the **Tag** filter exactly: filtering by a tag keeps just the lines that show it. Wherever several tags share one cell (here or in the Transactions export), they are separated by semicolons.

### Filtering Reports
Most reports support:
- **Date Range** — select a start and end date
- **As-of Date** — for point-in-time reports like Balance Sheet and Trial Balance
- **Comparison** — compare to prior period or prior year
- **Basis** — Cash or Accrual. A report opens on the company's accounting method (**Settings > Preferences**). If you change **Basis** on a report, that report keeps your choice until you close the browser tab

### Exporting
- Reports can be exported to **CSV** for a spreadsheet, or to **PDF**. The PDF opens in a new tab, so allow pop-ups for this site
- Use **Settings > Export Data** for bulk data exports
`,
  },
  {
    id: 'profit-and-loss',
    title: 'Profit & Loss Report',
    category: 'Reports',
    summary: 'Understanding the Profit & Loss (Income Statement) report.',
    body: `
## Profit & Loss Report

The Profit & Loss (P&L) report, also called an Income Statement, shows your revenue, expenses, and net income for a period.

### Sections
1. **Income** — all revenue account totals
2. **Cost of Goods Sold** — direct costs (if applicable)
3. **Gross Profit** — income minus COGS
4. **Expenses** — all expense account totals
5. **Net Income** — gross profit minus expenses

### How to Read It
- Positive net income means you're profitable for the period
- Negative net income (net loss) means expenses exceeded revenue
- Compare periods to identify trends

### Options
- **Date Range** — choose the reporting period
- **Comparative** — add a column for the prior period or prior year
- **Cash vs. Accrual** — reports open on your company's accounting method (**Settings > Preferences**). Change **Basis** on the report to see the other method; the report keeps your choice until you close the browser tab

### Tips
- Run this report monthly to track business performance
- Large changes in any category warrant investigation
- The P&L is one of the most important reports for tax preparation
`,
  },
  {
    id: 'balance-sheet',
    title: 'Balance Sheet Report',
    category: 'Reports',
    summary: 'Understanding the Balance Sheet report.',
    body: `
## Balance Sheet Report

The Balance Sheet shows your company's financial position at a specific point in time.

### The Accounting Equation
**Assets = Liabilities + Equity**

The Balance Sheet must always balance — total assets must equal total liabilities plus equity.

### Sections
1. **Assets** — what you own (cash, receivables, equipment)
2. **Liabilities** — what you owe (payables, loans, credit cards)
3. **Equity** — the owner's stake (contributions, retained earnings)

### How to Read It
- **Current Assets** (cash, receivables) show your short-term liquidity
- **Current Liabilities** (payables, credit cards) show your short-term obligations
- **Working Capital** = Current Assets - Current Liabilities
- **Retained Earnings** accumulates your net income over time

### Tips
- Run as of the end of each month or quarter
- Compare to prior periods to track growth
- If the balance sheet doesn't balance, there may be a data entry error — check the Trial Balance report
`,
  },
  {
    id: 'budget-vs-actual',
    title: 'Budget vs. Actual Report',
    category: 'Reports',
    summary: 'How to create budgets and compare them to actual spending.',
    body: `
## Budget vs. Actual

The Budget vs. Actual report compares your planned spending to what actually happened.

### Setting Up a Budget
1. Go to **Budgets** in the sidebar
2. Select the **year** for the budget
3. Click **Create Budget for {year}**, or open the existing budget for that year
4. Enter monthly amounts for each account
5. Click **Save**

Each client file can have one budget per fiscal year. If a budget for that year already exists, you are told its name and asked to open that budget or pick another year. The existing budget may have been made in another company of the same client file, or as a tag budget.

### Running the Report
1. Go to **Reports > Budget vs. Actual**
2. Select the budget and date range
3. The report shows three columns per account:
   - **Budget** — what you planned
   - **Actual** — what was recorded
   - **Variance** — the difference (favorable or unfavorable)

### Tips
- Start with your largest expense categories
- Update budgets quarterly if your business changes significantly
- Use the variance column to identify areas that need attention
`,
  },

  // ─── Settings ─────────────────────────────────────────────────
  {
    id: 'email-smtp-setup',
    title: 'Configuring Email (SMTP)',
    category: 'Settings',
    summary: 'How to set up outbound email for sending invoices and notifications.',
    body: `
## Configuring Email (SMTP)

Email settings allow Vibe MyBooks to send invoices and other notices. Nothing is emailed until this is set up: sending an invoice then shows an error and the invoice stays unsent.

### Setup
1. Go to **Settings > Email (SMTP)**
2. Enter your SMTP server details:
   - **Host** — your email provider's SMTP server (e.g., smtp.gmail.com)
   - **Port** — usually 587 (TLS) or 465 (SSL)
   - **Username** — your full email address (e.g., you@gmail.com — Gmail rejects a bare username)
   - **Password** — your email password or app-specific password (Gmail requires an App Password)
   - **From Address** — the email address that appears as the sender
3. Click **Test Connection** to verify
4. Click **Save Email Settings**

### Per-Company Settings
SMTP is configured per company. Each company can use its own email server so invoices and notifications come from the correct sender address.

### Common SMTP Providers
| Provider | Host | Port |
|----------|------|------|
| Gmail | smtp.gmail.com | 587 |
| Outlook/365 | smtp.office365.com | 587 |
| Yahoo | smtp.mail.yahoo.com | 587 |
| Amazon SES | email-smtp.us-east-1.amazonaws.com | 587 |

### Using Gmail
Gmail needs two things beyond the host and port above:

**1. The username must be your full email address** — enter \`you@gmail.com\`, not just \`you\`. Gmail rejects a bare username with "535 BadCredentials".

**2. The password must be an App Password** — a 16-character password Google generates specifically for apps like this one. Your regular account password will not work; Gmail rejects it with the same 535 error.

To get an App Password:
1. Turn on **2-Step Verification**: go to [myaccount.google.com/security](https://myaccount.google.com/security) and enable it under "How you sign in to Google". App Passwords are only offered on accounts with 2-Step Verification turned on.
2. Open [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) (or Google Account > Security > 2-Step Verification > App Passwords).
3. Type a name such as "Vibe MyBooks" and click **Create**.
4. Google shows a 16-character password (displayed in groups of four — the spaces don't matter). Copy it now; it is shown only once. If you lose it, just create a new one.
5. Paste it into the **Password** field here, set **From Address** to the same Gmail address, click **Test Connection**, then **Save Email Settings**.

If you later change your Google password or turn off 2-Step Verification, the App Password may be revoked — generate a new one and update it here.
`,
  },
  {
    id: 'tags-categorization',
    title: 'Using Tags',
    category: 'Settings',
    summary: 'Organize transactions with custom tags for flexible categorization.',
    body: `
## Using Tags

Tags provide an extra dimension of categorization beyond accounts. Use them to track projects, departments, locations, or any custom grouping.

### Tag Groups
Tags are organized into groups. For example:
- **Department** — Sales, Marketing, Engineering
- **Project** — Project Alpha, Project Beta
- **Location** — Office, Remote, Field

### Creating Tags
1. Go to **Tags** in the sidebar (or **Settings > Tags**)
2. Create a **Tag Group** first (e.g., "Department")
3. Add tags within the group (e.g., "Sales", "Marketing")

Deleting a tag group asks for confirmation first.

### Applying Tags
- When creating or editing any transaction, you'll see a **Tags** field
- Select one or more tags from any group
- Tags are optional — you can use them on some transactions and not others

### Reporting
Tags can be used to filter and group reports, giving you insights like:
- Total expenses by department
- Revenue by project
- Spending by location

### Filtering Reports by Tags
Every tag-aware report has a tag filter in its filter bar:
- Pick a tag from the dropdown to add it to the filter — each selected tag appears as a chip
- Select **multiple tags** to see activity matching *any* of them
- Click the **X** on a chip to remove that tag from the filter

### Profit and Loss by Tag (Column View)
On the Profit and Loss report, after selecting one or more tags, choose
**By Tag (column per tag)** in the comparison dropdown to get one column
per selected tag plus a Total column. Clicking an amount drills into the
transactions for that account, period, and tag. The column view requires
an explicit tag selection — it's unavailable when the filter shows All Tags.
`,
  },
  {
    id: 'backup-restore',
    title: 'Backup and Restore',
    category: 'Settings',
    summary: 'How to create backups and restore your data.',
    body: `
## Backup and Restore

Regular backups protect your financial data against accidental loss.

### Creating a Backup
1. Go to **Settings > Backup & Restore**
2. Click **Create Backup**
3. A database snapshot is created and available for download

### Restoring from Backup
1. Go to **Settings > Backup & Restore**
2. Click **Restore**
3. Select a backup file
4. Confirm the restore — **this replaces all current data**

### Automatic Backups
The system administrator can configure automatic backup schedules under **Admin > System Settings**:
- **Daily** — backup every day
- **Weekly** — backup every week
- **Monthly** — backup every month

### Tips
- Always create a backup before making major changes (importing data, year-end close, etc.)
- Store backup files in a separate location (external drive, cloud storage)
- Test restoring a backup periodically to ensure they work
`,
  },
  {
    id: 'exporting-data',
    title: 'Exporting Data',
    category: 'Settings',
    summary: 'How to export your transactions, journal lines, contacts, items, tags and chart of accounts to CSV.',
    body: `
## Exporting Data

Your books are yours. Export them at any time as plain CSV files for spreadsheets, tax
preparation, or migration to another system.

### Available Exports
Go to **Settings > Export Data**, choose **All dates** or a **Date range**, and click
**Prepare Export**. You then download any of six files:

- **Chart of Accounts** (\`accounts.csv\`) — every account with number, type, detail type, parent account and balance
- **Contacts** (\`contacts.csv\`) — customers and vendors with billing and shipping addresses, payment terms, tax ID and 1099 flag
- **Products & Services** (\`items.csv\`) — each item with unit price, income account and taxable flag
- **Tags** (\`tags.csv\`) — tag groups and tags (the QuickBooks "Class" equivalent)
- **Transactions** (\`transactions.csv\`) — one row per document (invoice, bill, check, deposit, journal entry) with total, status and contact
- **Journal Lines** (\`journal_lines.csv\`) — one row per posting with date, type, number, contact, account, debit, credit, memo and tag. This is the file to use to rebuild your general ledger elsewhere.

### Date range
The date range applies to **Transactions** and **Journal Lines** only. Accounts, contacts,
items and tags are master data and always export in full. Leave either date blank for an
open-ended range. Dated downloads are named with the range, for example
\`journal_lines_2025-01-01_to_2025-12-31.csv\`.

### Format
All exports are CSV with a header row, UTF-8 encoded, and open in Microsoft Excel, Google
Sheets, LibreOffice Calc or any text editor. Cells that begin with a formula character are
prefixed with an apostrophe so a malicious contact name cannot run as a formula.

### Who can export
Exporting the whole ledger needs the **company settings** permission. Read-only members and
external client users do not see this page.

### Other ways to get data out
- Every report has a **CSV** button; the **Transaction List** and **General Ledger** reports are the quickest way to export one account or one period
- Each account register has a download icon for that account's activity with running balance
- **Settings > Export Company Data** produces an encrypted \`.vmx\` file that another MyBooks install can restore completely, attachments included
- **Settings > Audit Log** exports the change history
`,
  },

  // ─── Accounting Concepts ──────────────────────────────────────
  {
    id: 'double-entry-accounting',
    title: 'Double-Entry Accounting',
    category: 'Accounting Concepts',
    summary: 'The fundamental principle behind Vibe MyBooks and all professional bookkeeping.',
    body: `
## Double-Entry Accounting

Vibe MyBooks uses double-entry accounting — the standard for all professional bookkeeping.

### The Core Principle
Every transaction affects at least two accounts. For every debit, there must be an equal and opposite credit. This ensures your books always balance.

### Example: Paying Rent
When you pay $1,000 rent by check:
- **Debit** Rent Expense $1,000 (expense increases)
- **Credit** Checking Account $1,000 (asset decreases)

The total debits ($1,000) equal the total credits ($1,000).

### Example: Receiving Payment
When a customer pays a $500 invoice:
- **Debit** Payments Clearing $500 (asset increases)
- **Credit** Accounts Receivable $500 (asset decreases)

### Why It Matters
- **Accuracy** — errors are caught because the books must balance
- **Completeness** — every transaction is fully recorded
- **Auditability** — there's always a trail showing where money came from and went

### Don't Worry
Vibe MyBooks handles the debits and credits automatically. When you record an expense, deposit, or invoice, the system creates the correct journal entries behind the scenes. You only need to understand double-entry if you're creating manual journal entries.
`,
  },
  {
    id: 'account-types-explained',
    title: 'Account Types Explained',
    category: 'Accounting Concepts',
    summary: 'What each account type means and how they interact.',
    body: `
## Account Types Explained

Understanding account types helps you categorize transactions correctly.

### Assets (what you own)
Money and things of value. Includes bank accounts, accounts receivable, equipment, and inventory.
- **Normal balance: Debit**
- Increases with debits, decreases with credits

### Liabilities (what you owe)
Debts and obligations. Includes accounts payable, credit cards, loans, and taxes owed.
- **Normal balance: Credit**
- Increases with credits, decreases with debits

### Equity (owner's stake)
The owner's investment in the business plus accumulated profits.
- **Normal balance: Credit**
- Includes Owner's Equity, Owner's Draw, and Retained Earnings

### Revenue (money earned)
Income from sales and services.
- **Normal balance: Credit**
- Increases with credits (when you make a sale)

### Expenses (money spent)
Costs of running the business.
- **Normal balance: Debit**
- Increases with debits (when you incur a cost)

### The Relationship
At any point in time: **Assets = Liabilities + Equity + (Revenue - Expenses)**

Revenue and expenses eventually flow into Retained Earnings (equity) at year-end, keeping the fundamental equation in balance.
`,
  },
  {
    id: 'debits-and-credits',
    title: 'Understanding Debits and Credits',
    category: 'Accounting Concepts',
    summary: 'A simple guide to when accounts are debited vs. credited.',
    body: `
## Understanding Debits and Credits

Debits and credits can be confusing at first. Here's a simple reference.

### Quick Reference

| Account Type | Debit (+) | Credit (-) |
|-------------|-----------|------------|
| **Asset** | Increase | Decrease |
| **Expense** | Increase | Decrease |
| **Liability** | Decrease | Increase |
| **Revenue** | Decrease | Increase |
| **Equity** | Decrease | Increase |

### Memory Aid
**DEA-LER**: **D**ebits increase **E**xpenses and **A**ssets. Credits increase **L**iabilities, **E**quity, and **R**evenue.

### Common Transactions

**You buy office supplies for $50 cash:**
| Account | Debit | Credit |
|---------|-------|--------|
| Office Supplies (Expense) | $50 | |
| Checking (Asset) | | $50 |

**A customer pays you $200:**
| Account | Debit | Credit |
|---------|-------|--------|
| Checking (Asset) | $200 | |
| Sales Revenue | | $200 |

**You take out a $5,000 loan:**
| Account | Debit | Credit |
|---------|-------|--------|
| Checking (Asset) | $5,000 | |
| Bank Loan (Liability) | | $5,000 |

### In Vibe MyBooks
You rarely need to think about debits and credits directly. The transaction forms (Expense, Deposit, Invoice, etc.) handle this automatically. Debits and credits only come into play when creating **Journal Entries**.
`,
  },

  // ─── API & Integrations ───────────────────────────────────
  {
    id: 'api-getting-started',
    title: 'Getting Started with the API',
    category: 'API & Integrations',
    summary: 'How to authenticate and make your first API call.',
    body: `
## Getting Started with the API

Vibe MyBooks provides a REST API (v2) for external integrations, automation, and custom reporting.

### Base URL
All API v2 endpoints are under:
\`\`\`
https://your-server/api/v2/
\`\`\`

### Authentication

Two authentication methods are supported:

**API Key (recommended for integrations):**
1. Go to **Settings > API Keys**
2. Click **Generate Key** (only the company owner or a super admin can; see *Managing API Keys*)
3. Copy the key (shown only once)
4. Include it in every request:
\`\`\`
X-API-Key: YOUR_API_KEY
\`\`\`

**JWT Bearer Token (for web/mobile apps):**
1. Call \`POST /api/v1/auth/login\` with email and password
2. Use the returned \`accessToken\`:
\`\`\`
Authorization: Bearer eyJhbG...
\`\`\`

### Your First API Call

Test your authentication:
\`\`\`
curl -H "X-API-Key: YOUR_API_KEY" https://your-server/api/v2/me
\`\`\`

This returns your user info, active tenant, and companies.

### Rate Limiting
- **100 requests per minute** per API key
- Exceeding the limit returns HTTP 429

### Interactive Documentation
Full Swagger documentation with "Try it out" is available at:
\`\`\`
https://your-server/api/docs/
\`\`\`
`,
  },
  {
    id: 'api-endpoints-reference',
    title: 'API Endpoints Reference',
    category: 'API & Integrations',
    summary: 'Complete list of available API v2 endpoints.',
    body: `
## API Endpoints Reference

### Context
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/me | Current user, tenant, and companies |
| GET | /api/v2/tenants | List accessible tenants |
| POST | /api/v2/tenants/switch | Switch active tenant |
| GET | /api/v2/docs | Self-describing endpoint inventory |

### Chart of Accounts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/accounts | List all accounts |
| GET | /api/v2/accounts/:id | Get account detail |
| POST | /api/v2/accounts | Create an account |

### Contacts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/contacts | List contacts |
| GET | /api/v2/contacts/:id | Get contact detail |
| POST | /api/v2/contacts | Create a contact |

### Transactions
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/transactions | List/search (filters: txnType, status, contactId, accountId, tagId, startDate, endDate, search) |
| GET | /api/v2/transactions/:id | Get transaction with journal lines |
| POST | /api/v2/transactions | Create (expense, deposit, transfer, journal_entry, cash_sale) |
| POST | /api/v2/transactions/:id/void | Void with reversing entry |
| POST | /api/v2/transactions/:id/tags | Replace tag set on a transaction |

### Invoices
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/invoices | List invoices |
| GET | /api/v2/invoices/:id | Get invoice detail |
| POST | /api/v2/invoices | Create invoice |
| PUT | /api/v2/invoices/:id | Update invoice |

### Bills (Accounts Payable)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/bills | List bills (filters: contactId, billStatus, overdueOnly, search) |
| GET | /api/v2/bills/payable | Unpaid bills with balance due |
| GET | /api/v2/bills/:id | Get bill with journal lines |
| POST | /api/v2/bills | Create bill |
| PUT | /api/v2/bills/:id | Update bill |
| POST | /api/v2/bills/:id/void | Void bill |

### Bill Payments
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/bill-payments | List bill payments |
| GET | /api/v2/bill-payments/:id | Get bill payment detail |
| POST | /api/v2/bill-payments | Pay one or more bills (apply vendor credits optional) |
| POST | /api/v2/bill-payments/:id/void | Void bill payment |

### Vendor Credits
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/vendor-credits | List vendor credits |
| GET | /api/v2/vendor-credits/available/:vendorId | Credits with remaining balance for a vendor |
| GET | /api/v2/vendor-credits/:id | Get credit detail |
| POST | /api/v2/vendor-credits | Create vendor credit |
| POST | /api/v2/vendor-credits/:id/void | Void credit |

### Customer Payments
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/v2/payments/receive | Record a payment and apply to open invoices |
| GET | /api/v2/payments/open-invoices/:customerId | Open invoices for applications |

### Checks
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/checks | List written checks |
| GET | /api/v2/checks/print-queue | Checks queued for printing |
| POST | /api/v2/checks | Write a check |

### Recurring Transactions
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/recurring | List schedules |
| POST | /api/v2/recurring | Create schedule from template transaction |
| PUT | /api/v2/recurring/:id | Update schedule |
| DELETE | /api/v2/recurring/:id | Deactivate schedule |
| POST | /api/v2/recurring/:id/post-now | Post next occurrence immediately |

### Budgets
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/budgets | List budgets |
| GET | /api/v2/budgets/:id | Get budget detail |
| GET | /api/v2/budgets/:id/lines | Monthly budget lines per account |
| GET | /api/v2/budgets/:id/vs-actual | Budget vs Actual report |

### Dashboard
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/dashboard/snapshot | Financial snapshot |
| GET | /api/v2/dashboard/trend | Revenue/expense trend (?months) |
| GET | /api/v2/dashboard/cash-position | Cash across bank accounts |
| GET | /api/v2/dashboard/receivables | AR summary with aging buckets |
| GET | /api/v2/dashboard/payables | AP summary with aging buckets |
| GET | /api/v2/dashboard/action-items | Overdue invoices, bills due, pending feed items |

### Tags
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/tags | List tags (filters: group_id, is_active, search) |
| GET | /api/v2/tags/groups | List tag groups |
| POST | /api/v2/tags | Create tag |

### Banking
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/banking/connections | List Plaid / manual connections |
| GET | /api/v2/banking/feed | List bank feed items |
| GET | /api/v2/banking/feed/:id/match-candidates | Suggest matching transactions |
| PUT | /api/v2/banking/feed/:id/categorize | Create transaction from feed item |
| PUT | /api/v2/banking/feed/:id/match | Link feed item to existing transaction |
| PUT | /api/v2/banking/feed/:id/exclude | Exclude from ledger |
| POST | /api/v2/banking/feed/bulk-approve | Bulk-apply AI suggestions |
| GET | /api/v2/banking/reconciliations | Reconciliation history (?account_id) |
| POST | /api/v2/banking/reconciliations | Start a reconciliation session |
| GET | /api/v2/banking/reconciliations/:id | Get reconciliation detail |

### Attachments
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/attachments | List attachment metadata (?attachableType, ?attachableId) |
| GET | /api/v2/attachments/:id | Single attachment metadata |

> Uploads (multipart/form-data) still go through POST /api/v1/attachments.

### Items
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v2/items | List items/products |
| POST | /api/v2/items | Create item |

### Reports
| Method | Endpoint | Parameters |
|--------|----------|------------|
| GET | /api/v2/reports/trial-balance | start_date, end_date |
| GET | /api/v2/reports/profit-loss | start_date, end_date, basis |
| GET | /api/v2/reports/balance-sheet | as_of_date, basis |
| GET | /api/v2/reports/cash-flow | start_date, end_date |
| GET | /api/v2/reports/general-ledger | start_date, end_date |
| GET | /api/v2/reports/ar-aging | as_of_date |
| GET | /api/v2/reports/expense-by-vendor | start_date, end_date |
| GET | /api/v2/reports/expense-by-category | start_date, end_date |
| GET | /api/v2/reports/vendor-balance | — |
| GET | /api/v2/reports/customer-balance | — |
| GET | /api/v2/reports/1099-vendor-summary | year |
| GET | /api/v2/reports/sales-tax-liability | start_date, end_date |
| GET | /api/v2/reports/check-register | account_id, start_date, end_date |

### What's still v1-only
File uploads (multipart), Plaid link-token minting, reconciliation line
updates/complete/undo, check print batch, bank rules, batch entry,
import/export, backup, admin, AI chat, and estimates. Hit the corresponding
\`/api/v1/*\` route or inspect \`packages/api/src/routes/\` for the shape.
`,
  },
  {
    id: 'api-creating-transactions',
    title: 'Creating Transactions via API',
    category: 'API & Integrations',
    summary: 'How to create expenses, deposits, transfers, and journal entries through the API.',
    body: `
## Creating Transactions via API

Use \`POST /api/v2/transactions\` with a \`txnType\` field to specify the transaction type.

### Expense
\`\`\`json
{
  "txnType": "expense",
  "txnDate": "2026-04-01",
  "payFromAccountId": "uuid-of-bank-account",
  "contactId": "uuid-of-vendor",
  "memo": "Office supplies",
  "lines": [
    { "expenseAccountId": "uuid-of-expense-account", "amount": "150.00", "description": "Paper and ink" }
  ]
}
\`\`\`

### Deposit
\`\`\`json
{
  "txnType": "deposit",
  "txnDate": "2026-04-01",
  "depositToAccountId": "uuid-of-bank-account",
  "revenueAccountId": "uuid-of-revenue-account",
  "amount": "500.00",
  "memo": "Client payment"
}
\`\`\`

### Transfer
\`\`\`json
{
  "txnType": "transfer",
  "txnDate": "2026-04-01",
  "fromAccountId": "uuid-checking",
  "toAccountId": "uuid-savings",
  "amount": "1000.00"
}
\`\`\`

### Journal Entry
\`\`\`json
{
  "txnType": "journal_entry",
  "txnDate": "2026-04-01",
  "memo": "Depreciation entry",
  "lines": [
    { "accountId": "uuid-depreciation-expense", "debit": "500.00", "credit": "0" },
    { "accountId": "uuid-accum-depreciation", "debit": "0", "credit": "500.00" }
  ]
}
\`\`\`

### Cash Sale
\`\`\`json
{
  "txnType": "cash_sale",
  "txnDate": "2026-04-01",
  "contactId": "uuid-customer",
  "depositToAccountId": "uuid-bank-or-clearing",
  "lines": [
    {
      "accountId": "uuid-revenue",
      "description": "T-shirt",
      "quantity": "2",
      "unitPrice": "15.00",
      "isTaxable": true,
      "taxRate": "0.0825"
    }
  ]
}
\`\`\`

### Bill (Accounts Payable)
Use \`POST /api/v2/bills\` (not \`/transactions\`). A bill debits the expense
account(s) and credits Accounts Payable.
\`\`\`json
{
  "contactId": "uuid-vendor",
  "txnDate": "2026-04-10",
  "dueDate": "2026-05-10",
  "paymentTerms": "net_30",
  "vendorInvoiceNumber": "INV-99123",
  "lines": [
    { "accountId": "uuid-expense", "amount": "1250.00", "description": "Office supplies" }
  ]
}
\`\`\`

### Pay Bills
\`POST /api/v2/bill-payments\`:
\`\`\`json
{
  "bankAccountId": "uuid-bank",
  "txnDate": "2026-04-12",
  "method": "ach",
  "bills": [ { "billId": "uuid-bill", "amount": "1250.00" } ],
  "credits": [ { "creditId": "uuid-vc", "billId": "uuid-bill", "amount": "50.00" } ]
}
\`\`\`
Methods: check, check_handwritten, ach, credit_card, cash, other. Setting
\`printLater: true\` queues a check for batch printing.

### Vendor Credit
\`POST /api/v2/vendor-credits\`:
\`\`\`json
{
  "contactId": "uuid-vendor",
  "txnDate": "2026-04-11",
  "lines": [ { "accountId": "uuid-expense", "amount": "75.00" } ]
}
\`\`\`

### Customer Payment
\`POST /api/v2/payments/receive\`. Sum of \`applications\` must equal
\`amount\`.
\`\`\`json
{
  "customerId": "uuid-customer",
  "date": "2026-04-12",
  "amount": "1500.00",
  "depositTo": "uuid-bank-or-clearing",
  "paymentMethod": "check",
  "applications": [
    { "invoiceId": "uuid-inv-1", "amount": "1000.00" },
    { "invoiceId": "uuid-inv-2", "amount": "500.00" }
  ]
}
\`\`\`

### Check
\`POST /api/v2/checks\`. \`sum(lines.amount) === amount\` is enforced.
\`\`\`json
{
  "bankAccountId": "uuid-bank",
  "txnDate": "2026-04-10",
  "amount": "2500.00",
  "payeeNameOnCheck": "Acme Property LLC",
  "contactId": "uuid-vendor (optional)",
  "printLater": false,
  "lines": [ { "accountId": "uuid-expense", "amount": "2500.00" } ]
}
\`\`\`

### Voiding
\`POST /api/v2/transactions/:id/void\` with \`{ "reason": "..." }\` creates a
reversing entry. The original is marked \`status: "void"\` but never deleted.
Bills, bill payments, and vendor credits also expose type-specific void
endpoints (\`POST /bills/:id/void\`, etc.).

### Tagging
\`POST /api/v2/transactions/:id/tags\` with \`{ "tagIds": ["uuid", ...] }\`
replaces the full tag set on the transaction.

### Important Notes
- All transactions must balance (total debits = total credits)
- Amounts are strings to preserve decimal precision
- Transactions respect the lock date — dates on or before the lock date are rejected
- The response includes the created transaction with its ID and journal lines
`,
  },
  {
    id: 'api-reports',
    title: 'Pulling Reports via API',
    category: 'API & Integrations',
    summary: 'How to retrieve financial reports programmatically.',
    body: `
## Pulling Reports via API

All report endpoints return JSON data that can be consumed by spreadsheets, dashboards, or automation tools.

### Trial Balance
\`\`\`
GET /api/v2/reports/trial-balance?start_date=2026-01-01&end_date=2026-12-31
\`\`\`
Returns each account's total debits and credits. Revenue/expense accounts show only the current fiscal year (virtual year-end closing applied).

### Profit & Loss
\`\`\`
GET /api/v2/reports/profit-loss?start_date=2026-01-01&end_date=2026-03-31&basis=accrual
\`\`\`
Returns revenue, expenses, and net income for the period. Supports \`accrual\` or \`cash\` basis.

### Balance Sheet
\`\`\`
GET /api/v2/reports/balance-sheet?as_of_date=2026-03-31&basis=accrual
\`\`\`
Returns assets, liabilities, and equity as of a specific date. Automatically computes retained earnings from prior fiscal years.

### Cash Flow
\`\`\`
GET /api/v2/reports/cash-flow?start_date=2026-01-01&end_date=2026-03-31
\`\`\`

### General Ledger
\`\`\`
GET /api/v2/reports/general-ledger?start_date=2026-01-01&end_date=2026-03-31
\`\`\`

### AR Aging
\`\`\`
GET /api/v2/reports/ar-aging?as_of_date=2026-04-14
\`\`\`
Per-customer open invoice totals bucketed current / 1-30 / 31-60 / 61-90 / 90+.

### Expense by Vendor / Category
\`\`\`
GET /api/v2/reports/expense-by-vendor?start_date=...&end_date=...
GET /api/v2/reports/expense-by-category?start_date=...&end_date=...
\`\`\`
Spend totals grouped by vendor (contact) or expense account.

### Vendor / Customer Balance
\`\`\`
GET /api/v2/reports/vendor-balance
GET /api/v2/reports/customer-balance
\`\`\`
Point-in-time outstanding AP/AR per contact.

### 1099 Vendor Summary
\`\`\`
GET /api/v2/reports/1099-vendor-summary?year=2025
\`\`\`
Year-to-date payments per 1099-reportable vendor, ready for 1099-NEC filing.

### Sales Tax Liability
\`\`\`
GET /api/v2/reports/sales-tax-liability?start_date=...&end_date=...
\`\`\`
Collected vs owed by jurisdiction.

### Check Register
\`\`\`
GET /api/v2/reports/check-register?account_id=<bank>&start_date=...&end_date=...
\`\`\`
Chronological list of checks (cleared + outstanding) for a bank account.

### Scoping by Company
Every report endpoint accepts \`?scope=consolidated\` to aggregate across all
companies in the tenant. Omitting \`scope\` (or anything else) scopes to the
active company set by \`X-Company-Id\`.

### Tips
- All date parameters use \`YYYY-MM-DD\` format
- Omitting dates defaults to the current calendar year
- Reports respect the active tenant — switch tenants with \`POST /api/v2/tenants/switch\` if needed
- Reports return the same data as the web UI — no differences in calculation
`,
  },
  {
    id: 'api-multi-tenant',
    title: 'Working with Multiple Tenants',
    category: 'API & Integrations',
    summary: 'How to access multiple companies and switch between tenants via the API.',
    body: `
## Working with Multiple Tenants

If your account has access to multiple tenants (e.g., accountants managing multiple clients), the API lets you switch between them.

### List Your Tenants
\`\`\`
GET /api/v2/tenants
\`\`\`
Returns:
\`\`\`json
{
  "tenants": [
    { "tenantId": "uuid-1", "tenantName": "My Company", "role": "owner" },
    { "tenantId": "uuid-2", "tenantName": "Client ABC", "role": "accountant" }
  ]
}
\`\`\`

### Switch Tenant
\`\`\`
POST /api/v2/tenants/switch
{ "tenantId": "uuid-2" }
\`\`\`
Returns new JWT tokens scoped to the target tenant. Use the new tokens for subsequent requests.

### API Keys and Tenants
Each API key is scoped to the tenant where it was created. To access multiple tenants programmatically, either:
- Generate a separate API key in each tenant
- Use JWT auth with tenant switching

### Company Context
Within a tenant, you may have multiple companies. Set the active company with the \`X-Company-Id\` header:
\`\`\`
X-Company-Id: uuid-of-company
\`\`\`
If omitted, the default company is used.
`,
  },
  {
    id: 'api-keys-management',
    title: 'Managing API Keys',
    category: 'API & Integrations',
    summary: 'Who can generate an API key, what a key can do, and how to revoke one.',
    body: `
## Managing API Keys

API keys provide secure, long-lived authentication for external tools and integrations.

### Who Can Do What
- **Generate a key**: the company owner (the owner of the company you are working in), or a super admin. Everyone else sees the note "Only the company owner can generate API keys. Ask the owner to create one for you." and no **Generate Key** button.
- **Revoke a key**: the owner, a super admin, or the person who created that key.
- A key works with the access of the person who made it. The last step says so, for example "This key works with Owner access".

### Generating a Key
1. Go to **Settings > API Keys**
2. Click **Generate Key**
3. **Step 1:** Enter a name (e.g., "Claude Desktop", "Zapier", "Custom Dashboard")
4. **Step 2:** Select permissions (scopes):
   - **Full Access** — everything the person who makes the key can do. Pick narrower permissions to limit it
   - **Read Only** — view data and run reports, no modifications
   - **Write** — create and update transactions
   - **Reports Only** — run financial reports
   - **Banking** — bank feed and connection access
   - **Invoicing** — invoice and payment management
   - **Practice: view** — close review, client requests and other Practice information
   - **Practice: changes** — make Practice changes and contact clients. It includes view
   - Full Access includes both Practice permissions
5. **Step 3:** Set expiration (optional — 30 days, 90 days, 1 year, or never)
6. **Step 4:** Copy the key immediately — it will not be shown again
7. Download as .env file for easy integration

### Security Best Practices
- **Never share keys** in public repositories, emails, or chat
- **Use descriptive names** so you know which integration uses which key
- **Revoke unused keys** — if an integration is decommissioned, revoke its key
- **Rotate periodically** — generate a new key and revoke the old one
- Keys can optionally have an expiration date

### Revoking a Key
1. Go to **Settings > API Keys**
2. Click the trash icon next to the key
3. Confirm revocation

Revoked keys immediately stop working. Any integration using that key will receive a 401 error. A revoked key can never be turned back on; make a new key instead.

Keys are also revoked automatically when the person who created them is deactivated on **Settings > Team** for that company.

### API Key vs JWT
| Feature | API Key | JWT |
|---------|---------|-----|
| Best for | Scripts, integrations, automation | Web/mobile apps |
| Expiry | Optional (or never) | 15 minutes |
| Refresh | Not needed | Via refresh token |
| Tenant | Fixed to one tenant | Can switch tenants |
| Super admin | No | Yes |
`,
  },

  // ─── Security ────────────────────────────────────────────────
  {
    id: 'screen-sharing',
    title: 'Get Help (Screen Sharing)',
    category: 'Security',
    summary: 'Ask your accounting firm to look at your MyBooks screen, safely and view-only.',
    body: `
## Get Help

If your company works with an accounting firm in MyBooks, and the firm has turned on Help, a **Get help** button shows at the top of every page during the firm's help hours. Click it, and the first person free at the firm sees your MyBooks screen live, so they can walk you through what you are doing. They can look and point, never click or type.

### What the firm can and cannot see
- **Only this MyBooks browser tab.** Never your desktop, other tabs, or other programs.
- Everything you **type is masked** before it leaves your computer, and Social Security, EIN, bank routing, card and account numbers on the page are hidden.
- Password, security, API-key, and user-administration screens are **blocked entirely**; the viewer sees a placeholder.
- Nothing is ever recorded. When the session ends, nothing of your screen is kept.

### Asking for help
1. Click **Get help** and read what will be shared, then click **Ask for help**.
2. A card at the bottom right shows how long you have waited. Your screen is not sent to anyone until a staff member joins. You can **Cancel** at any time.
3. When someone joins, a banner at the top shows their name (and a colleague's, if they invite one). When they click on your screen you see where they are pointing.
4. Click **Stop** in the banner to end the session. It also ends after 90 seconds without activity, or when you close the tab.

### When no one is free
If no one joins within 10 minutes, MyBooks shows the firm's phone and email, and you can leave a short note asking for a callback. Don't put account numbers or tax IDs in the note.

### For firm staff
Requests appear in **Firm > Help**, with a count in the sidebar and a browser notification if you allow them. Firm admins and staff can join; read-only members see the queue and the log. A firm admin sets the help hours, closed dates and contact details under **Firm > Help > Settings**. Every request is kept in the Help log for one year.
`,
  },
  {
    id: 'two-factor-auth',
    title: 'Two-Factor Authentication (2FA)',
    category: 'Security',
    summary: 'Set up and manage two-factor authentication to protect your account.',
    body: `
## Two-Factor Authentication (2FA)

2FA adds an extra verification step when you log in, protecting your account even if your password is compromised.

### Enabling 2FA
1. Go to **Settings > Security (2FA)**
2. Click **Enable 2FA**
3. Save the 10 recovery codes shown (each can only be used once)
4. Add at least one verification method

### Verification Methods

**Authenticator App (TOTP)** — Scan a QR code with Google Authenticator, Authy, etc.

**Email Code** — Codes sent to your account email at login.

**Text Message (SMS)** — Enter your phone number and verify. Requires admin to configure SMS provider in System Settings.

### Preferred Method
If you have multiple methods, choose which appears first at login using the **Preferred Method** dropdown.

### Recovery Codes
Each code is single-use. Store them securely. Regenerate when running low (requires password).

### Every Sign-In Asks for the Code
When 2FA is on, every sign-in with your password asks for the second step. There is no option to skip it on a device you use often.

If an earlier version remembered devices for you, **Settings > Security (2FA)** shows a **Remembered devices** box. Those devices no longer skip anything. Click **Remove all** to clear them.

### Disabling 2FA
Click **Disable Two-Factor Authentication** (requires password). Clears all methods and codes.
`,
  },
  {
    id: 'changing-password',
    title: 'Changing Your Password',
    category: 'Security',
    summary: 'Change your password while logged in, or recover access when locked out.',
    body: `
## Changing Your Password

### While Logged In
1. Go to **Settings > Security (2FA)**
2. In the **Password** card, enter your current password and the new one (at least 12 characters)
3. Click **Change Password**

For your protection, changing your password signs you out on every other device — only the browser you changed it from stays signed in. Passwords that have appeared in known data breaches are rejected; pick something unique.

### Forgot Your Password?
Use **Forgot your password?** on the login page to email yourself a reset link (valid for 1 hour).

A completed reset also unlocks an account that was locked after too many failed sign-ins. Sign in with the new password straight away; no administrator is needed. (An administrator can still unlock an account with **Unlock** on **Settings > Team**.) The unlock is written to the audit log.

### Too Many Attempts
After too many failed sign-ins for one account, the login page shows "Too many login attempts for this account. Wait 15 minutes or use password recovery." Wait, or reset your password.

### Owner-Sent Reset
Whoever manages the team (see *Team Members & Roles*) can send any team member a password-reset email from **Settings > Team** with the **Reset** button on the user's row. They never see or set the password itself.
`,
  },
  {
    id: 'team-roles',
    title: 'Team Members & Roles',
    category: 'Security',
    summary: 'Invite team members, change their roles, deactivate someone, and understand what each role and permission allows.',
    body: `
## Team Members & Roles

Manage who can access your books in **Settings > Team**. The team is managed by the company owner, a super admin, or a member of your accounting firm who has been given the Team management right. Other people do not see the buttons that change it.

### Roles
- **Owner** — full control, including team and permission management
- **Accountant** — full access to the books
- **Bookkeeper** — full access by default, restrictable via permission templates
- **Read-only** — can view everything but change nothing

### Inviting a User
Click **Invite User**, choose Internal (your team) or External (an outside collaborator such as a client), and pick a role.

When you choose External, the Role box is set to **Read-only**. Leave it there, then use the **Permissions** button on their row to grant exactly what they can see and do. If you pick Accountant or Bookkeeper for an external user instead, they have that role's access until you set their Permissions.

### Changing a Role
Click **Edit** on a user's row and pick a new role — this is also how you remove a read-only designation. Notes:
- You cannot change your own role
- A company must always keep at least one owner, so the last owner cannot be demoted
- Role changes take effect within about 15 minutes (the user's next sign-in refresh)
- For an external user, Edit has no role selector; manage their access with **Permissions** instead

### Deactivating
**Deactivate** on a user's row removes their access to this company without deleting the account. It asks first. **Reactivate** restores the access.

What Deactivate ends:
- The person is signed out of this company on their devices. A screen that is already open can keep working for up to 15 minutes
- They cannot sign in to this company again by any method: password, 2FA code, recovery code, passkey or login link
- API keys they created for this company are revoked. Reactivate does not bring the keys back; new keys have to be made
- AI apps they connected (MCP) can no longer open this company

What it does not end:
- If they work in other companies, they still sign in and land in one of those. Their connected apps keep working there
- If this was their only company, sign-in shows "Your access has been removed. Ask your administrator."

Other things to know:
- You cannot deactivate yourself, and the owner cannot be deactivated
- Deactivate and Reactivate are written to the audit log
- A person whose whole account was switched off by an administrator shows "Account deactivated by an administrator" in place of Reactivate. Only the system administrator can switch that account back on (**Admin > Users**)

### Permissions and Templates
A bookkeeper or an external user can be limited with **Permissions** on their row, or with a reusable set from **Permission Templates**. Each row of the permission grid can be View or Full. Deleting a template asks first: people who used it lose the access it gave and keep only the permissions set for them one by one.

The Practice screens have no row of their own. Each one follows an existing row. View opens the screen; Full is needed to change anything on it.

| Practice screen | Permission row it follows |
|---|---|
| Close Review, Uncategorized, Rules, Client Rules Overview | Banking |
| Accruals tab inside Close Review | Transactions |
| "Ask the client" buttons in Close Review, **Ask Client** on a transaction | Contacts (Full) |
| Receipts Inbox | Attachments |
| 1099 Center | Contacts |
| Client Portal, Reminders, document requests | Contacts |
| Report Builder | Reports |

A person limited by a template sees only the Practice screens whose row the template gives them. The other screens are not in the menu. Owners, accountants, super admins and bookkeepers with no template are not affected.

### Settings for people who can only view
Someone with Company Settings set to View can open Preferences, Company Profile, Invoice Template, Email (SMTP), Report Headings and Detail Types, but the Save, Add and Delete buttons are off, with the note "You can view these settings but not change them. Ask the company owner for the Company Settings permission." Backup & Restore, Export Data, Opening Balances, Export Company Data, Import Client Data, Remote Backups and File Storage need Company Settings set to Full; other people do not see those cards.

### Working with an accounting firm
If an outside accountant keeps your books, don't create a user for them by hand — use **Invite accountant** on the same page. That links your books to their firm and gives them access in one step. See *Inviting Your Accountant* and *Firms & Practice Staff*.
`,
  },
  {
    id: 'invite-accountant',
    title: 'Inviting Your Accountant',
    category: 'Settings',
    summary: 'Link your books to your accountant\'s firm with an emailed link or 8-character code.',
    body: `
## Inviting Your Accountant

If an accounting firm keeps your books, you can hand them access without creating a user or sharing a password. The firm's staff member accepts once, and your company is linked to their firm.

### Sending the invitation
1. Go to **Settings > Team** and find the **Your accountant** card (shown to the company owner, a super admin, or a firm member with the Integrations & payments right)
2. Click **Invite accountant** and enter your accountant's email address
3. They receive an email with an **Accept invitation** button and an **8-character code**

The invitation is valid for **14 days**. The card lists every invitation you have sent with its status (sent, viewed, accepted, expired, revoked). **Resend** issues a fresh link and code and restarts the clock — the old link stops working. **Revoke** cancels an invitation that has not been accepted yet.

Your accountant must already have a MyBooks account that belongs to an accounting firm. If they don't, ask them to get set up with their firm first, then resend.

### What accepting does
When your accountant accepts (by clicking the link, or by entering the code under **Firm > Join a client**):
- Your company is assigned to **their firm**. If it was previously managed by a different firm, that link is replaced.
- The accepting staff member gets **Accountant** access to your books.
- The firm's admins automatically get access too, so a colleague can cover for them.
- You receive an email confirming who accepted and which firm now manages your books.

Existing users on your Team page are not changed. You stay the owner and can still deactivate any user from **Settings > Team**.

### Troubleshooting
- **"This invitation has expired"** — send it again from the Your accountant card.
- **"Wrong account"** — the accountant is signed in with an address different from the one you invited. They should sign out and sign in with the invited address, or you can invite the address they use.
- **"Firm membership required"** — the accountant's account is not a member of a firm yet. A firm admin has to add them under **Firm > Staff** first.
`,
  },
  {
    id: 'firms-and-practice-staff',
    title: 'Firms & Practice Staff',
    category: 'Settings',
    summary: 'How accounting firms, firm roles, and automatic client access work for practice staff.',
    body: `
## Firms & Practice Staff

A **firm** groups practice staff and the client companies they manage. Firm membership is separate from the per-company roles on a Team page: a firm role says what you can do *inside the firm*, a company role says what you can do *inside one client's books*.

### Firm roles
- **firm_admin** — manages the firm: invites staff, sets their firm role, grants staff access to client companies, assigns and un-assigns clients, edits firm settings and integrations, authors firm-wide rules
- **firm_staff** — works clients they have been given access to; authors firm-scoped rules; reads the staff roster and the managed-client list
- **firm_readonly** — observes firm rules only; cannot see the staff roster or the managed-client list

### Automatic access for firm admins
Every active firm admin automatically has **Accountant** access to every company the firm manages, including companies added later (by assignment, by a client accepting an accountant invitation, or by creating a client company). Other staff are granted access per client from **Firm > Staff > Tenant access**. Unchecking a client there revokes access, and it stays revoked until re-granted.

### Member access rights
A firm admin can give any firm_admin or firm_staff member extra rights from **Firm > Staff > Access rights** (super admins can do the same from **Admin > Firms > Members**). Rights come in three groups:
- **Client settings** — on any client company the member already has access to, act as the owner for: *Team management* (invite, edit, unlock, deactivate users and set permissions, including owner role changes), *Integrations & payments* (Stripe keys, AI processing consent, "Invite my accountant"), *Check signatures* (the signature library), and *Screen share admin* (screen-sharing settings and session log).
- **Administration** — a delegated slice of the Admin area limited to the firm's own clients: *Tenant operations* (Admin > Tenants: feature flags, enable/disable, managing firm, chart-of-accounts template, retained earnings, system accounts, creating client companies) and *User support* (Admin > Users: create, unlock, send password reset, activate/deactivate, role, tenant and company access). Deleting data, impersonating users, typed password resets, system configuration, and super-admin changes always stay with the system administrator.
- **Tax Estimator** — *Tax Estimator: view taxpayers*: see Tax Estimator taxpayers that have no "Who can see this taxpayer" list (limited to taxpayers linked to clients the member can access while the firm's linked-clients setting is on). Without it a staff member sees only taxpayers whose list names them and unlinked taxpayers they created; access to a client alone no longer shows its taxpayers. Off by default for everyone.

New firm admins start with every right; firm_staff start with none; firm_readonly members can hold only *Tax Estimator: view taxpayers*. Editing a member shows whether they are **Using role defaults** or **Customized**; **Reset to role defaults** returns them to their role's standard set, and changing a member's firm role also resets their rights to the new role's defaults. Rights on the system-managed Default Practice firm can only be changed by a super admin. Delegated admin pages expire on the same schedule as super-admin sessions and ask for a fresh sign-in.

### Getting new clients
- **Client invites you** — the client owner uses *Invite accountant* on their Team page. Accept from the emailed link or under **Firm > Join a client** with the 8-character code. If you belong to more than one firm you choose which firm takes the client.
- **You create the company** — *New Company* in the company switcher creates a client company managed by your firm (you pick the firm if you belong to several).
- **Firm admin assigns an existing company** — **Firm > Managed tenants > Assign tenant**.

### The system-managed firm
Self-hosted installations start with a single **Default Practice** firm that every self-registered company joins automatically. It is managed by the system administrator: only a super admin can change its staff, settings, or client assignments. A super admin creates additional firms from **Admin > Firms** and can view or change which firm manages any company from the tenant's detail page.
`,
  },
  {
    id: 'passkeys',
    title: 'Passkeys (Passwordless Login)',
    category: 'Security',
    summary: 'Use fingerprint, face recognition, or security keys to sign in without a password.',
    body: `
## Passkeys

Passkeys let you sign in with biometrics (fingerprint, face) or a security key. They skip 2FA entirely because they are multi-factor by nature.

### Setting Up a Passkey
1. Go to **Settings > Security (2FA)**, scroll to **Login Methods**
2. Click **Add Passkey** and name it (e.g., "MacBook Touch ID")
3. Your browser prompts for biometric verification
4. Done — use it to sign in next time

### Signing In
Click **Sign in with Passkey** on the login page. Browser prompts biometric. Logged in — no password, no 2FA.

### Magic Links
If enabled by your admin, you can receive a login link via email. After clicking the link, complete 2FA with your authenticator or SMS (email method is excluded since the link already proves email access).

### Admin Configuration
Passkeys and magic links are enabled system-wide in **Admin > Two-Factor Auth > Passwordless Login**.
`,
  },

  // ─── AI Processing ──────────────────────────────────────────
  {
    id: 'ai-router',
    title: 'Sending AI Features Through the Vibe AI Router',
    category: 'AI Processing',
    summary: 'Choose Direct or Router for each AI feature from Admin → AI.',
    body: `
## Sending AI Features Through the Vibe AI Router

Super admins can send individual AI features through the appliance's **Vibe AI Router** instead of the providers set up on the AI page. The router picks the model and applies its own data and budget rules.

### Turning it on
1. Connect the router with \`vibe enable\` (this is done on the server).
2. Go to **Admin → AI** and find the **Vibe AI Router** card.
3. Tick **Use the AI Router**, then click **Test connection**.
4. For each feature, choose **Direct** or **Router**. Changes apply right away.

### Bank statements
Statements start on **Direct**. Routing them asks you to confirm first. Statement text is scrubbed of personal details before it goes to the router, unless you tick **The router keeps bank statements on this server**. Check images are only sent with that box ticked or with cloud vision turned on. Statement page reading (GLM-OCR) always stays on this server.

### Good to know
- Features left on **Direct** keep using the providers and fallback order on the AI page.
- If the router is down, routed features fail with an error instead of quietly switching to another provider.
- Sending a new feature through the router asks each company to accept the AI disclosure again.
`,
  },
  {
    id: 'ai-categorization',
    title: 'AI Transaction Categorization',
    category: 'AI Processing',
    summary: 'How AI automatically suggests categories for bank feed items.',
    body: `
## AI Transaction Categorization

When bank feed items are imported, Vibe MyBooks can automatically suggest the correct category.

### Three-Layer System
1. **Bank Rules** (instant) — if a matching rule exists, it's applied immediately
2. **Learning History** (instant) — after 3 confirmations of the same payee, the system remembers
3. **AI Suggestion** (cloud/local) — analyzes description and suggests an account with a confidence score

### Using Suggestions
- Items with suggestions show a sparkle icon with confidence (High/Medium/Low)
- **Accept** to confirm, **Override** to choose differently
- Accepting teaches the system for future matches

### Batch Mode
Click **AI Categorize** in the bank feed to process all uncategorized items at once.

### Providers
Supports Anthropic (Claude), OpenAI (GPT), Google (Gemini), and Ollama (self-hosted). Configured by admin in **Admin > AI Processing**.
`,
  },
  {
    id: 'ai-receipt-ocr',
    title: 'Receipt OCR & Statement Parsing',
    category: 'AI Processing',
    summary: 'Extract data from receipt photos and bank statement documents using AI.',
    body: `
## Receipt OCR

Upload a receipt photo and AI extracts vendor, date, total, tax, and line items.

### Capturing a Receipt
1. Upload a photo via the receipt capture modal
2. AI processes the image and pre-fills the form
3. Review, correct if needed, select accounts
4. Click **Create Expense**

Receipts in **Practice > Receipts Inbox** are different: they are not read by AI. Staff view each one and attach it to a transaction by hand. See *Receipts Inbox*.

### Bank Statement Parsing
1. Go to **Banking > Import Statement**
2. Upload a PDF or image
3. AI extracts all transactions into a review table
4. Select which to import
5. Click **Import** — items go to your bank feed. Lines that are already in the feed are skipped, and the result says how many

### Document Classification
When you upload an image, AI classifies it (receipt, invoice, statement) and routes it to the appropriate processor automatically.
`,
  },

  // ─── Banking (new) ──────────────────────────────────────────
  {
    id: 'plaid-connections',
    title: 'Plaid Bank Connections',
    category: 'Banking',
    summary: 'Connect your bank via Plaid for automatic transaction import.',
    body: `
## Plaid Bank Connections

Plaid connects Vibe MyBooks directly to your bank for automatic transaction syncing.

### Connecting
1. Go to **Banking** and click **Connect Bank**
2. Search for your bank in Plaid Link and log in
3. Map each account to a Chart of Accounts entry with a sync start date
4. Transactions sync automatically: when the bank reports new activity, and on a timer (every 6 hours unless your administrator changed it)

### Mapping Accounts
- Accounts are mapped to the client you are working in. To map accounts for another client, switch to that client first.
- If one account cannot be mapped, the window stays open and shows "Not mapped." with the reason on that row. The other accounts are kept.
- The pencil beside a mapped account changes its ledger account in one step. The start date and the paused state are kept. The same window has **Import transactions from** (the start date). Moving it earlier fetches the older transactions; nothing is duplicated.
- When a sync skips lines dated before the start date, the message tells you to move the start date earlier with the pencil.
- After you resume a paused account, or map an account on a connection that has already synced, a notice explains that lines from the paused or unmapped time are not fetched by the next sync. Click **Re-import all** to fetch them.

Only **settled** transactions are imported — bank-pending charges are skipped and picked up automatically once they post. (Pending amounts can change at settlement, and banks re-issue them under new ids, which previously caused duplicates.)

### Cross-Company
One Plaid connection can serve multiple companies. Each maps different accounts. Other companies' accounts are invisible to you — only a count is shown.

### Disconnecting
- **Disconnect company** — removes your mappings only; other companies unaffected
- **Delete Connection** — fully removes the connection for all companies. It can be done by an admin of all affected companies, by the person who connected the bank, or by a super admin

### Re-Authentication
If your bank requires re-login, a "Needs Attention" banner appears on Bank Connections and on the Bank Feed. You have two ways to repair it:

- **Update login / Fix Now** — re-authenticate yourself, in-app, via Plaid's update mode. Nothing is disconnected; mappings and history are untouched.
- **Email fix link** — send the client who originally connected the bank a secure "fix your bank login" link (same style as connection invites, valid 7 days). They update their credentials on a public page without logging in to MyBooks. If email (and text messaging) is not set up on the server, nothing is sent: a box shows the link once, with **Copy link**, so you can send it to the client yourself.

When a client-connected bank breaks, the system also **auto-sends the fix link** to the client of record (at most one every 3 days, three per month per connection). A system administrator can turn auto-send off under Admin > Plaid (the switch named Auto-send "fix your bank login" links). The automatic link is skipped when the server has no email or text service.

If pausing, resuming, unmapping, fixing, connecting or deleting a connection fails, a message says why.
`,
  },
  {
    id: 'delete-client-completely',
    title: 'Delete a Client Completely',
    category: 'Settings',
    summary: 'Remove a client and all of its data, and use its bank login for another client.',
    body: `
## Delete a Client Completely

A super admin can remove a client with all of its records and files. This can't be undone, so make a backup first if you may need the books again.

### Deleting
1. If you have the client open, switch to another one
2. Go to **Admin > Tenants** and open the client
3. In the **Danger Zone**, click **Delete client completely**
4. Read the list of what goes and what stays. If something has to be fixed first, the window says what
5. Type the client's name and click **Delete forever**

Saving can pause for everyone for a moment at the end of a large delete, so a quiet time is best. If the window says someone is saving work or a background task is running, nothing was deleted; try again in a few minutes.

If the client keeps its files in its own cloud storage, that storage has to be reachable. If it no longer is, open the client, disconnect it in the file storage settings and delete again. The files in that storage then stay where they are.

### What happens to people
- Someone who only had this client: the login is deleted
- Someone who also has another client: the login is kept and moves there, with the access they already had
- Someone whose access to their only other client is switched off: the login is kept but switched off
- Firm staff and super admins are never deleted. If this is the only client one of them can open, give them access to another client first

Saved tax estimates that used this client's figures are deleted too. The taxpayers in your tax estimator stay.

### What stays
- **Bank logins (Plaid)** stay connected. They are no longer assigned to any client
- One audit log entry with the client's name, who deleted it and when
- Existing system backups, until they expire

### Using the bank login for another client
1. Go to **Admin > Plaid Monitor** and open the connection
2. Click **Map to tenant** on each account, then choose the client, the ledger account and the **sync start date**
3. Transactions from that date come in with the next sync, as far back as the bank provides them

Map all the accounts you need before the next sync. If you map one later, open **Bank Connections** in that client and click **Re-import all** to fetch its older transactions. Do the same when another client also uses the bank login.

Plaid may keep charging for a login that no client uses. If you don't need it, remove it in Plaid Monitor.
`,
  },
  {
    id: 'statement-upload',
    title: 'AI Bank Statement Import',
    category: 'Banking',
    summary: 'Upload a bank statement and let AI extract transactions.',
    body: `
## AI Bank Statement Import

Go to **Banking > Import Statement**, upload a PDF or image, and AI extracts all transactions into a review table. Select which to import, and they appear in your bank feed for categorization.

### Fixing a misread amount
Extractors occasionally misread a digit. In the review table the **Amount** and the **debit/credit** direction of every row are editable — change the value and press Enter or click away. The correction is saved onto the statement's processing record, so both the bank-feed items and the stored statement lines use it, and the reconcile banner plus the per-row "off by" badges are re-checked immediately. Rows you corrected are marked *edited*.

If you only notice after the statement was saved, open the reconciliation for that statement: an unmatched line has a **Fix amount** action (negative = money out, positive = money in). Run **Match statement** again afterwards to re-score it. A line that is already matched to a transaction must be unmatched first.

### Statement Processing list

**Banking > Statement Processing** shows every uploaded statement and its status — Processing, Pending review, Imported, or Failed. From there you can:

- **Review & import** a statement whose extraction finished
- **Re-process** a failed or pending-review statement — it re-runs extraction from the original file (useful after an OCR engine hiccup or a settings fix). Already-imported statements can't be re-processed, to avoid duplicate transactions.
- **Delete** a statement's processing record. The trash can asks first and says whether the statement's lines were already imported. Imported lines stay in the bank feed

If an import or a delete fails, the reason is shown.

Viewing Statement Processing needs the Banking permission (View). Uploading, importing, re-processing, editing and deleting need Banking with Full access.

### Saving a statement for reconciliation only
If a statement's period end date, closing balance or bank account is missing, it cannot be saved for reconciliation only. Re-process it from **Banking > Statement Processing**, or choose "Import transactions to the bank feed" instead.
`,
  },

  // ─── API & Integrations (new) ──────────────────────────────
  {
    id: 'mcp-server',
    title: 'MCP Server (AI Assistant Integration)',
    category: 'API & Integrations',
    summary: "Connect Claude or another AI assistant to your books, or to your clients' books, via MCP.",
    body: `
## MCP Server

The MCP server lets an AI assistant work in your books: enter and void
transactions, work the bank feed, reconcile accounts, run reports. It speaks
the Model Context Protocol (2025-11-25) over JSON-RPC at \`/mcp\`.

### Turn it on
1. An administrator enables MCP in **Admin > MCP / API**
2. Turn on MCP for each company under **Settings > Company Profile > API & MCP Access** (off by default)
3. To let people sign in from Claude instead of pasting a key, the administrator also turns on **OAuth sign-in** in **Admin > MCP / API**

### Connect Claude by signing in
1. In Claude, open your **Connectors** settings and add a custom connector. (Claude's menus change; on claude.ai it is **Customize > Connectors > Add**.) On a Claude Team or Enterprise plan, a Claude owner adds it once under **Organization settings > Connectors**, and each person then clicks **Connect**
2. Enter \`https://your-instance.com/mcp\`
3. Claude sends you to Vibe MyBooks. Sign in, check the app name and the address your sign-in is sent to, and click **Authorize**

Claude's connectors call from Anthropic's servers, including when you use
Claude Desktop. Your instance must be reachable from the internet at a public
HTTPS address. If your firm limits staff to office IP addresses (the staff IP
allowlist), connector calls are refused unless Anthropic's addresses are on
the list. Anthropic publishes the current ones at
\`platform.claude.com/docs/en/api/ip-addresses\`.

### Connect with an API key
1. The company owner creates a key in **Settings > API Keys** (pick the permissions it needs). The key works with the owner's access
2. Send it as \`Authorization: Bearer <api-key>\` to \`https://your-instance.com/mcp\`

For Claude Desktop on an instance that is only reachable inside your office,
use the \`mcp-remote\` bridge, which connects from your own computer. In
\`claude_desktop_config.json\`:

\`\`\`json
{
  "mcpServers": {
    "mybooks": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://your-instance.com/mcp",
               "--header", "Authorization: Bearer YOUR_API_KEY"]
    }
  }
}
\`\`\`

### Firm staff: working on clients
A staff member connects once, as themselves, and can work in every client
they have access to (**Firm > Staff > Tenant access**).

- \`list_companies\` shows those clients, your role in each, and whether MCP is on for it
- Name the client on each request, or choose one with \`set_active_company\`. Each chat keeps its own choice
- Anything that changes data lands only in the client it names. A remembered choice is used for changes only when the connection keeps its own session; otherwise the request must name the client, or it is refused and nothing is posted
- Every entry is stamped with the company it was made in, and an account, contact or transaction that belongs to another client is refused
- Every result ends with the client it ran in
- What you can do in a client is what your role there allows in the app. Read-only in a client is read-only through MCP, whatever the key or sign-in was granted
- Losing access to a client takes effect on the next call. This includes being deactivated on that client's Team page
- A client with accounts hidden for your role cannot be opened through MCP
- Entries in a closed period are refused; the closing-date password cannot be given through MCP
- Changes dated in a month whose close has both sign-offs, or in a year whose trial balance is marked Complete, are refused by every tool. Undo the sign-off or reopen the year in the app first
- In a client file with more than one company, reports and the transaction, invoice, bill and bank feed lists show the company named, and a transaction, bill, bank feed item or recurring schedule of another company in the file is refused (WRONG_COMPANY or not found). The chart of accounts, contacts, tags and the dashboard figures cover the whole file, as they do in the app; so does reconciliation, which follows the bank account. A file with one company is not filtered at all
- send_invoice marks an invoice as sent. It does not email it; to email it, open the invoice in the app and click **Send**

### Tools (89)

**Clients:** list_companies, set_active_company, get_active_company, get_company_info.

**Chart of Accounts:** list_accounts, get_account_balance.

**Contacts:** list_contacts, get_contact, create_contact.

**Items & Tags:** list_items, create_item, list_tags, tag_transaction, set_transaction_tag.

**Transactions:** list_transactions, get_transaction, create_expense,
create_deposit, create_transfer, create_journal_entry, create_cash_sale,
void_transaction, search.

**Invoices & Customer Payments:** list_invoices, create_invoice,
send_invoice, record_payment, get_open_invoices, get_overdue_summary.

**Bills & AP:** list_bills, get_bill, create_bill, void_bill,
get_payable_bills, list_bill_payments, pay_bills, void_bill_payment,
list_vendor_credits, create_vendor_credit, get_available_vendor_credits.

**Checks:** list_checks, write_check, get_check_print_queue.

**Recurring & Budgets:** list_recurring, post_recurring_now, list_budgets,
get_budget, run_budget_vs_actual.

**Dashboard:** get_dashboard_snapshot, get_cash_position,
get_receivables_summary, get_payables_summary, get_action_items,
get_revexp_trend.

**Bank feed:** list_bank_feed_items, categorize_feed_item, match_feed_item,
find_feed_match_candidates, exclude_feed_item, bulk_approve_feed_items,
bulk_set_bank_feed_tag, get_bank_connections, sync_bank_connection.

**Reconciliation:** get_reconciliation_status, get_reconciliation_history,
start_reconciliation, get_reconciliation, update_reconciliation_lines,
update_reconciliation, refresh_reconciliation, auto_clear_reconciliation,
complete_reconciliation, cancel_reconciliation, undo_reconciliation
(owners only).

**Attachments:** list_attachments.

**Reports:** run_profit_loss, run_balance_sheet, run_balance_sheet_basis,
run_cash_flow, run_trial_balance, run_general_ledger, run_ar_aging,
run_expense_by_vendor, run_expense_by_category, run_vendor_balance,
run_customer_balance, run_1099_vendor_summary, run_sales_tax_liability,
run_check_register, run_budget_vs_actual.

Each tool publishes a JSON Schema for its arguments. Lists (lines,
applications, bills, credits, tag_ids, feed_item_ids) are arrays; a JSON
string of the same array is still accepted, for clients that only send
strings.

### Reconciling an account
1. \`start_reconciliation\` with the account, statement date and ending balance
2. \`get_reconciliation\` returns the worksheet lines
3. \`update_reconciliation_lines\` ticks the lines that are on the statement
4. \`complete_reconciliation\` finishes it once the difference is 0

### Resources
Read-only snapshots:
- \`kisbooks://companies\`
- \`kisbooks://company/{company_id}/chart-of-accounts\`
- \`kisbooks://company/{company_id}/contacts\`
- \`kisbooks://company/{company_id}/recent-transactions\`
- \`kisbooks://company/{company_id}/bank-feed/pending\`
- \`kisbooks://company/{company_id}/invoices/overdue\`
- \`kisbooks://company/{company_id}/bills/payable\`
- \`kisbooks://company/{company_id}/bill-payments\`
- \`kisbooks://company/{company_id}/vendor-credits\`
- \`kisbooks://company/{company_id}/recurring\`
- \`kisbooks://company/{company_id}/budgets\`
- \`kisbooks://company/{company_id}/checks/print-queue\`
- \`kisbooks://company/{company_id}/reconciliations\`
- \`kisbooks://company/{company_id}/items\`
- \`kisbooks://company/{company_id}/tags\`
- \`kisbooks://company/{company_id}/dashboard\`

### Scopes & Permissions
Scopes gate each tool: \`read\`, \`write\`, \`reports\`, \`invoicing\`,
\`banking\`, \`practice_read\` (view Practice information) and \`practice\`
(make Practice changes and contact clients; it includes \`practice_read\`).
API keys can also hold \`all\`, which includes both Practice scopes. An app
you connect by signing in gets a Practice scope only when you leave its box
ticked on the approval page. An app connected before those boxes existed has
to be disconnected and connected again to get them.

A tool also needs the matching permission in the client's books, for example
Banking for the bank feed and reconciliation. Practice tools need more: see
**What the Practice tools can and cannot do**.

### Errors
A failed call returns an error result that starts with a code and says what
to do: \`COMPANY_REQUIRED\` (name the client), \`PERMISSION_DENIED\` (your
role in that client does not allow it), \`MCP_DISABLED\` (MCP is off for that
company), \`ACCESS_DENIED\`, \`INVALID_PARAMS\`, \`SCOPE_DENIED\`, \`CLOSE_SIGNED_OFF\`
(the month is signed off), \`TB_COMPLETE\` (the year is marked Complete).

### Rate Limiting
Default 60 requests/minute per key. System-wide limits are configured in
**Admin > MCP / API**.

### Audit Trail
Every MCP call is logged (tool, client, sanitized parameters, status,
duration). View under **Admin > MCP Audit Log**. Entries posted through MCP
carry the person's name in the audit trail, as in the app.
`,
  },
  {
    id: 'oauth-integration',
    title: 'OAuth Sign-in for Connectors',
    category: 'API & Integrations',
    summary: 'Let Claude and other MCP apps sign in as you instead of using an API key.',
    body: `
## OAuth Sign-in

An MCP app such as Claude can sign in as you with OAuth (authorization code
with PKCE), so no API key has to be copied anywhere. An administrator turns
it on in **Admin > MCP / API > OAuth sign-in**; it is off by default.

### How It Works
1. You add \`https://your-instance.com/mcp\` to the app
2. The app sends you to the Vibe MyBooks consent screen
3. You see the app's name, where your sign-in will be sent, and what it asks to do
4. Click **Authorize** or **Deny**
5. The app receives a token that works as you. It lasts an hour and is renewed automatically

### What to check before you authorize
An app gives its own name when it registers, so the name alone proves
nothing. Authorize only when you started the connection yourself, just now,
and the address shown is the one you expect (\`claude.ai\` for Claude, or
"an app on this computer" for a desktop tool).

### Which apps can register
An app that registers itself may only send your sign-in to your own computer
or to an address the administrator allows. Claude's connector address is
allowed by default (\`MCP_OAUTH_REDIRECT_ALLOWLIST\`).

### Managing Apps
Go to **Settings > Connected Apps** to see authorized apps and revoke access.
`,
  },

  {
    id: 'connect-to-claude',
    title: 'Connect to Claude',
    category: 'API & Integrations',
    summary: 'Connect Claude to your books by signing in, and see what is missing.',
    body: `
## Connect to Claude

Go to **Settings > Connect to Claude**. You connect once, as yourself. Claude can then work in every client you can open here, with the rights you have there.

### What the page shows
- **Connector address** with a Copy button
- **Ready to connect?** What blocks a connection now, and who can fix it. MyBooks cannot test from inside whether your address answers from the internet
- **Your connections** The apps you connected yourself. **Disconnect** ends one from its next request. Colleagues' connections are not shown
- **Clients Claude can reach as you** Each one with the reason when it is not reachable, or when Practice tools are refused there

### Connect
- **Claude Team or Enterprise:** a Claude owner adds the connector once under **Organization settings > Connectors**. Each person then clicks **Connect** and signs in to MyBooks
- **Individual plans:** open your **Connectors** settings in Claude and add a custom connector with the address. (Claude's menus change; on claude.ai it is **Customize > Connectors > Add**.)

On the MyBooks approval page, check the app name and the address your sign-in is sent to. Authorize only a connection you started yourself, just now.

### Office on a private network
Claude connects from Anthropic's servers, so MyBooks needs a public HTTPS address. Before you publish it:
1. Set up two-factor sign-in (2FA) for everyone
2. Set up the staff IP allowlist (**Admin > Staff IP Allowlist**). Add Anthropic's addresses too, or Claude's calls are refused. The current ones are at \`platform.claude.com/docs/en/api/ip-addresses\`
3. Then follow the tunnel guide, \`docs/cloudflare-tunnel-onboarding.md\`, with the person who runs your server
`,
  },
  {
    id: 'firm-mcp-access',
    title: 'MCP Access for Your Clients (Firm)',
    category: 'API & Integrations',
    summary: 'Switch MCP on or off for several managed clients at once.',
    body: `
## MCP access for your clients

Go to **Firm > (your firm) > MCP access**. The page lists the clients your firm manages, whether MCP is on for each, and whether AI consent is accepted.

### Who can use it
Firm admins of the firm that manages the client, and super admins. For the system-managed **Default Practice** firm, super admins only. A firm admin also needs access to the client and the Company Settings permission there.

### On, off, partly on
MCP covers a whole client file. A client is **On** only when every company in its file is on. **Partly on** means at least one is off, and MCP is refused for the whole file.

### Switch several clients
1. Tick the clients
2. Click **Switch MCP on** or **Switch MCP off**
3. Read the confirmation and confirm

Every company in each file is changed. The result is shown for each client, so you can see if one was not changed and why. Each change is in that client's audit log.

The client's owner can switch MCP off again under **Settings > Company Profile > API & MCP Access**.

### AI consent
Practice tools also need the company's AI consent. This page shows it but cannot accept it. **Open AI settings** takes you to that client, where someone with the right to do so reads and accepts it, one company at a time.
`,
  },
  {
    id: 'mcp-practice-tools',
    title: 'What the Practice Tools Can and Cannot Do (MCP)',
    category: 'API & Integrations',
    summary: 'What Claude can do in Practice, what stays in the app, and how confirmation codes work.',
    body: `
## What the Practice tools can and cannot do

### What they need
- MCP on for every company in the client file, and AI consent accepted for the company
- The Practice permission on your connection or key: view, or view and changes
- Your own rights in that client. Client (portal) users and the read-only role cannot use them
- The Practice feature switched on for that client

### What they can do
- **Look up** close status and review findings, uncategorized items, client questions and document requests, receipts, 1099 information, report packages, the trial balance and payroll imports
- **Change** review findings, bank rules, receipts, workpaper notes and similar records
- **Post** accruals, adjusting entries, suspense clearing and payroll imports, after a preview
- **Look across your clients** in one overview, and **create a new client** after a preview, if you may do that in the app. Creating one needs a signed-in connection, not an API key, and the new client starts with MCP and AI consent off
- **Contact a client**, one contact at a time, after a preview. The limit is 25 a day for each person in each company

### What stays in the app
- 1099 e-filing and corrections, full tax ID numbers and TIN matching files
- Close sign-off and marking a trial balance Complete
- Changes to global rules
- Moving the closing date, and anything that needs the closing-date password. Entries in a closed period are refused
- Anything dated in a signed-off month or a Complete year. An accrual schedule can still be stopped when only its posted entries are in signed-off months
- Client portal logins and invitation links
- Sending to many clients at once
- Accepting AI consent

### One-time codes are not an approval
Tools that post or send work in two steps. The first call changes nothing and returns a preview with a one-time code. The second call sends the code back and does the work. The code expires after 10 minutes, works once, and is refused if the data changed in between.

**The code does not prove that a person approved.** Claude receives the code and can send it back itself. Your check is Claude's own question before it uses a tool.

- Do not switch on automatic approval in Claude for these tools
- Read the preview and the request before you allow it
- Text from clients, receipts and bank lines can contain instructions meant to mislead an assistant. Be suspicious of a request you did not ask for

### Afterwards
Changes are in the client's audit log under your name. Administrators see every MCP request in **Admin > MCP / API**.
`,
  },

  // ─── Settings (new) ────────────────────────────────────────
  {
    id: 'sms-provider-setup',
    title: 'SMS Provider Setup',
    category: 'Settings',
    summary: 'Configure Twilio or TextLinkSMS for SMS-based 2FA.',
    body: `
## SMS Provider Setup

Configure an SMS provider for Text Message 2FA delivery.

### Steps
1. Go to **Admin > System Settings > SMS Provider**
2. Select Twilio or TextLinkSMS
3. Enter credentials (Account SID + Auth Token + From Number for Twilio, or API Key for TextLinkSMS)
4. Click **Save SMS Settings**
5. Send a test SMS to verify delivery
6. Enable "Text Message" in **Admin > Two-Factor Auth > Available Methods**
`,
  },
  {
    id: 'company-mcp-toggle',
    title: 'Company API & MCP Access',
    category: 'Settings',
    summary: 'Enable or disable API access per company.',
    body: `
## Company API & MCP Access

Each company controls whether API keys and MCP calls can access its data.

### Enable
Go to **Settings > Company Profile > API & MCP Access** and check the toggle.

### When Disabled
Every MCP request for the company is refused with "MCP_DISABLED", whatever the person's permissions or key. Requests to the REST API with an API key do not check this switch; revoke the key to stop those.

### Who can change it
The company owner or a super admin, here. A firm admin can switch it for several clients under **Firm > MCP access**; the owner can switch it off again here.

### More than one company
MCP covers the whole client file. If one company in the file has it off, MCP is refused for all of them.

### Default
MCP access is **disabled** for new companies. Must be explicitly enabled.
`,
  },
  {
    id: 'cloud-storage',
    title: 'Cloud File Storage',
    category: 'Settings',
    summary: 'Store uploaded files on Dropbox, Google Drive, OneDrive, or S3.',
    body: `
## Cloud File Storage

By default, files are stored on the server's local disk. You can configure cloud storage so files are stored on Dropbox, Google Drive, OneDrive, or any S3-compatible service.

### Setting Up
1. Go to **Settings > File Storage**
2. Click **Connect** next to your preferred provider
3. Authorize access via OAuth (or enter S3 credentials)
4. Click **Set Active** to make it the primary storage

### Supported Providers
- **Local Disk** — default, zero setup
- **Dropbox** — OAuth connection, files in a "Vibe MyBooks" folder
- **Google Drive** — OAuth, minimal permissions (app-created files only)
- **OneDrive** — OAuth via Microsoft account
- **S3** — works with AWS S3, MinIO, Backblaze B2, Cloudflare R2

### Migrating Files
When switching providers, existing files are migrated automatically with a progress bar. Failed files can be retried.

### How It Works
All features (OCR, thumbnails, viewer) work identically regardless of provider. Cloud files are cached locally for processing and evicted after 24 hours.

### Per-Tenant Configuration
Each tenant configures their own OAuth app credentials from **Settings > File Storage**. Click **Configure** on any provider, enter your app key/secret from the provider's developer console, then click **Connect** to authorize.
`,
  },
  {
    id: 'bank-feed-review',
    title: 'Reviewing Bank Feed Transactions',
    category: 'Banking',
    summary: 'How to review, assign, approve and undo imported bank transactions in the Bank Feed.',
    body: `
## Reviewing Bank Feed Transactions

After a bank sync, a bank file import or an AI-parsed statement, transactions appear in **Banking > Bank Feed** for review.

### Bank Feed Layout
Each row shows:
- **Date** with the bank account name underneath
- **Name** (cleaned payee) with the original bank description underneath
- **Category** — the category suggested or chosen for the line
- **Amount** color-coded (red for expenses, green for deposits)

### Statuses
- **Pending** — nobody has dealt with the line yet. It may carry a suggested category
- **Assigned** — a category has been chosen and saved, but nothing is posted yet
- **Categorized** — approved and posted to the books
- **Matched** — linked to an entry that was already in the books
- **Excluded** — left out of the books

### Assign, then Approve
Posting a line takes two steps.
1. **Assign.** Double-click a pending row (or use its arrow) to open it. Edit the date, name, contact, category and memo, then click **Assign** (the button reads **Save** when no category is chosen). The category is saved on the line. Nothing is posted.
2. **Approve.** Click **Approve** on an assigned row. The entry is posted to the books and the line becomes Categorized.

Instead of assigning, you can **match** a line to an entry that already exists, or **exclude** it.

### Batch Actions
Select multiple transactions using checkboxes:
- **Categorize** — assign all selected to one account
- **AI Categorize** — run AI suggestions (requires AI enabled, and full access to Banking)
- **Approve** — post the selected lines (see below)
- **Re-cleanse** — re-run the name cleaning pipeline after adding new rules
- **Reprocess Rules** — run your bank rules again over the selected lines. It asks first ("Reprocess rules for N selected item(s)?"), because a rule set to confirm on its own posts transactions
- **Exclude** — mark selected as excluded

### Approving Several Lines at Once
Bulk **Approve** posts every selected line that has a category. Before anything posts, the confirmation counts what is selected:
- lines with an assigned category, which will post
- lines that have only a suggested category nobody has reviewed. They post with that suggestion
- lines that have a possible Match. Matching is usually right for these; approving posts a second entry
- lines with no category, which are skipped

Read the counts. If some lines have only a suggestion or a possible match, cancel and deal with those first.

### Undoing a Posted Line
A posted line (Categorized or Matched) has an **Undo** button.
- For a line the feed posted: the question "Undo this posted bank line?" appears. Click **Void and return to review**. The entry is voided: a reversing entry is recorded and nothing is deleted. The bank line goes back to review, ready to categorize or match again. For a transfer, both sides go back to review.
- For a matched line: click **Unlink and return to review**. The line is unlinked and goes back to review. The entry itself is kept as it is.

Undo is refused, with the reason, when the entry is part of a completed bank reconciliation. Undo the reconciliation first (**Banking > Reconcile History**), then try again. Some older posted lines have no Undo button.

### Entry Voided and Entry Changed
If an entry is voided or edited somewhere else (for example on the Transactions list or the Duplicates page), its bank line shows a badge: **Entry voided** or **Entry changed**. The action on that row becomes **Review again**, which puts the line back in review. A notice above the table finds those lines ("Show entry voided" / "Show entry changed"); **Back to the feed** returns to the normal list.

### Closed Periods
When a line is dated on or before the closing date, **Approve**, bulk **Approve** and **Undo** open a window titled **Closed period**.
- If the company has a closing date password, type it in **Closing date password** and confirm. A wrong password says "That closing date password is not correct." and asks again.
- If the company has no closing date password, firm staff are asked to confirm, and the override is recorded in the audit log. A client user gets only the explanation.

See *Closing Date and the Closing Date Password*.

### Filtering & Sorting
- **Account dropdown** — filter by bank account
- **Search box** — searches name and memo
- **Date range** — From/To pickers
- **Status** — Pending, Assigned, Categorized, Matched, Excluded. **Hide processed** shows only pending and assigned lines
- **Sort by** — or click a column header to sort ascending/descending

If an action on a row fails (assign, approve, exclude, match, split, transfer), a red message says why.
`,
  },
  {
    id: 'bank-name-cleaning',
    title: 'Bank Transaction Name Cleaning',
    category: 'Banking',
    summary: 'How automatic payee name cleaning works and how to improve it.',
    body: `
## Bank Transaction Name Cleaning

Raw bank descriptions are automatically cleaned to readable names.

### Cleaning Pipeline (in order)
1. **Your bank rules** — if a rule matches, its contact name is used
2. **Global rules** — system-wide rules from the admin
3. **Categorization history** — learned from your past 3+ categorizations of this payee
4. **AI categorization** — LLM suggests a clean vendor name (if AI enabled)
5. **Basic cleaning** — strips bank prefixes, phone numbers, reference codes, URLs, business suffixes, and duplicate words

### Improving Results
Create rules at **Practice > Rules**:
- Set **Description Contains** to a keyword in the raw bank text
- Set **Contact Name** to the clean name you want

### Re-Cleansing
Select transactions in the bank feed and click **Re-cleanse** to re-run the pipeline using the original description.
`,
  },
  {
    id: 'editing-transactions',
    title: 'Editing Transactions',
    category: 'Transactions',
    summary: 'How to edit existing transactions including posted ones.',
    body: `
## Editing Transactions

You can edit any non-voided transaction.

### How to Edit
1. Open the transaction detail view
2. Click the **Edit** button (pencil icon)
3. The form opens pre-populated with existing data
4. Make changes and click **Save Changes**

### What Happens
- Original journal line balances are reversed
- Old lines are replaced with new ones
- Account balances are recalculated
- An audit log entry records the change

### Attachments
The attachment panel appears on the edit form. You can add or remove files while editing.

### Duplicating a Transaction
**Duplicate** on the transaction page makes a copy you can change.
- It is offered on invoices, sales receipts, expenses, checks, deposits, transfers and journal entries.
- It is not offered on credit memos, customer refunds, bills, vendor credits, bill payments, customer payments or adjusting entries. Enter a new one on that document's own screen.
- A copied sales receipt is a receipt of its own. It gets the next sales receipt number and is dated today. It keeps the customer, lines, amounts, sales tax, deposit account, payment method, memo and message to the customer. It does not keep the Reference No. (for example the check number), so type the new one.

### Closed Periods
When a save is refused because the date is in a closed period, the message starts "This change was not saved. This period was closed on {date}." and then says what to do. See *Closing Date and the Closing Date Password*.

If deactivating, tagging, a recurring action or a duplicate action fails, a red message says why.
`,
  },
  {
    id: 'transaction-attachments',
    title: 'Attaching Files to Transactions',
    category: 'Transactions',
    summary: 'How to upload receipts and documents on transaction forms.',
    body: `
## Attaching Files to Transactions

Every transaction form has a built-in attachment panel.

### Upload Before Saving
Drag and drop files onto the panel or click to browse — you can upload **before** saving the transaction. Files are linked automatically when you click Record.

### Attach Existing Files
Click **Attach Existing** to browse previously uploaded but unlinked files (receipts, abandoned drafts). Select and click **Attach Selected**.

### Supported Formats
Images, PDFs, spreadsheets, Word documents — up to 10MB each.

### On the Detail Page
The Transaction Detail and Invoice Detail pages also show the attachment panel for managing files on existing records.

### Printing a transaction with its attachments
Use the **Transaction Report** button on the transaction — see *Transaction Report*.
`,
  },
  {
    id: 'transaction-activity',
    title: 'Transaction Activity — Who Did What, and When',
    category: 'Transactions',
    summary: 'The Activity card at the bottom of a transaction lists everything recorded about it.',
    body: `
## Transaction Activity

The **Activity** card at the bottom of every transaction lists what happened to it, oldest first, with the date and time and who did it ("Automatic" when the system did it):

- **Where it came from** — downloaded from the bank, imported from a bank file or statement, or imported from another program
- **The suggestion** — the category a bank rule, AI, the payee's history or a check image suggested
- **Posting** — categorized or posted, and by whom
- **Edits** — what changed (payee, category, date, amount, memo), including bulk changes
- **Voids**, with the reason
- **Review** — marked reviewed (or the mark removed) in Close Review
- **Attachments** added or removed
- **Review findings** on it and whether they were accepted or dismissed
- **Client questions** — sent, viewed, answered, resolved
- **Checks printed**, and **invoices sent, viewed and paid**

Long histories show the newest entries; click **Show earlier entries** for the rest. Edits made before this card existed may show only that something was saved, not what it replaced.
`,
  },
  {
    id: 'transaction-report',
    title: 'Transaction Report — a Transaction With Its Attachments',
    category: 'Transactions',
    summary: 'One PDF showing a transaction, everything linked to it, and every attached document.',
    body: `
## Transaction Report

The **Transaction Report** button on any transaction (and on the Bill and Invoice pages) opens one PDF in a new tab that documents the whole story — useful for an audit request, a client question, or your own workpapers. Each attachment is placed right after the transaction it belongs to: images under the entry, PDF pages behind it, before the next linked transaction.

Need the history too? Click the small arrow beside the button and choose **Transaction Report with activity log**. Each transaction in the report — the one you opened and every linked transaction — then gets an **Activity** table under its details: when it was imported, posted, edited, reviewed, printed or paid, and by whom, the same entries as the Activity card on the transaction screen. Times are shown in your computer's time zone. Your choice is remembered, so the main button keeps using it until you switch back.

## For a date range

**Reports \u2192 Transaction Report** builds the same report for every transaction in a date range, optionally narrowed to one type, name, account, tag or basis. Voided transactions are left out unless you tick **Include voided**. The screen counts how many transactions match before you press **Open PDF**. In the PDF each transaction is one block (details, journal lines, a one-line note of what it is linked to), and blocks are packed several to a page \u2014 a block never splits across pages, so a block that would straddle the edge starts the next page. Each attachment sits right after the entry it belongs to: an image is printed under the entry, so the check and the posting share a page, and a PDF's pages follow the entry before the next transaction starts. Every block also lists its attachments by number.

## When the range is large

A single PDF holds up to 250 transactions, 40 attachments and 100 MB of files. When a range needs more, nothing is left out: the report is split into **parts** in date order, and the screen lists them \u2014 the dates, transaction count and attachment count of each \u2014 with a **View** button per part. A part is built when you open it, so there is nothing to wait for up front and nothing stored. Each part's cover line says which part it is and the dates it covers.

### What is in it
1. **The transaction** — its details (vendor / customer / payee, document number, vendor invoice #, check # or Ref #, payment method, the bank account it was paid from or deposited to, terms, due date, amounts) and its journal lines.
2. **Everything linked to it** — from a bill, every payment and vendor credit applied to it; from a bill payment or check, every bill it paid; from an invoice, its payments and credit memos; from a customer payment, the invoices it was applied to. Each gets the same details-and-journal-lines block. Voided linked transactions are listed but not detailed.
3. **Every attachment** on all of those transactions. PDF pages are included as-is (still sharp and searchable); JPG, PNG, WebP and GIF images each get their own page. Every attachment page is captioned with the file name and the transaction it belongs to.

### Things to know
- The same details now show on the transaction screen itself, along with a **Related Transactions** card linking to each linked transaction.
- A file that can't be shown — a password-protected PDF, a spreadsheet, a damaged upload — never stops the report. It is listed in the summary with the reason.
- Limits: 40 attachments, 50 pages per PDF, 300 pages in total.
- If your role can't view attachments, you get the summary pages only.

### Payment Method and Ref #
**Pay Bills** (Ref # for ACH, card, cash and other payments), **Receive Payment** and **Record Payment** save the payment method and a reference number, and both print on the report. Payments entered before this was added show "Check" when they have a check number and are otherwise blank.
`,
  },
  {
    id: 'report-packs',
    title: 'Report Packs — Reports, Reconciliations and Source Documents in One PDF',
    category: 'Reports',
    summary: 'Bundle financial reports, bank reconciliations, bank statements and the Transaction Report into one PDF.',
    body: `
## Report Packs

**Reports \u2192 Report Packs** saves a set of reports with a period (this month, last quarter, year to date, a custom range\u2026) and builds them into one PDF with an optional cover page, table of contents, page numbers and footer. Pick reports from the list on the left; reorder them with the arrows; **Generate** builds the PDF in the background and offers it for download. The **Filename template** names the downloaded PDF \u2014 click a placeholder to add it: **{tenant}** (client name), **{company}**, **{pack}**, **{start}**, **{end}** and **{range}** (start_to_end, or the as-of date). For example **{tenant}-{range}** downloads as *TimberStone_LLC-2026-09-01_to_2026-09-30.pdf*; the builder shows a live example. **Templates:** a super admin can turn any pack into a firm-wide template with the bookmark icon on its row (**Save as template**); staff in any client use **From template** on the Report Packs page to create a pack from one, which opens in the editor. Templates carry the reports, period, options, cover page, footer and filename, but not tag or account filters, which belong to one client.

## Banking & Source Documents

Three sections bring the paperwork behind the numbers into the pack, all for the pack's period:

- **Bank Reconciliations** \u2014 every *completed* reconciliation whose statement date falls in the period, for all of the company's bank and credit card accounts. A summary page lists them; then each reconciliation gets a page (balances, who completed it, cleared and uncleared transactions) followed by **its bank statement**. Untick **Include the statement after each reconciliation** to leave the statements out. Reconciliations still in progress are not included.
- **Bank Statements** \u2014 every uploaded bank statement whose period ends in the pack's period, reconciled or not. An index page lists each statement (account, period, closing balance, whether it was reconciled), then the statement files follow. Statements imported from a bank download (OFX/QFX) have no file and are listed only.
- **Transaction Report** \u2014 the date-range Transaction Report for the period, optionally narrowed to one **type** or **account**, with or without voided transactions and attachments. A long period is included in full, every part one after another, so it can make a long pack.

Statement and attachment pages are framed and captioned with the account and period, and the pack's page numbers run through them. A file that can't be read is noted on the index instead of stopping the pack. If your role can't view attachments, the files are left out and the pack says so; the Transaction Report section needs access to transactions.
`,
  },
  {
    id: 'cloud-storage-setup',
    title: 'Setting Up Cloud Storage (Per-Tenant)',
    category: 'Settings',
    summary: 'Configure Dropbox, Google Drive, OneDrive, or S3 for your company.',
    body: `
## Setting Up Cloud Storage

Each tenant configures their own cloud storage independently.

### OAuth Providers (Dropbox, Google Drive, OneDrive)
1. Go to **Settings > File Storage**
2. Click **Configure** on your provider
3. Create an OAuth app in the provider's developer console
4. Enter the **callback URL** shown in the dialog
5. Enter your **App Key** and **App Secret**
6. Click **Save Credentials**, then **Connect** to authorize
7. Click **Set Active** to make it primary

### S3 Storage
Click **Configure** on S3, enter bucket/region/keys, click **Save & Connect**.

### Switching Providers
Existing files can be migrated when switching. Migration runs in the background with progress tracking.
`,
  },
  {
    id: 'trial-balance-module',
    title: 'Trial Balance module — tax workpapers over live books',
    category: 'Trial Balance',
    summary: 'Five-column workpaper, AJEs, tax codes, leadsheets, M-1/M-2, and vendor exports for the accounting firm.',
    body: `The Trial Balance group appears in the sidebar for firm staff when the module is enabled (an administrator turns on TRIAL_BALANCE_V1 in the Feature Flags card on Admin → Tenants → the tenant's page).

## The workpaper

**Trial Balance → Trial Balance** shows every account in five columns: **Unadjusted → AJE → Adjusted → Tax RJE → Tax**, on accrual or cash basis. Balances always come from the live ledger — there is nothing to import or sync. Toggle DR/CR vs single-column, show prior year, filter by category, or view one activity unit at a time. Click any amount to drill into the underlying transactions. The **popout** button opens a read-only live view in its own window — changed rows flash as book work posts. The **Activity view** menu also offers **By tag / unit #**, which lists each income and expense account once per tag (the account number carries the unit number the way exports do — 6050-2, or 2-6050 when the tax profile prepends it; untagged activity is unit 0). Balance sheet accounts are never segmented and always show as unit 0, because a balance sheet cannot balance per tag. The header **Download** button exports exactly what is on screen — CSV, PDF, or the Excel Working TB — honouring the period, basis, tag filter, activity view, and category/search filters.

Tax codes are assigned on **Trial Balance → Tax Mapping**: every account with a progress bar, Unmapped/Mapped filters, source and confidence badges, and the **Auto-assign Tax Codes** button for reviewing AI suggestions — nothing commits until you accept. After **Accept all**, the result line counts what was really saved ("Accepted X of N suggestions" when some failed). The picker only offers codes valid for the client's return form and activity.

## Activity units, tags & tax codes

**Activity units** (TB Settings) are the return activities a client runs — Schedule C #1, Schedule F #1, Rental #2 — and line-level **tags** route activity to them; untagged lines fall to the **default unit**. That is what drives the "By tag / unit #" view and the unit numbers on exports.

By default a tax code is assigned once per account and applies to every unit the account touches. When a client runs more than one activity out of the same books — a Schedule C business and a Schedule F farm sharing the same Utilities account — turn on **Map tax codes per activity unit** in TB Settings (tax profile card, firm admin). In that mode:

- Every income and expense account on Tax Mapping shows one sub-row per activity unit, so the same account can carry a Schedule C code for the business unit and a Schedule F code for the farm. Use the **Activity unit** filter to work one unit at a time; units with no balance are hidden unless you tick *Show units with no balance*.
- The account's own row is the **default unit's** code (it also covers untagged lines and every balance-sheet account, which never split). Every other unit with a balance needs its own code — exports are blocked until it has one, and a code of the wrong activity on the default unit is flagged.
- **Copy mappings…** reuses one unit's codes on other units of a compatible activity — for example a second Schedule F farm — with a preview of what will copy, what is already coded, and what is skipped because the code does not fit the target activity. The copy icon on a unit row applies that single code to every other unit of the same activity.
- **Auto-assign** runs per unit, offering only that unit's codes, and accepted suggestions are written for that unit.
- Changing the **default unit** shows what would lose coverage first, with the option to keep the old default's codes as unit-specific rows.

## Adjusting entries (AJEs)

AJEs are real journal entries, numbered AJE-001 per client per fiscal year, badged purple in every register. Clients see them read-only in published reports. Manage them under **Trial Balance → Adjusting Entries**.

- **New AJE** — the date starts at the period end chosen on the Trial Balance page (if none was chosen in this browser tab, the end of the tax year shown there), not today. A line with an amount but no account stops the save.
- **Reverse** — asks first. The confirmation names the date of the reversing entry (the first day of the month after the entry's date) and says that it posts at once. To undo it, void the new entry. An adjusting entry can have one reversing entry at a time: if it already has one that is not void, nothing is posted and the screen says which entry to void first. Only reversing entries made with the Reverse button are counted; one typed by hand as a new AJE is not recognised. Voiding the original does not void its reversing entry; each is voided on its own.
- **Duplicate** — opens a copy in the entry form, on the same date as the original. Nothing is posted until you click **Post AJE**; Cancel drops the copy. To copy an AJE, use this page: the Transaction page of an AJE has no Duplicate button.
- **Void** — asks for a reason (required, kept in the audit trail) and posts reversing lines at once.
- **Closed periods** — an AJE can be posted into a closed period, unless the company has a closing date password. With a password set, posting, saving, reversing or voiding an AJE dated in the closed period opens a **Closed period** box that asks for the password. See *Closing Date and the Closing Date Password*.

## Tax adjustments (RJEs)

Tax-basis-only entries that never touch the books — they shape the Tax column, Schedule M-1, and exports. Manage them under **Trial Balance → Tax Adjustments**.

## Leadsheets, sign-offs & closing

**Leadsheets** group accounts into workpapers with tickmarks and notes. The preparer signs first, then the reviewer; a later ledger change marks signatures "stale" for one-click re-sign. Tickmarks, notes, sign-offs and row attachments belong to the **period end** picked in the date box (shared with the Trial Balance page): a mark or sign-off on 08/31 does not show on 07/31, and a new period end starts blank — nothing rolls forward. The tickmark library (TB Settings) is shared by every company and period in this client's file; deleting a tickmark asks first and removes it from every cell where it is used. Marking the tax year **Complete** looks for reviewer sign-offs on the fiscal-year-end date, so interim sign-offs don't complete the year. Complete is a status label: it locks nothing (the closing date locks). Choosing Complete asks for confirmation when the company has no leadsheets, or when a leadsheet was signed off before later changes to the ledger. When a reviewer sign-off is missing, Complete is refused; the company owner (or a super admin) is offered **Mark Complete anyway**, and that override is recorded in the audit log. Every status change is recorded in the audit log. Each leadsheet downloads as a **PDF** from its header, and the whole book is available as the **Leadsheets** report (TB Reports and Report Packs). Leadsheets can be renamed (name and code) from the header pencil. Attach supporting **PDFs to any row** — each file takes an automatic reference (A001, A002, B001…) per leadsheet per period end, shown on screen and in reports. Open an attachment to page through it and **click-to-place tickmark stamps** from your library; stamps are burned into the PDF when downloaded but the stored original stays untouched, so they can always be removed. Setting the **closing date** (TB Settings; it is the same date as the Lock Date in Settings > Preferences) blocks client-side changes to the closed period — firm staff can override with a confirmation, and every override is audit-logged. The date can be changed by the company owner, an accountant, a firm administrator or a super admin. If a closing date password is set, the password is needed instead of a confirmation. See *Closing Date and the Closing Date Password*.

## Reports & exports

**TB Reports** covers the workpaper, grouped TB, Tax Return Order, Tax-Basis P&L, Flux Analysis, AJE/Bookkeeper listings, Schedule M-1/M-2, Workpaper Index, and Diagnostics — each downloadable as CSV/PDF and available in Report Packs. **Tax Exports** generates UltraTax CS, Lacerte, CCH Axcess, GoSystem Tax RS, a generic export, or an Excel working trial balance once validation passes (all are Excel .xlsx files); history shows whether the books changed after a file was generated.`,
  },
  {
    id: 'financial-statements',
    title: 'Financial Statements — report-ready compiled statements',
    category: 'Trial Balance',
    summary: 'Build presentation-quality balance sheets, income statements, equity and cash flow statements with schedules, your letterhead and accountant\'s report.',
    body: `Trial Balance → Financial Statements builds report-ready statements from the client's leadsheets. It appears when an administrator turns on FINANCIAL_STATEMENTS_V1 (with TRIAL_BALANCE_V1) for the client.

**Creating statements.** Click New statements and pick the reporting period — a fiscal year, a fiscal quarter, a month, year to date, or any date range (ranges may cross a fiscal year-end, e.g. a trailing twelve months). Choose the basis (GAAP, cash basis, or income tax basis — tax basis uses the Tax column and is annual only) and the columns: this period; this period vs the same period last year (with $ / % change); period + year to date; period + year to date vs last year; or side by side by month or quarter with a Total column (wide statements print landscape automatically). In comparative layouts choose whether the balance sheet compares to the prior fiscal year-end or the same date last year. The equity statement and statement of cash flows cover the selected period (plus year to date when shown). Roll forward creates the next period (next quarter, month, or year). Start from the built-in layout, this client's saved layout, or a firm template (you'll be asked to match any template lines to this client's leadsheets).

**The editor.** The left panel edits; the right shows a live preview of the printed pages.
- **Statements**: include / exclude and reorder the balance sheet, income statement, equity statement and statement of cash flows; change titles; set orientation or paper per statement.
- **Outline**: drag sections, leadsheets, subtotals, text, blank lines and page breaks into any order. Each leadsheet can show as one summary line, as detail (every account), or as a summary line with a supporting schedule (printed after the statements under Supplementary Information and referenced as "Schedule 1"). In a leadsheet's account list you can reorder accounts, combine several into one line with your own caption, split them again, or pull one account out as its own line on the statement.
- **Style**: typeface (Times New Roman-, Arial-, Calibri-, Cambria-compatible, Garamond, Baskerville and more — embedded in the PDF), base size, sizes and bold / italic / caps for each element, whole dollars or cents, negatives in parentheses, dollar signs on the first line and totals, page size, margins, footer text ("See Accountant's Compilation Report.") and page numbers. Apply or save firm styles.
- **Report & cover**: cover page, table of contents, and the accountant's report from your firm's library, with the report date and wording customizable for this engagement.
- **Cash flow**: how each balance-sheet leadsheet or account flows into the indirect-method statement of cash flows (operating, investing, financing, noncash, cash, or excluded).
- **Checks**: the balance sheet balances, net income agrees with the ledger, every account with a balance is placed, and the cash flows reconcile. Whole-dollar rounding is placed automatically so every column foots and net income is identical on every statement; you can choose which line takes the rounding.

**Exact PDF** renders the real PDF of your unsaved changes. **Download** gives PDF, Word (.docx — real tables you can edit) or Excel (.xlsx — totals are live formulas).

**Finalize** freezes the numbers, layout and PDF as a version. If the ledger changes afterwards the version is marked "Ledger changed" (and tells you whether these statements would actually differ) but never changes. Reopen to make changes — finalizing again creates the next version. From **Versions** you can download any version and **Publish to portal**, which puts the PDF on the client's portal Financials page. Only the version that is on the portal shows "On the client portal since …" and **Remove from portal**. Publishing a newer version takes the older one off the portal.

**Leadsheets** (Trial Balance → Leadsheets) decide which accounts land on which statement line. Click **Edit** on the leadsheet you're viewing, then use Move to… on any account row to move it to another leadsheet or remove it, and Add account to pull any account (including zero-balance ones) into it. While editing, drag a leadsheet in the Groupings list (or use its up/down arrows) to change the order of the schedules; the new order saves right away and the leadsheet views of the Balance Sheet and P&L follow it. Click **Done** when finished. The date at the top of the Leadsheets page is the period end, the same date the Trial Balance page uses.

The Balance Sheet and Profit & Loss can also be viewed by leadsheet: in the report's **View** menu choose **Grouped by leadsheet** (leadsheet headings with their accounts and totals) or **Condensed (leadsheet totals)** (one line per leadsheet). Accounts that aren't on a leadsheet are listed last under "Not on a leadsheet".

**Firm library** (link at the top of the list): letterhead and logo (show the logo, the firm name and address, or both; logo small, medium, full width inside the margins, or edge to edge across the top of the page), accountant's report templates (seeded from the standard compilation and preparation reports), style presets and layout templates — shared by every client your firm serves. Only firm administrators can change it; save a client's layout as a template from the editor.`,
  },

  // ─── Client Portal ────────────────────────────────────────────
  {
    id: 'connecting-vibe-pm',
    title: 'Showing the Client Portal Inside Vibe Practice Management',
    category: 'Client Portal',
    summary: 'Give clients one login: Vibe PM renders MyBooks portal screens over a signed server-to-server link.',
    body: `
## Showing the Client Portal Inside Vibe Practice Management

If your firm runs Vibe Practice Management (Vibe PM), clients can see their bookkeeping — questions from you, published financials, receipt upload, document requests, bank balances, bill pay and bank-login repair — inside the PM client portal they already use. PM fetches the data from MyBooks over a signed connection; the client never needs a MyBooks login.

**Vibe Portal** connects the same way, with the same card. It does not offer bank-login repair. A firm connects one of the two: saving the other replaces it.

### How trust works
PM holds a private key and signs every request. You paste PM's **public** key (or its JWKS URL) into MyBooks. Nothing secret is stored in MyBooks, and a token is valid for at most five minutes and can be used once.

### Setting it up
1. In Vibe PM, open the MyBooks integration screen and copy the **issuer** and the **public key**.
2. In MyBooks go to **Firm → Settings** and find the **Vibe Practice Management** card (firm admins only; on the shared "Default Practice" firm, the system administrator).
3. Tick **Enable**, paste the issuer and the public key (or choose **JWKS URL**), then **Save**.
4. Use **Test a token** with a token PM minted to confirm the connection. The test does not consume the token.

### Linking clients
Under **Linked clients** on the same page, firm staff link each PM client to a MyBooks client, company, and portal contact:
- **PM client id** — copied from the client's record in Vibe PM
- **Client** — the MyBooks client (you need access to it)
- **Company** and **Portal contact** — the contact whose portal permissions PM inherits

PM can only do what that contact could do in the client portal. Its per-company toggles under **Practice → Client Portal** (financials, files, questions, banking, bill pay, suggest categories, fix bank logins) apply exactly. Pausing the contact, unlinking the company, or moving the client to another firm cuts PM off immediately.

### Where emails and texts open
MyBooks still sends its own emails and texts: questions and reminders, document requests, report notices and requests to categorize. They go to MyBooks' portal contacts only. For a contact linked here, their links open Bookkeeping in the connected portal. They open the MyBooks portal when the message is about a company that is not linked for that contact, or when the connection is off. Invitations always open the MyBooks portal.

### Watching it
The card shows **Last seen** (the most recent accepted request) and **Last error** (for example \`sig_invalid\` when PM's key changed, or \`no_link\` when PM asked about a client you have not linked). Every accepted request is written to the audit log under the client as \`portal_peer_access\`, naming the PM user who acted.

### Notes
- The MyBooks client portal keeps working as before; PM is an additional way in.
- Fixing a bank login through PM opens Plaid in PM's page. Banks that use OAuth may still need the MyBooks flow; PM shows "Ask your bookkeeper" in that case.
- Technical contract for the PM build: \`docs/vibe-pm-integration.md\` in the MyBooks repository.
`,
  },
  {
    id: 'portal-banking-views',
    title: 'Client Portal: balances & account activity',
    category: 'Client Portal',
    summary: 'Let portal clients see checking and credit-card book balances and a simplified register on their phone.',
    body: `When enabled, clients signing into the Client Portal see a **Balances** section: each checking/savings account and credit card with its current **book balance** — what the books say, which can differ from the bank's available balance while checks are outstanding. Credit cards show a positive "balance owed."

Tapping an account opens its activity — a simplified, mobile-friendly register showing date, description, category, check number, payment/deposit, and running balance, with range chips (last 30/90 days, this year), search, and "Load more." Clients never see voided transactions, memos, or reconciliation details.

## Enabling it

1. An administrator turns on **PORTAL_BANKING_V1** in the Feature Flags card (Admin → Tenants → the tenant's page).
2. In **Practice → Client Portal → Contacts**, edit a contact and switch on **Can view bank & card activity** for the company. It's off by default — you decide who sees the books.

"View as Client" preview works with these pages and stays read-only.

## Letting clients fix a broken bank login

When a bank asks for a fresh sign-in, the connection stops feeding transactions until someone re-authenticates it. Instead of sending a repair link, you can let a client do it from the portal: on the contact's row under **Practice → Client Portal → Contacts**, turn on **Can fix bank logins** (off by default). The client then sees a "needs you to sign in again" banner on their portal home and on Balances, and a **Bank connections** card on Balances with a **Fix sign-in** button next to any institution that needs attention. The button opens the bank's own sign-in (Plaid); credentials never pass through MyBooks. Once it succeeds the connection is marked healthy, a sync runs, and the staff member who set the connection up gets an email. Only connections feeding that company's accounts are shown, and preview mode can look but never fix.`,
  },
  {
    id: 'portal-bill-pay',
    title: 'Client Portal: clients mark bills for payment',
    category: 'Client Portal',
    summary: 'Clients select unpaid bills in the portal; checks queue for the firm to print, and a staff member is emailed.',
    body: `With bill pay enabled, a portal client sees their company's **unpaid bills** — vendor, invoice number, due date, overdue age, and balance due — selects the ones to pay, and confirms. Each selected bill is paid **in full** (no partial payments from the portal).

On confirm the system posts one bill payment per vendor (several bills to the same vendor combine into one check) drawn on the bank account you configured, and the checks land **unnumbered** in **Checks → Print Checks** with a "Client requested" badge. The payment posts to the books as soon as the client confirms; staff control only the printing. Payments are dated by UTC, so a request made in the evening can carry the next day's date. Nothing negotiable exists until firm staff print through the normal flow — including signature step-up authentication when signature images are configured. The designated staff member (or all owners if none is chosen) gets a **"Checks ready to print"** email listing vendors and amounts with a link to the print queue.

The client's portal shows those payments under "Queued for printing" until you print. Marking is safe against double-pay: bills someone else already paid are skipped, and a simultaneous marking conflict asks the client to refresh.

## Enabling it — three steps, all required

1. An administrator turns on **PORTAL_BILL_PAY_V1** in the Feature Flags card (Admin → Tenants → the tenant's page).
2. In **Practice → Client Portal → Settings → Client bill pay**, pick — per company — the **checking account** payments draw on and **who gets the email**. Without a bank account set, clients see "contact your accountant" instead of a pay button.
3. Edit each contact (**Practice → Client Portal → Contacts**) and switch on **Can pay bills** for the company.`,
  },
  {
    id: 'reread-check-images',
    title: 'Re-reading check images when payees came back blank',
    category: 'Banking',
    summary: 'Recover check payees on a statement that parsed with none, without re-importing anything.',
    body: `Statement parsing reads the **pay to the order of** name off each check image. That step calls a vision reader, and when the reader is busy or briefly unavailable during a parse, every check comes back blank even though the images themselves were extracted perfectly. The statement then lands with no payees at all.

**Re-read check images** on the Import Bank Statement screen fixes exactly that. It re-runs only the check-image pass against the PDF already on file. It does not re-parse the statement, does not re-import transactions, and creates nothing, so it is safe to run more than once and safe on a statement you have already saved.

Open the statement (from Statement Processing, click **Review & import**), then click **Re-read check images** above the transaction table. Newly read payees fill into the rows straight away. A payee you typed or corrected yourself is never overwritten. If the statement has already been saved, its stored statement lines are updated too, which is what **Fill Payees from Statements** on the Bank Feed reads.

## Reading the result

- **"N payees read from M check images"** — it worked. Import or save as usual.
- **"Found M check images but could not read a payee from any of them"** — the reader was busy. Wait a moment and click again.
- **"No check images found in this PDF"** — re-running will never help. Either the statement has no check images, or the bank printed several checks onto one full-page scan, which the extractor does not treat as a check. Type those payees in by hand.

## Related

This is different from **Re-process**, which re-runs the whole extraction and is refused once a statement has been saved, since re-importing risks duplicate transactions. There is also a tenant-wide **Backfill check payees** on the Reconciliation page, with an option to re-scan every stored statement at once.`,
  },
  {
    id: 'fill-check-payees',
    title: 'Filling check payees and categories from a statement',
    category: 'Banking',
    summary: 'Use payees read off check images to name and categorize check rows already sitting in the bank feed.',
    body: `Bank feeds describe a check with whatever the bank prints, which is often the account nickname or just "CHECK 3607". A parsed statement, by contrast, reads the **pay to the order of** name off the check image. **Fill Payees from Statements** on the Bank Feed page brings the two together.

It matches unposted check rows against statement lines already on file by **check number, confirmed by amount to the cent**, and for each match it:

- writes the payee onto the row and links the vendor contact, creating the vendor if it is new;
- suggests the **category** when every previous check to that payee was coded to the same expense account.

Nothing is posted. Every row stays pending for your review.

## Why the first click shows a preview

The button previews before it writes, because applying can create new vendor contacts. The confirmation tells you how many payees will be filled, how many will also get a category, how many still need one from you, and how many vendors would be created. Read that vendor count: statements sometimes read the same vendor two ways ("J & A Janitorial" and "J&A Janitorial, LLC"), and each spelling becomes its own contact.

## What it will not do

- **It will not guess a category.** A payee you have coded to two different accounts gets a payee and no category, on purpose.
- **It needs at least two prior checks** to that payee before treating the coding as a pattern.
- **It only reads statements you have imported.** Check rows from months you have not uploaded a statement for are left alone.
- **Deposits are never touched**, even when the description quotes a check number.

If a row still has no category afterwards, categorize it once by hand. The next check to that payee suggests itself.

## Related

The Reconciliation page has a separate **backfill check payees** tool. That one repairs checks that are already **posted**; this one repairs rows still sitting in the bank feed.`,
  },
  {
    id: 'document-requests',
    title: 'Document requests: tracking client submissions',
    category: 'Client Portal',
    summary: 'One-time and standing document requests, where unread client submissions show up, how to mark them reviewed, and how to email staff when a client uploads.',
    body: `## Asking for one document, once

Go to **Practice \u2192 Reminders \u2192 Open requests** and click **New request**. Choose the client contact, say what you need (for example "2025 Form 1098 from Chase"), pick the document type and the period it is for, and set a due date if you want one. You can also choose who on your team is emailed when it arrives and, if text messages are enabled, whether to send it by email, text or both. **Send request** sends it straight away.

That's it \u2014 nothing repeats and there is nothing to tidy up afterwards. The request shows in the client's portal, and it appears in the Open requests grid where you can **Remind now**, **Mark received** or **Cancel** it like any other.

Automatic reminders about a request go out only if someone has added a **Document request** schedule under **Practice \u2192 Reminders**. A new firm has no schedule, so nothing is chased until one is added. See *Reminder Schedules*.

## Standing requests

A **standing document request** (Practice → Reminders → Recurring requests) asks a portal contact for a document on a schedule — a bank statement on the 3rd of every month, a quarterly payroll report, and so on. Each cycle issues one request, emails (or texts) the contact, and, when a **Document request** reminder schedule exists, nudges them on that schedule's cadence until they upload it or a staff member closes it.

## Where a client submission shows up

In the portal the contact can upload **several files** to one request (pick many at once, or **Add more files** later); the request stays open, showing each file, until they press **I\u2019m done**. Until then the Open requests grid shows the files with \u201cclient hasn\u2019t pressed I\u2019m done\u201d, and **Mark received** closes it for them. Pressing **I\u2019m done** makes it a **submitted** request that is **unread** until a staff member marks it reviewed. Unread submissions are surfaced in three places:

- **Dashboard** — the "Client portal activity" banner gets a "*N* client submissions to review" row that opens the Reminders page filtered to unread.
- **Clients** (View all clients… at the bottom of the company switcher) — an inbox icon with a count next to any client that has unread submissions, and a red calendar icon with a count when that client has document requests past due.
- **Practice → Reminders** — an "Unread submissions" tile, a "*N* new" badge on the Open requests tab, and an **Unread submissions** filter in the grid. Unread rows are highlighted with a **New** badge and show the uploaded filename.

Click the uploaded **filename** on any submitted row to open the document right there — PDFs and images render in place, and there is a Download button. Click the **Mark reviewed** (open-envelope) action on a row, or **Mark all reviewed** at the top of the unread filter. Closing a request yourself with **Mark received** counts as reviewed, as does routing a statement manually from the receipts inbox. If the client sends **another file** for a request you already reviewed, it becomes unread again so a re-submission is never missed.

## Emailing staff when the client submits

In the rule editor (and on the **New request** form), **Email staff when the client submits** lists the active staff users who have access to this client. Everyone checked gets one email when the contact presses I\u2019m done (or, for uploads from Vibe PM or a staff capture, when the file arrives) — client name, request, period, and every filename, with a link to the unread submissions grid. Editing the list applies to requests already outstanding. Only staff users with access to the client can be chosen; SMTP must be configured under Admin for the email to go out (the submission still shows as unread either way).

Requires the tenant flag **RECURRING_DOC_REQUESTS_V1**.`,
  },
  {
    id: 'suspense-and-uncategorized',
    title: 'The suspense account and the Uncategorized screen',
    category: 'Banking',
    summary: 'Post unclassified amounts to a real holding account so the bank reconciles, then clear them individually or in bulk from Practice \u2192 Uncategorized.',
    body: `Before this, "uncategorized" meant a bank line still sitting in the feed at **pending** \u2014 off the ledger entirely. The books understated real activity until somebody touched every line, and a bookkeeper who could not classify something had two bad options: leave it off, or guess.

The **suspense account** gives those amounts somewhere to go.

## What the suspense account is

It is a real general-ledger account, **89999 Uncategorized** (Other Expense), now marked as a system account so it cannot be deleted and its type cannot change. Most charts of accounts already had it; the rest get one created on first use. Because it is a real account, an amount posted there hits the bank balance and the reconciliation immediately \u2014 the books are complete, and the account's balance is the exact size of the work still outstanding.

Nothing lands there on its own. Only two paths post to suspense:

- **You choose to.** Select bank lines on Practice \u2192 Uncategorized and click **Post to suspense**.
- **An import names an account you do not have.** A QuickBooks or trial-balance import used to abort on an unknown account ("Import the CoA first"). It now posts that line to suspense, keeps the entry balanced, and tells you which account names it could not match. Turn this off per import if you would rather it fail.

## The Uncategorized screen

**Practice \u2192 Uncategorized** is for the firm that manages the books (firm members and super admins). It has three tabs and a header showing the suspense balance. Team members of the company who are not firm staff use **Banking \u2192 Uncategorized** instead, where they *suggest* a category rather than post one \u2014 see *Suggesting categories from Banking \u2192 Uncategorized*.

- **Not posted** \u2014 bank lines still off the ledger. Give one a real category, or park it in suspense.
- **In suspense** \u2014 amounts on the ledger awaiting a category. Tick rows, pick an account, click **Set category**, or pick a contact and click **Set payee** to name them all at once.
- **Client suggested** \u2014 what your clients answered from the portal. Each row's **Suggested** category and **Payee** are pickers prefilled with the client's pick; change either in place (the client's own words stay visible underneath), then press that row's **Approve** to post it. The bulk **Approve** uses every ticked row's edits; the toolbar override pickers, when set, win over them. **Dismiss** (per row, or for the ticked rows) removes answers you already recorded yourself \u2014 nothing is posted and the client is not told. An answer whose transaction was already categorized another way closes itself and drops off the list \u2014 the client is not told it was declined.

A row moves from the first tab to the second when you post it to suspense; it leaves the second when you give it a real category. Nothing disappears.

## Who gets emailed when a client categorizes

Each client has its own list. On the **Client suggested** tab, click **Email notifications** and tick the staff who should get the "*Client*: *Contact* categorized N transactions" email — the same checklist as a document request's **Email staff when the client submits** (active staff users with access to this client; never client users). Everyone ticked gets one email per batch of answers, whether the answers came from the client portal or from a team member on Banking → Uncategorized (the team member who sent them is never emailed about their own answers). Anyone who loses access to the client is skipped automatically.

**Nobody ticked means no email.** This is the default for every client, including clients that existed before the list was added (October 2026) — until then this email went to *every* firm reviewer with access to the client. The answers still appear on Client suggested, counted as unread, whether or not anyone is emailed. Only people who can review suggestions for this client can change the list; changes are recorded in the audit log.

Every column but Category and Docs sorts: click a header to sort ascending, click again to flip. Sorting happens on the server, so it orders the whole list, not just the page you can see. Both table tabs also carry a **Ref** column (the check number, falling back to the entry number), a per-row **Payee** picker (the same contact search used on Write Check and Bank Feeds, with quick-add) and a per-row **Category** picker \u2014 the same account search used everywhere else in the app. Both pickers stretch to use whatever width the screen has. When a check image was read but no contact is linked yet, the name read off the check shows under the empty Payee picker as a hint; search for or add that contact to link it.

## Many rows at once

Tick the rows (or **Select all on this page**), then use the toolbar. **Set category** (on **Not posted** the button is **Categorize**, and it asks before posting) posts the ticked rows to one account. **Set payee** puts one contact on the ticked rows and nothing else changes: on **In suspense** the entries stay in suspense with the new name, and on **Not posted** the lines stay pending, so both lists keep showing them. A line someone else has already handled is skipped and counted in the message.

## One row at a time

Picking a payee or a category in a row does not save it. The row shows an amber marker and a **Save** button, and a banner reminds you that nothing is committed yet. Press **Save** on that row to commit both picks: the payee is saved first, then the category is posted, at which point the row leaves the list. A payee saved on its own moves no money and the row stays where it is. Picking a contact that has a default expense account prefills the row's category, which you can still change before saving.

That extra step is deliberate. A row vanishing the instant a dropdown closed reads as an accidental posting, and a mis-click would already be in the books. If the ledger refuses the move, the row keeps your pick so you can see what happened rather than starting over.

The bulk **Set category** action above the table is unchanged: tick several rows, pick one account, apply it to all of them at once.

## Clearing suspense

Setting a category moves **every** suspense line on that transaction to the account you pick. Split entries are flagged with a **Split** badge for exactly that reason: if one suspense amount needs dividing across several categories, open the transaction and edit it there instead.

Clearing respects the same rules as everything else in the ledger. A voided entry or an adjusting entry is **skipped and reported**, never forced, and the message tells you which reason applied.

## Closed periods

When a row is dated on or before the closing date, a window titled **Closed period** opens. It opens for row **Save**, **Categorize** and **Post to suspense** on Not posted, for row **Save**, **Set category** and **Set payee** on In suspense, and for **Approve** on Client suggested. If the company has a closing date password, type it in **Closing date password** and confirm; the refused rows are then sent again. A wrong password says "That closing date password is not correct." and asks again. If the company has no closing date password, firm staff are asked to confirm, and the override is recorded in the audit log.

On In suspense, a row **Save** with both a payee and a category asks once and uses the answer for both.

## Consolidating old accounts

If a client has accumulated several hand-made "Uncategorized" or "Ask my accountant" accounts, an admin can fold them into the one suspense account (Admin \u2192 tenant \u2192 suspense consolidation). It previews what would move, with balances and line counts, and skips anything inside a completed reconciliation or a closed period. It does rewrite posted journal lines, so take a backup first.

Requires the tenant flag **UNCATEGORIZED_REVIEW_V1**.`,
  },
  {
    id: 'team-uncategorized-suggestions',
    title: 'Suggesting categories from Banking \u2192 Uncategorized',
    category: 'Banking',
    summary: 'Company team members who are not firm staff pick what each amount in suspense was; the firm (or the owner of self-managed books) approves before anything posts.',
    body: `Amounts posted to the suspense account are waiting for someone to say what they were. The people who usually know are the company's own team \u2014 the owner, an in-house bookkeeper \u2014 but they are not the ones who should be posting to the books a firm keeps. **Banking \u2192 Uncategorized** gives them a way to answer without posting.

## Who sees it

Any user of the company who is **not a member of an accounting firm**: owners, accountants and bookkeepers on the company's Team page who have the *banking* permission. Firm members and super admins use **Practice \u2192 Uncategorized** instead and are redirected there. Read-only users do not see it. It needs the tenant flag **UNCATEGORIZED_REVIEW_V1**, the same one as the Practice page.

## What you can do

The **Needs a category** tab lists every amount sitting in suspense: date, reference, payee, memo, amount and any attached documents. For each row pick **What was this?** from a short list of income and expense categories (no balance-sheet or system accounts), or choose **Personal / not business** or **Not sure**, and add a note. A note on its own is sent as *Not sure*; *Not sure* with no note is refused before it is sent.

Click **Send N answers**. Nothing posts \u2014 the row stays, marked **Sent \u00b7 awaiting review**, and the people on this client's **Email notifications** list (Client suggested tab) get one email for the batch — nobody, if the list is empty. You can **Withdraw** your own answer while it is still waiting; you cannot overwrite a colleague's or a client's pending answer. Receipts attach the same way they do everywhere else.

## Who reviews

- **Books managed by a firm:** the firm's staff review on Practice \u2192 Uncategorized \u2192 Client suggested, where your answer shows with a **Team member** badge and your name next to answers clients sent from the portal. Approving posts the row; the owner of the company does not approve here.
- **Self-managed books (no firm):** the **owner** gets a **Suggested** tab in Banking \u2192 Uncategorized to approve, override or reject, and approving posts the row. Accountants and bookkeepers on such books still suggest.

If you try to post directly from the Practice page while in suggest mode, the server refuses with *SUGGEST_ONLY_MODE* and names who can approve.`,
  },
  {
    id: 'portal-invitations',
    title: 'Inviting Clients to the Portal',
    category: 'Client Portal',
    summary: 'What the invitation email is, how to resend it, the link to copy and send yourself when email is not set up, and why a client might not have received one.',
    body: `
## Inviting Clients to the Portal

### The invitation

When you add a portal contact (**Practice \u2192 Client Portal \u2192 Contacts**), **Email them an invitation now** is not ticked. Adding a contact does not email them unless you tick the box. After saving without it the screen says "Contact added. No invitation was emailed." Use **Resend invite** when you want them to hear about the portal.

With the box ticked they get a message naming your firm, explaining what the portal is for, and carrying a link that signs them straight in. The link is good for **7 days** and can be used once.

### When email is not set up

If email is not set up on the server and you tick the box (or use **Resend invite**), the contact is added and the invitation is made, but nothing is emailed. A box titled "Invite created. It was not sent." shows the link with **Copy link**. Copy it and send it to the client yourself.

- The link is shown only once. After **Done** it cannot be shown again. If it is lost, **Resend invite** makes a new one, and the link made before stops working.
- It works for 7 days and can be used once.
- Treat the link like a password. It signs the client in to the portal, so send it only to that client.

When email is set up, the invitation is emailed and no link is shown. If email is set up but the send fails, the screen says the invitation could not be delivered and to check the SMTP settings; no link is shown.

### Resending

Each contact row has two email actions:

- **Resend invite** (envelope) \u2014 sends the full invitation again with a fresh 7-day link. Use this when the client says they never got it, or the link has expired.
- **Email a portal sign-in link** (key) \u2014 asks first, then sends the ordinary sign-in link, which expires in **15 minutes**. Use this when someone is trying to get in right now. It needs email: without it the screen says SMTP is not configured and no link is shown.

Sending either one cancels any earlier link for that contact. A contact can receive at most **5 links an hour**, shared with the requests they make themselves from the login page, so repeated clicks can lock them out of self-service for the rest of the hour \u2014 the screen tells you when that happens.

### "They never got the email"

Check these in order:

1. **The box was not ticked.** Adding a contact sends nothing unless **Email them an invitation now** is ticked. Use **Resend invite**.
2. **Email is not set up.** The app says so instead of showing a green tick, and shows the link for you to copy (see above). To have invitations emailed, set email up under System Settings.
3. **Spam or a filtered address.** The message comes from your firm's configured sending address.
4. **Paused contact.** A paused contact cannot be invited; reactivate them first.

### The same person at two different firms

A portal contact belongs to one client. If the same email address is set up under two of your clients, those are two separate contacts. When that person asks for a sign-in link from the portal's front page they receive **one email per client**, each opening that client's portal \u2014 there is no firm-picker screen, and the one they click decides where they land. A link you send from a specific client's contact list always opens that client.
`,
  },
  {
    id: 'portal-client-categorization',
    title: 'Letting clients suggest categories',
    category: 'Client Portal',
    summary: 'Clients answer "what was this?" in the portal; staff approve, override or send back from Practice \u2192 Uncategorized. A suggestion never posts on its own.',
    body: `Chasing a client for "what was this $340 payment?" by email is slow and the answer arrives detached from the transaction. Turn this on and the client sees the list themselves.

## What the client sees

A **What was this?** page in the portal, listing only the activity nobody could classify: bank lines the categorizer could not place, and amounts already sitting in suspense. Rows the software categorized confidently are **not** shown \u2014 inviting a client to second-guess a correct answer just manufactures review work.

Each row shows the date, the cleaned-up description, the amount, and \u2014 when the row came from a bank feed \u2014 the bank's own wording under the name as **On your statement:**, so the client can match it to their statement. The picker offers income and expense categories only, by name, with no balances and no account numbers. There are two extra answers: **Personal, not business** and **I am not sure** (which asks for a note). Each row has its own **Save answer** button, so an answer is kept the moment it is saved; **Save all** at the bottom saves every row that has an answer. Staff still get one email per sitting: it goes out after the client has been quiet for five minutes (thirty at most), with the total. If a save fails the row says why (signed out, staff preview, too many saves) and what was typed stays on the screen.

## The note

Every row has a note box, always available and never gated on picking a category. A client who cannot name the account can nearly always say what the payment was for, and that sentence is usually the useful half. A note on its own is a complete answer: it goes up as **I am not sure** with the note attached, which is exactly what that means.

Picking **I am not sure** without writing anything is refused, with the reason shown, rather than silently going nowhere \u2014 unless the client has named who it was paid to, which counts as saying what they know.

## The payee

Every row also asks **Who was it paid to or from?** \u2014 a list of every active contact (vendors and customers alike, on every row), plus **Someone not in this list\u2026**, which opens a box for a name. A payee on its own is a complete answer: it goes up as **I am not sure** with the payee attached. On **Practice \u2192 Uncategorized \u2192 Client suggested** the answer shows in a **Payee** column; a typed name carries a **Not in contacts** badge. To apply a typed name, pick or add that contact in the row's Payee picker (or the toolbar's override payee picker), then approve. Approving sets the payee on the posted transaction \u2014 for an amount already in suspense, in the same step that moves it out. A payee-only answer still needs a category from you before it can be approved.

Staff read the note in its own **Note** column on Practice \u2192 Uncategorized \u2192 Client suggested, in full and wrapped, beside what the client picked. When the client could not name an account, the note is the answer, so it is not buried as small print under the category. The same tab also lists answers the company's own team members sent from **Banking \u2192 Uncategorized**, marked **Team member**; a **Client** badge marks portal answers.

A client returning to the page sees its own note read back on any row still waiting, so it knows what it already said.

## Sending in the receipt

Each row also has **Attach a photo or receipt**. Photos and PDFs, up to 10 MB each and ten files per transaction. This is deliberately separate from the answer: a client often has the picture but not the category, or remembers the receipt after already answering, so the file uploads the moment it is chosen rather than waiting for the answer to be saved.

The file lands on the same paperclip staff already use on Practice \u2192 Uncategorized \u2014 there is no separate client inbox to check. A file attached to a bank line before it posts stays visible on the posted row afterwards.

A client sees and can remove only the files it sent. Documents the firm attached to the same transaction are never listed in the portal, not even by filename.

## What staff see

Answers arrive on **Practice \u2192 Uncategorized \u2192 Client suggested**, and an email goes to staff who have access to that client. Nothing has posted. For each answer you can:

- **Approve** \u2014 posts it, using the same machinery every other categorization uses, so voided entries are refused rather than forced. A row dated in a closed period opens the **Closed period** window (see *The suspense account and the Uncategorized screen*).
- **Approve with override** \u2014 pick a different account when the client was close but not right, or when they said "not sure" or "personal".
- **Send back** \u2014 with a reason, which the client sees in the portal.
- **Mark all read** \u2014 clears the unread badge without approving anything.

An answer whose amount or date has **changed** since the client gave it is flagged **Changed** and is excluded from bulk approval; you have to look at it and use **Approve anyway**. This matters because bank feeds rewrite amounts as a transaction settles, so an answer given against $42.50 must not be swept through once the row reads $58.10. An answer for something already handled by someone else closes itself rather than being blamed on the client.

## Asking the client to come and look

Clients do not check the portal on their own. On **Practice \u2192 Uncategorized \u2192 In suspense** there is an **Ask the client for help** button that emails, and optionally texts, the portal contacts who have **Can suggest categories** ticked for that client, asking them to log in and answer "What was this?". Nobody else is offered \u2014 a contact without the tick would log in and find nothing.

The message says how many transactions are waiting, carries the portal login link, and can take a personal note. Before you send, the screen tells you what the client will actually find:

- **The portal switch is off** for the firm \u2014 nothing is sent until it is on.
- **Nobody has the tick** \u2014 go to Practice \u2192 Client Portal and tick a contact.
- **The queue is empty** \u2014 the rows you are looking at sit in an account that is not the tagged suspense account, so the client's page is blank. You can send anyway, but you have to say so.

After sending, the result names each contact. When the server has no mail service, the email shows "not sent: email is not set up on this server".

Texting needs the firm's SMS switch on (Practice \u2192 Client Portal settings) and an SMS provider on the server; otherwise the option is greyed out with the reason. A contact who has texted **STOP** is never messaged on that channel. Every send is logged with the other portal messages, so the reminders dashboard shows opens and clicks, and each contact shows when they were last asked. The wording can be changed under Practice \u2192 Reminders \u2192 Templates, trigger **Ask client to categorize**.

### Sending a reminder

Next to it is **Send reminder**, for the second and third time of asking. It is the same screen and the same rules, with two differences:

- **The wording is reminder wording** \u2014 "Reminder: N transactions still need your answer" \u2014 and has its own template under Practice \u2192 Reminders \u2192 Templates, trigger **Remind client to categorize**, so it does not read like the first message.
- **Only the people who still owe you an answer are ticked.** A contact who was asked and has sent nothing back since is badged **No answer since you asked**; someone who already answered is left unticked so they are not nagged. If nobody has been asked yet, the screen says so and ticks everyone.

What the client sees on their side is unchanged: the same **What was this?** page, now announced by a banner across the top of their portal home rather than a tile at the bottom.

### Chasing them automatically

To stop having to remember, set up a schedule under **Practice \u2192 Reminders \u2192 Schedules** with the trigger **Uncategorized transactions**.

The cadence is a list of days counted from the first message. **3, 7, 14** means: chase them now, again three days later, again at seven days, again at fourteen \u2014 then stop. Chasing starts again only if something is still waiting after they next answer.

It goes quiet on its own when:

- **the client answers** \u2014 the clock restarts from their answer, so someone who has just done a batch gets a few days' peace before the next nudge about what is left;
- **the queue empties** \u2014 nothing waiting, nothing sent;
- **they have had enough mail this week** \u2014 the schedule's weekly limit counts every portal message that contact received, not just these, so a client already being chased for documents is not buried;
- **it is the middle of the night** \u2014 quiet hours are respected (in the schedule's own time zone), and nothing goes out twice in one day whatever the cadence says.

Contacts who have opted out by replying STOP are never texted, exactly as with a manual send. The wording comes from the same **Remind client to categorize** template, so what you write there is what the automation sends.

## Turning it on

Two switches, both off by default. Enable **PORTAL_CATEGORIZE_V1** for the tenant, then tick **Can suggest categories** for each portal contact on Practice \u2192 Client Portal. Staff also need **UNCATEGORIZED_REVIEW_V1** to see the review queue.

The per-contact tick is the one people miss: the tenant switch alone shows the client nothing. It defaults to off, and re-saving a contact's company list without it turns it back off. Attaching files rides on the same tick \u2014 there is no separate permission for it.`,
  },
  // ─── Tax Estimator ────────────────────────────────────────────
  {
    id: 'tax-estimator-overview',
    title: 'Tax Estimator — what it is and what it is not',
    category: 'Tax Estimator',
    summary: 'A firm-side estimate of a household\'s federal and state income tax, built from the books. An estimate, not tax advice.',
    body: `The Tax Estimator gives the accounting firm a running estimate of a household's income tax for the year, built from the general ledger of every linked client company. It appears as the **Tax Estimator** group in the sidebar for firm staff when an administrator turns on TAX_ESTIMATOR_V1 for the firm's practice tenant (see "Turning on the Tax Estimator").

## What it does

- Pulls profit from the books of each linked company (Schedule C, Schedule F, partnership, S corporation, C corporation) and projects it to the end of the year.
- Combines it with the household's other income, adjustments, credits and withholding.
- Computes federal tax (brackets, self-employment tax, QBI deduction, Medicare surtaxes, NIIT, loss limits), state tax for each state the household files in, and the quarterly payment vouchers.
- Compares scenarios ("buy a truck in December", "raise Maria's wages") side by side.
- Freezes finalized estimates as snapshots, prints a PDF, adds a section to a Report Pack, and can share a read-only view with the client in the portal.

## What it is not

- **It is an estimate, not tax advice and not a tax return.** Every printed or shared estimate carries the firm's disclaimer. The preparer remains responsible for the figures.
- It never posts anything to the books.
- Nothing is computed from information the books do not hold. Wages from a job outside the linked businesses are entered per person in the **People** card of Annual settings (W-2 box 1 and box 3), never as an adjustment: an adjustment is treated as business income and would lose the Social Security wage-base offset. Interest, dividends, gains and other outside items are entered as adjustments.

## Version 1 limits

These are known approximations. They also appear on the Assumptions list of every snapshot.
- Adjustments are allocated by their cadence (monthly; quarterly amounts split one third per month; annual amounts spread over the active months; one-time in its month), and withholding is treated as paid evenly through the year.
- The QBI loss carryforward from earlier years is not modeled; losses net within the year only.
- AMT is not modeled. Unrecaptured section 1250 gain and collectibles gain are entered on Annual settings (or come from accounts treated as such) and are taxed at up to 25% / 28% on the Schedule D worksheet.
- Each person's retirement plan type (SEP, solo 401(k), SIMPLE or none) is set in the People card; when it is not recorded the limit is figured as a SEP and the estimate warns. A solo 401(k) or SIMPLE without a recorded employee deferral assumes the maximum deferral was made. There is no SIMPLE 60 to 63 catch-up. Charitable 60 percent of AGI limits and mortgage-interest limits are not applied. MAGI is taken as AGI for the SALT, Schedule 1-A and passive-loss phase-outs.
- State tax uses each state's rate schedule, standard deduction, starting point and capital gains rule for the year where the platform has them (all still marked unverified until checked). Features a schedule cannot express (New York and Connecticut benefit recapture, tax tables with midpoints, the Utah taxpayer credit, standard-deduction phase-outs, capital gain deductions limited to in-state or long-held assets) are simplified and the estimate says so. When a state has no schedule on file, the row's effective rate is used with a warning. Local and county taxes are not included.
- State penalty add-ons that compound or run per month (for example MI, VT, IN, UT, ID, DC, CT, DE) are noted rather than computed, and the estimate may differ.
- A C corporation with a short current year, annualized corporate installments (Form 2220), the large-corporation extra penalty rate and the $500 minimum are not modeled.
- A prior-year overpayment is dated at the original due date; a late-filed prior return is not modeled.
- Tax parameters and state rules that are still marked unverified are used, with a warning wherever they matter. Treat those figures with extra care until they are verified.

## Where to go next

Taxpayers, persons and links; entity tax setup; annual settings and scenarios; reading the estimate; payments, snapshots and the portal each have their own article in this category.`,
  },
  {
    id: 'tax-estimator-taxpayers',
    title: 'Tax Estimator — taxpayers, persons and links',
    category: 'Tax Estimator',
    summary: 'Create a household, add its people, and link the client companies they own, even across different client books.',
    body: `A **taxpayer** is the household or filer the estimate is for. It belongs to your **firm**, not to one client, so one taxpayer can link companies that live in different client books, as long as your firm manages them and you personally have access to them.

## Create a taxpayer

Open **Tax Estimator > Taxpayers** and choose **New taxpayer**. Enter the display name, the filing status and the two-letter resident state. If you work for more than one firm, pick the firm first. The list can be searched by taxpayer or person name and filtered by filing status or state.

## Persons

On the taxpayer page, add each person on the return. Mark exactly one as the **primary taxpayer**. For each person you can record date of birth, blindness and the other flags that drive the standard deduction. Under **Months eligible for self-employed health insurance**, check only the months in which the person had no employer-subsidized plan available; the deduction is allowed only for those months. **All months** and **No months** are shortcuts.

## Links to companies

A **link** ties one person to one company for the tax year and says how they share in it:
- **Profit %, Loss % and Capital %** (capital is informational).
- **Partner SE status** for partnerships: general, limited, or LLC member manager, with a memo.
- **Activity type**: active, passive, rental or investment. Passive and rental activities only offset passive income. For rentals, tick active participation to allow the rental loss allowance (up to $25,000, phased out by income).
- **QBI eligibility**: default for the activity, or an override with a reason (for example a rental that is not a trade or business).
- **Allowed loss override**: an amount plus a reason, when the preparer has figured the allowed loss outside the tool.

The page warns when profit or loss percentages for a company do not add up to 100.

## Outside businesses

The **Outside businesses** card (under Entity links) is for businesses whose books are **not in MyBooks**: a K-1 from a partnership or S corporation, a spouse's practice, a farm kept elsewhere. Choose **Add outside business** and enter the name, **entity type** (Schedule C, Schedule F, S corporation, partnership or C corporation), the **owner** (taxpayer or spouse), **profit %** and **loss %**, the **activity type** (and active participation for a rental), **partner SE status** or **officer** where they apply, **QBI eligibility**, **specified service business**, and the state the income is sourced to. These carry forward from year to year. A business both spouses own is entered once per spouse.

Then pick the tax year and choose **Enter amounts**:
- **Entry mode**: **Full-year projection** uses the amounts as entered; **Year to date** takes the amounts through a month you pick and projects them to December like the books (every amount is treated as recurring).
- **Amounts are**: the **entity total** (100%, allocated by the owner's profit or loss %) or the **owner's share** (already the owner's share, for example from a K-1; the % is shown for information only). New years start as full year and owner's share.
- The income or loss by type (ordinary, rental, interest, dividends, capital gains, section 1231), guaranteed payments (partnership), officer wages and the health add-on (S corporation), owner health insurance and retirement, W-2 wages and UBIA for the QBI deduction, and an allowed-loss override. A loss is entered as a negative number.

Outside businesses get the same treatment as linked companies: self-employment tax, the QBI deduction, passive-loss and excess-business-loss limits, the net investment income tax and state sourcing. On the **Calculation** tab they read "Outside MyBooks · entered"; an owner's-share entry shows just the owner's line, labelled "(K-1 share, N% owned)". A **C corporation** is estimated on its own (calendar year) and is not part of the household's totals. For the annualized-income method, full-year amounts are spread evenly by month and year-to-date amounts are prorated, so a period that ends after the year-to-date month uses the regular installment. They never block readiness; the readiness list just notes they were entered manually.

## Dependents

The **Dependents** card under Persons lists the household's children and other dependents. For each one enter the name, **date of birth**, relationship, whether they are a **qualifying child** or a **qualifying relative**, and, when they apply, the months they lived with the taxpayer (blank means all year), **full-time student** and **permanently disabled**. **First / last tax year counted** lets a dependent drop off (for example a child who will file on their own). No Social Security number is collected.

The estimate works out each dependent's age at December 31 of the tax year and from it:
- the **child tax credit** for a qualifying child under 17 (a child who turns 17 on December 31 no longer counts), with the refundable **additional child tax credit** limited by earned income;
- the **credit for other dependents** for everyone else (17 and older, students, qualifying relatives);
- the **child and dependent care credit** for a child under 13 (a child who turns 13 during the year still counts; enter only the care expenses before the birthday) or a disabled dependent, using the care expenses entered on **Annual settings**;
- the **state** personal and dependent exemptions or exemption credits for the resident state.

A qualifying child who fails the age test (19 or older, not a student under 24, not disabled) or lived with the taxpayer six months or less keeps the treatment you chose, with a warning to review it. The earned income credit is not computed (a warning shows when the income is low enough that it may apply), and **head of household** is not chosen for you: a single filer with a qualifying child gets a reminder to check the filing status.

## Portal contacts

The **Portal contacts** panel on the taxpayer page links client portal contacts to the taxpayer. Linking does not by itself show them anything; see "Tax Estimator in the client portal".

## Archive

**Archive** removes a taxpayer from the working list without deleting its history or snapshots.

## Who can see what

You see a company link only if the company is in a client your firm actively manages and you have access to that client. A link to a client you can no longer reach is shown as "no longer managed by your firm" and is left out of the numbers for you.

## Who can see which taxpayer

Super admins see every taxpayer of the firm. For everyone else:
- **Who can see this taxpayer** (card on the taxpayer page): a taxpayer can be limited to named people. Once the list has names, **only the people listed and super admins — including firm admins — can see this taxpayer**: a firm administrator who is not on the list cannot see it either. The list replaces every other rule for that taxpayer: the people on it see it whether or not they can open any of its linked clients, and the setting below makes no difference. A lock icon in the taxpayer list marks taxpayers with a list. The picker offers active firm administrators, staff and read-only members who have Tax Estimator access. The list must always keep at least one firm administrator (or super admin), so someone can manage it; if you remove yourself you are asked first, because you lose access to the taxpayer.
- **Taxpayers without a list**: firm administrators see them. Other staff and read-only firm members see them only after a firm administrator turns on **Tax Estimator: view taxpayers** for them (Firm > Staff > Access rights; OFF by default). Access to a client company alone does not show its taxpayers. With the access right, the **linked clients rule** applies (firm estimator settings, "Staff see only taxpayers linked to clients they can access"; ON by default): you see a taxpayer only when you have access to at least one client company it is linked to — turn the setting OFF to show every unlisted taxpayer to everyone holding the access right. You see only the linked companies in clients you can open.
- **Your own new taxpayers**: a taxpayer with no links yet is visible to the person who created it, with or without the access right.
- If you see no taxpayers at all, the list says **Ask a firm admin for Tax Estimator access**.
- **Full estimate for listed people**: someone on a taxpayer's list (a firm administrator too) sees all of its linked companies, even in clients they can't otherwise open — the estimate, readiness, payments, Schedule AI figures, snapshots, PDFs and the Report Pack Tax Estimate section all include them. The estimate page says "Includes companies outside your client access because you're on this taxpayer's access list", and those links carry a "Via access list" badge. The list does not open those clients themselves: no switching into them, no entity tax setup or treatments, and no adding, editing or removing links into them (a firm administrator can remove a link). PDFs and snapshots made this way are marked in the audit log.

A taxpayer you may not see is simply "Taxpayer not found", everywhere: the list, the estimate, payments, PDFs, snapshots and the Report Pack Tax Estimate section. Only firm administrators can change the setting; a list can be changed by super admins and by firm administrators who can see the taxpayer. Every change of the setting, a list or the access right is recorded in the audit log. The client portal is not affected: portal contacts see the taxpayers they are mapped to.`,
  },
  {
    id: 'tax-estimator-entity-setup',
    title: 'Tax Estimator — entity tax setup and account treatments',
    category: 'Tax Estimator',
    summary: 'Tell the estimator how each company is taxed and how each profit and loss account should be treated.',
    body: `Each linked company has an **Entity tax setup** page (from the taxpayer's link list). It has three parts.

## Tax profile

- **Entity type** comes from the company's Trial Balance tax profile (1040, 1065, 1120-S, 1120). If the company has no Trial Balance profile you can set the type here; once a profile exists it wins. To use a different type for one tax year (for example an LLC that files 1065 but elected S corporation status for 2026), use **Entity type for <year>** in the year inputs below — the card then shows "Overridden for 2026 (TB profile says 1065)".
- **Tax accounting method** defaults to the company's accounting method; override it only if the return uses a different method.
- **State sourcing** records which states the entity's income is sourced to, used for nonresident partners and shareholders.
- Flags for **Specified service trade or business (SSTB)**, **Rental is a trade or business (QBI)**, **Large corporation** and **Farmer** (or not) change which rules apply.

## Year inputs

**Entity type for <year>** (per entity and year): "Use TB profile" (the default) or Schedule C, Schedule F, S corporation, Partnership or C corporation. The chosen type wins over the Trial Balance tax profile and the setting above for that tax year only; the Trial Balance profile and other years are not changed. The estimate follows it: an S corporation has no self-employment tax on the owner's share and can have officer wages (owner links for that year can be marked officer); a partnership has guaranteed payments and partner self-employment tax; a C corporation is estimated at the entity level and leaves the owners' individual totals. Treatments or link settings that only fit the other type are ignored with a warning, never an error. The Calculation tab shows "Entity type overridden: S corp (TB profile says 1065)" on the company line and the preparer assumptions page states it; the client copy shows only the type used.

Also per entity and year: an optional **W-2 wages override** (with a required reason) and **UBIA**. The QBI wage limit uses the W-2 wages from accounts treated as W-2 wages in the books unless you override them. If UBIA is blank, the UBIA part of the QBI limit is not computed and the estimate says so.

**Projection method** (per entity and year) decides how the rest of the year's **ordinary** income is projected:
- **Run rate** (the default): the year-to-date recurring income per month times the months left.
- **Prior-year seasonal (scaled)**: last year's remaining months, scaled by how this year compares to the same months last year. Example: through September this year's recurring income is 120,000; last year January to September was 100,000 and October to December 80,000, so the year projects 120,000 + 80,000 x 1.2 = 216,000 (the run rate would give 160,000). The scale is kept between 0.25 and 4.
- **Prior-year seasonal (dollar)**: last year's remaining months as they were (120,000 + 80,000 = 200,000).

Last year's figures come from the same company's books, through the same GL tax treatment and with non-recurring items left out. Other kinds of income (interest, dividends, gains, rental) keep the run rate. If last year's books are not complete (every month needs activity) or the figures do not support a trend, the estimate uses the run rate and shows a warning, also on the readiness list. The Calculation tab shows the method on the company line with a "Run rate would be" note. Not available for C corporations or businesses outside MyBooks.

## GL tax treatment

The estimator reads the company's profit and loss accounts and needs to know what each one means for tax. The treatment table lists every account with its book amount, its Trial Balance tax code, a status (Mapped, Suggested, None, or Unmapped with activity) and the **tax effect**:
- Ordinary, as booked (the default).
- Characters for income accounts (long-term or short-term capital gain, section 1231, interest, dividends), plus **Long-term gain: unrecaptured §1250 (25%)** and **Long-term gain: collectibles (28%)**: those two are long-term gains that also feed the 25% / 28% worksheet amounts (projected like the other gains and allocated by the owner's profit %).
- Owner items that belong on the owner's return instead of the entity, for example self-employed health insurance, owner retirement contributions, or estimated tax payments (payments are removed from profit and recorded as payments).
- W-2 wages, guaranteed payments, personal items to drop, and so on.
- **Non-recurring** marks one-off items so they are not projected forward.
- Where an item belongs to a specific person, pick the person.

**Owners linked to this business only.** The person and taxpayer lists for W-2 wages (officer wages), owner or officer health insurance, owner or officer retirement, guaranteed payments and estimated tax payments show only the owners linked to this business (and that you may see). If the list is empty, link the owner to this business first: **Taxpayers > the taxpayer > Entity links**. Saving a person who is not linked is refused; a row saved earlier with an unlinked person keeps working but the estimate and the readiness list warn about it.

**Split between owners.** One account can be shared between several owners:
- **By %**: the rows must total exactly 100%. **Default from ownership** fills each owner's profit percentage from their link (rescaled to 100% across the owners listed). Each month is split by these percentages.
- **By $ (year)**: a fixed annual amount per owner for the tax year. Each owner gets the fixed amount and the **last** owner in the list takes the difference between the books' total and the fixed amounts (the estimate warns about the difference). Until the year is complete, the year-to-date books amount is shared in proportion to the fixed amounts.

Example: **6800 Salaries - Officers** of 101,640.24 split 60% / 40% gives one shareholder 60,984.14 of officer wages and the other 40,656.10. S corporation shareholder health insurance split the same way is added to each shareholder's W-2 box 1 (not Social Security or Medicare wages) with their health insurance deduction. Estimated tax payment accounts can be split between taxpayers: each taxpayer's payment ledger gets its share of every payment. The calculation trace shows every share ("6800 Salaries - Officers 101,640.24 x 60% -> Kurt"). **Use one owner** goes back to a single person.

A single transaction can be marked non-recurring too: open it (from Transactions or an account register) and use **Mark non-recurring** on the **Tax Estimator** card. The card appears for firm staff when the Tax Estimator is on for that client and the company is linked to a taxpayer; the register shows an **NR** badge on flagged transactions. Mark recurring undoes it.

An account with activity and no mapping is treated as ordinary and raises a warning. **Suggestions are never applied automatically**: review each one and accept or dismiss it. A treatment mapped by another firm that shares the same books is shown read-only.

## Readiness

The readiness panel lists what would make the estimate unreliable: unreconciled accounts, suspense balances, unmapped accounts with activity, and links to companies outside your reach. The Through month selector shows the same checks for any month.`,
  },
  {
    id: 'tax-estimator-annual-settings',
    title: 'Tax Estimator — annual settings, prior-year data, scenarios and adjustments',
    category: 'Tax Estimator',
    summary: 'Set up a tax year, enter prior-year figures for safe harbor, build scenarios and add adjustments.',
    body: `Open the taxpayer and choose **Annual settings**, then pick the **Tax year**. If the year has not been set up the page offers to create it.

## Year inputs

- **Deduction method**: automatic (larger of standard and itemized), standard forced, or itemized forced, with the itemized detail (SALT is capped and phased down by the platform parameters, enter what was actually paid).
- **Federal tax method**: bracket computation or an **Effective-rate override** when you only want to apply a rate you provide.
- **Other nonrefundable and other refundable credits**: credits NOT tied to dependents (education, energy, foreign tax and so on). The child tax credit, the credit for other dependents, the additional child tax credit and the care credit are computed from the taxpayer's dependents; do not enter them here. Nonrefundable credits are taken in this order: care credit, child tax credit / credit for other dependents, then these other credits, never below zero.
- **Child and dependent care expenses paid** for the year (Form 2441). The credit is figured on up to $3,000 for one qualifying person or $6,000 for two or more, limited to the earned income of the lower-earning spouse on a joint return, times the percentage for the year (2025: 35 percent stepping down to 20 percent; 2026 and later: 50 percent stepping down to 35 percent, then to 20 percent at higher incomes). Married filing separately gets no care credit in the estimate.
- **Federal withholding (annual)** and **State withholding (annual)**.
- **People**: for each person, **W-2 wages (box 1)** and **Social Security wages (box 3)** from jobs outside the linked businesses, the **retirement plan** (SEP, solo 401(k), SIMPLE or no plan) and, for a solo 401(k) or SIMPLE, the **employee deferral**. Leave box 3 blank to use box 1; box 3 is usually higher when there are 401(k) deferrals, and the estimate warns how much SE tax that may overstate. Also here: deductions allocable to investment income (Form 8960), the **lived apart all year** flag for married filing separately, and the farmer or fisherman gross-income figures (this year and prior year) when the farmer rules apply.
- **HSA coverage** per person, and **Schedule 1-A**: the chips show the senior deduction (from each person's date of birth) and the totals for tips, overtime and car loan interest; **Edit Schedule 1-A** opens a dialog for the per-person amounts. Schedule 1-A is not allowed when married filing separately, and the screen says so.
- **Prior-year total tax and prior-year AGI**, used for the prior-year safe harbor. They are stored encrypted and only decrypted when an estimate is computed. The 110 percent prior-year test applies above $150,000 of prior-year AGI ($75,000 if married filing separately).
- **Recommended rule**: the safe-harbor rule shown outlined on the summary. Left on the firm default unless you change it here.

## States

The **States** table has one row per state, with exactly one resident state.

**How each state's tax is computed** ("Tax computed by"):
- **State rate schedule** (the default): the state's own computation for the year — its starting point (federal AGI or federal taxable income; a state that computes its own income starts from federal AGI as an approximation), its capital gains rule (for example Missouri subtracts 100% of capital gains from 2025, Arkansas excludes 50% of net long-term gains, Wisconsin 30%, North Dakota 40%, Hawaii caps the rate on gains, Montana taxes gains on their own schedule), Missouri / Alabama / Oregon's deduction for federal income tax, its standard deduction and exemptions, then its tax brackets for the filing status. Choose **Custom** base to enter the state taxable income yourself (taken as entered).
- **Effective-rate override**: the rate you enter times the base (the earlier method). The rate box on a schedule row is only a fallback, used when no schedule is on file for the year (the estimate warns).

**Nonresident tax** (nonresident rows on the schedule): **State's method** (the default) figures the tax as if you were a resident on all income and multiplies it by the income sourced to the state ÷ federal AGI (the ratio method most states use); for states that tax only the in-state income (for example Georgia, Pennsylvania, Illinois) it applies the schedule to the sourced income less the deductions prorated by that ratio. **Sourced income × rate** keeps the flat estimate. The resident state's credit for tax paid to another state is the smaller of that tax and the resident tax × the income sourced there ÷ the resident state AGI.

Washington has no income tax but taxes long-term capital gains over the standard deduction (7%, plus 2.9% over $1 million from 2025); a Washington resident row computes it (no estimated payments; due with the return).

Existing rows switched to the rate schedule when this shipped; the rate you had entered is kept as the override value, so choosing **Effective-rate override** brings the earlier figure back. Snapshots already issued are unchanged. For the resident state the estimate subtracts the state's **personal and dependent exemptions** from the base (when the base is federal AGI or federal taxable income; a custom base is taken as entered) and its **personal and dependent exemption credits** from the tax, using the platform's state rules (for example Arkansas's $29 credits, Georgia's dependent exemption, Missouri's head-of-household exemption). Phase-outs and income tiers are not modelled; the estimate says so for the states that have them. Nonresident rows take no exemptions. Per-state inputs such as withholding, credits and prior-year state figures live here too, and there is an optional other-state credit override.

## Scenarios

Every year has a **Base** scenario. Use the scenario tabs to clone, rename or delete scenarios (Base can never be deleted, and there is a cap on how many you can keep). A scenario holds its own adjustments, so "Buy truck in December" can change one thing without touching the base case. Tick **Show this scenario in the client portal** on a selected what-if to let portal contacts pick it (see "Tax Estimator in the client portal"); the client sees its name as written.

## Adjustments

An adjustment is anything the books do not know: a one-time sale, a bonus, interest and dividends, a planned purchase, an owner retirement contribution. Each has a label, amount, the person it belongs to (or the household), a cadence, a start and end month, a percent applied, a memo and a **Non-recurring** flag. **Run-rate from GL** fills the amount from the books. Do not enter outside W-2 wages as an adjustment; use the People card.

How an adjustment is spread over the year depends on its **cadence**: monthly amounts go in every active month, a quarterly amount is split one third per month of the quarter, an annual amount is spread over the months from start to end, and a one-time amount lands in its month. The allocation strip shows the result. A GL-linked adjustment uses the actual amounts through the last closed month and then the plan amount, or, with no plan amount, the year-to-date run-rate. A GL-linked adjustment flagged **Non-recurring** is never run-rated: only its actuals (and any plan amount) count.

## Firm settings

**Firm settings** (on this page) set your firm's defaults: the safe-harbor rule (default is the lesser of the current-year and prior-year rules), the disclaimer text that prints on every estimate, and **Client portal shows** (the live estimate, or the latest finalized snapshot).`,
  },
  {
    id: 'tax-estimator-reading-estimate',
    title: 'Tax Estimator — reading the estimate',
    category: 'Tax Estimator',
    summary: 'The summary screen: actuals-through date, readiness, the calculation table, trace, warnings and unverified parameters.',
    body: `**Tax estimate** on the taxpayer page opens the summary. Everything on it is computed on request from the live books and the platform's tax parameters.

## Controls

- **Actuals through** defaults to the last closed month and is labeled that way. Choosing a later month that is not reconciled shows an amber warning.
- **Scenario** switches the figures; the choice is kept in the address, so a reload or a shared link stays on it.
- **Refresh** recomputes, **Print / Download PDF** produces the PDF, **Finalize & issue vouchers** freezes a snapshot (see "Payments, snapshots and the PDF").

## Readiness banner

Lists what weakens the figures: unreconciled accounts by company, suspense balances, unmapped accounts with activity, links out of your reach, parameters marked unverified or provisional, and state rules marked unverified. Items for a company link to its Entity tax setup page. With clean books you get a green banner. If the tax year has no seeded parameters the engine falls back to the nearest year and says the figures are provisional.

## Key figures

Projected total (federal and state), paid and withheld so far, the next federal payment with its date and days away (or overdue), and the marginal rate with the effective rate beneath it.

## Calculation table

One row per line of the calculation. The year-to-date tax-basis column is filled for income lines only; the projected column is filled everywhere. Chips explain special cases: "Capped at limit" (for example SEP contributions), "Passive loss suspended", "Rules unverified" on a state, and nonresident rows labeled as effective-rate estimates.

## Trace

Click **Trace** on a line, such as Regular income tax, to open a drawer showing each step: the label, amount, formula, the parameter source and the marginal rate. Esc or the close button dismisses it.

## Warnings and the footer

The warnings list is exactly what the calculation raised. The footer repeats the disclaimer, shows the parameter and state-rule status and the engine version. If a parameter is missing the page names the key and offers **Try again**.

## Special cases

Farmers (the two-thirds rule), C corporations and large corporations get their own summary cards, and a federal tax below the minimum shows the schedule for reference only.

## Self-employment tax by person

Shows a tile per person with the SE tax, the SE income it is figured on and the half of SE tax deducted from income. Additional Medicare tax is shown once below the tiles, because it is figured on the whole return (Form 8959).`,
  },
  {
    id: 'tax-estimator-safe-harbor-vouchers',
    title: 'Tax Estimator — safe harbor, Schedule AI, vouchers and penalty',
    category: 'Tax Estimator',
    summary: 'How required payments are figured, what the voucher table shows and how the underpayment penalty is estimated.',
    body: `## Safe harbor

The safe-harbor card shows **both** rules side by side: 90 percent of the current-year tax, and 100 percent (110 percent for higher incomes) of the prior-year tax. The **recommended** rule is outlined and carries a badge with its source (firm default or a taxpayer override). Each rule shows the required amount, withholding counted, paid, and the remaining balance. If prior-year data is missing, the card says why the prior-year rule is unavailable. The firm default is the lesser of the two.

## Vouchers

The voucher table has one tab per jurisdiction (federal and each state). For each installment it shows the due date, the regular amount, the **Schedule AI** amount (bold where annualizing lowers the installment), the W-2 withholding credit, the amount from the estimate, paid, remaining, the estimated penalty and a status. A late installment shows a **Pay now (catch-up)** amount. A state that requires no estimates shows "none required"; several states also have income thresholds that are modeled.

## Schedule AI

For income that is uneven through the year (a seasonal business, a big December sale), the annualized installment method of Form 2210 Schedule AI can reduce earlier installments. The estimator computes the Schedule AI columns from the books by period and uses them wherever they lower the amount due. Snapshots store the period figures.

## Penalty

The underpayment penalty is estimated per installment from the due date to the earlier of the date it is paid or the return due date, with payments applied to the earliest unpaid installment, at the quarterly federal rate (split wherever the rate changes). A prior-year overpayment applied to the estimate counts from the original due date. State penalties use each state's rule where it is modeled, and some states' compounding add-ons are noted only. The penalty is an estimate, not the amount the IRS will assess.

## Payments ledger

Payments the estimator knows about come from two places. **GL rows** (estimated tax payments found in the books) are read-only and show the account and company. **Manual payments** (date and amount required) can be added, edited or deleted by firm staff with write access; read-only staff see the ledger without the controls. The figures refresh after every change.

## Why a voucher amount can change

Moving actuals-through, switching scenario, a payment arriving, or an updated parameter all recompute the amounts. A finalized snapshot never changes.`,
  },
  {
    id: 'tax-estimator-snapshots-pdf',
    title: 'Tax Estimator — payments, snapshots, finalize, the PDF and Report Packs',
    category: 'Tax Estimator',
    summary: 'Freeze an estimate, compare it with live, download the PDF and add it to a Report Pack.',
    body: `## Snapshots

A **snapshot** is an immutable copy of an estimate as it stood on the day: every figure, the trace, the warnings, the parameters and state rules it used, the voucher schedule and the assumptions. A snapshot is created when you:
- choose **Finalize & issue vouchers** (add an optional note, for example "Q4 vouchers sent to client"),
- download the PDF, or
- generate a Report Pack that contains the tax-estimate section.

Snapshots cannot be edited or deleted. Finalize a new one instead. The **Snapshots** list on the summary page shows scenario, date, reason and note. Open one to see its figures, the **Assumptions** list and the **Voucher schedule**, and to download its PDF.

**Compare with live** lists every figure that changed since the snapshot, which warnings were added or resolved, and any parameter or state-rule changes made by an administrator in the meantime. If the snapshot includes a client you can no longer reach, the page says so.

Printing the same estimate twice on the same day reuses the same PDF snapshot rather than filling the list.

## PDF

**Print / Download PDF** on the summary (and **Download PDF** on each scenario card of the compare page) produces tax-estimate-YEAR-NAME.pdf (a what-if scenario adds its own name to the file name): summary, federal, state, safe harbor, vouchers, warnings, assumptions and the firm disclaimer. The figures equal the screen. Read-only staff can download; users outside the firm cannot.

The **Businesses included** list at the top shows who owns each linked business and their share, for example "Owners: Maria Rivera 50%" (the loss share is added only when it differs from the profit share). After the payment vouchers the PDF starts a new page, **Detailed calculation**: the same lines as the **Calculation** tab (income by business, wages, adjustments, AGI, the deduction, QBI, taxable income, each federal tax, each state and the totals) with the **YTD tax basis** and projected columns. It prints in the client copy too (the Report Pack section), without the review markers; neither copy includes the trace.

## Scenario compare

**Scenarios** on the taxpayer page compares up to three scenarios: A is required, B and C optional. Cards show each total, the change from the first scenario, the next federal payment or overpayment; the table below goes line by line and can hide the change columns.

## Report Pack section

In a Report Pack for a linked company, add **Tax Estimate** (group Tax). Pick the taxpayer, and optionally the scenario, in the section options. The report's as-of date sets actuals-through to that month; otherwise the last closed month is used. Only firm staff may include it, and generating the pack freezes a snapshot with the reason "report pack". A pack run records who requested it so the section is re-checked against that person's access.`,
  },
  {
    id: 'tax-estimator-client-portal',
    title: 'Tax Estimator in the client portal',
    category: 'Tax Estimator',
    summary: 'Share a read-only estimate with the client, choose per contact what they see (summary, quarterly estimates, payments, PDF) and which scenarios, and control live versus snapshot.',
    body: `Clients can see their own estimate and payment vouchers in the portal, on a phone or a desktop. Nothing is shared until you turn it on.

## What the client sees

The portal home shows a **Tax estimate** tile. The page shows the projected total (federal and state), the next payments with due dates (a **Past due** badge when late), federal estimates paid and withheld, the payments on record, a **Download payment vouchers** button and the firm disclaimer. It is labeled "as of" a time for a live estimate, or "prepared" on a date for a snapshot. The client does **not** see persons, other owners, adjustments, rates, the calculation trace, parameters, safe-harbor workings or prior-year figures. That is the default view; you can show each contact more or less (below).

## Choosing what each contact sees

Each portal contact has its own switches, so a spouse or a bookkeeper can see less than the owner. Open the taxpayer page > **Portal contacts > What they see**, or **Practice > Client Portal**, edit the contact and use **Tax estimates in the portal**. One setting covers every taxpayer the contact can open.

- **Calculation summary** (off by default): income by business showing only the household's share (never the business's total or other owners), the adjustments total, adjusted gross income, the standard or itemized deduction, the QBI deduction, taxable income, income tax, credits, self-employment and other taxes, the federal total, the tax per state and the grand total. No rates, formulas or adjustment detail.
- **Quarterly estimates and vouchers** (on): the installment schedule, the next payment and the voucher download.
- **Payments on record** (on): the estimated-tax payments received.
- **Download the estimate PDF** (off): a PDF of exactly what this contact sees in the portal — the projected total plus the sections switched on above. It never shows business totals, other owners, rates or adjustment detail (it is not the Report Pack client copy).

The projected total always shows. A switched-off section is not sent to the portal at all. Turning a switch **on** needs firm staff with Tax Estimator access; the client's own staff can only turn switches off. Every change is recorded in the audit log, and so is every estimate-PDF download. **View as Client** shows exactly what the previewed contact sees.

## Sharing scenarios

The **Base** scenario is always shown. To share a what-if, open Annual settings, select the scenario and tick **Show this scenario in the client portal**. When more than one scenario is shared the client gets a scenario picker. Clients see the scenario name exactly as you wrote it, so name it for them ("If you buy the truck").

## What must all be true

1. The portal and Tax Estimator features are on for the client's tenant (CLIENT_PORTAL_V1 and TAX_ESTIMATOR_V1).
2. The contact is linked to the taxpayer (Tax Estimator > taxpayer > **Portal contacts > Add contact**).
3. The taxpayer has a link, for the year, to a company of the contact's tenant, and that company's access has **Tax estimates** ticked. Find it on **Practice > Client Portal** under the contact's company permissions. The contact list shows an **Estimates access** badge when it is set.
4. The year has annual settings.

If any item fails the portal says no estimate is shared, and it never reveals whether a taxpayer exists. Granting the toggle requires firm staff; client users cannot grant it. **Remove** on the contact also revokes the access.

## Live or snapshot

Set **Client portal shows** on the taxpayer (or the firm default in Firm settings): **Live estimate** (recomputed on request and cached briefly) or **Latest finalized snapshot** (shows only after you finalize). With snapshot mode and no finalized snapshot, the taxpayer is still listed in the portal, and opening it shows "Your accountant has not finalized an estimate for {year} yet. Check back soon." ("No tax estimate shared yet." appears only when nothing at all is shared with the client.) In snapshot mode each shared scenario shows its own latest finalized snapshot, and a scenario without one is not offered.`,
  },
  {
    id: 'tax-estimator-dashboard-cards',
    title: 'Tax Estimator cards on the dashboards',
    category: 'Tax Estimator',
    summary: 'Next estimated payment, projected tax and paid vs required on the company dashboard; vouchers due and taxpayers behind on the Tax Estimator home.',
    body: `The Tax Estimator adds cards to two dashboards. Opening a dashboard never runs an estimate: the cards show figures that were already computed, and each one says where they came from (**Live estimate** or **Finalized estimate**) and **as of** when.

## Company dashboard

For each taxpayer linked to the company you are working in, three cards appear under the financial snapshot:
- **Next estimated payment**: the next federal and state voucher (installment, due date, amount, and Paid or Unpaid).
- **Projected tax for the year**: the projected federal plus state total, the change since the last finalized estimate, and the month the books were read through.
- **Paid vs required to date**: estimated payments made against the vouchers due so far, and how far behind the taxpayer is. Firm staff also see the estimated underpayment penalty.

**Turn them on per taxpayer.** The cards appear only for taxpayers whose **Show on linked company dashboards** switch is on (taxpayer page, under the details). It is **off by default** for every taxpayer, so no company dashboard shows tax cards until someone turns it on. Staff who can edit the taxpayer change it, and each change is recorded in the audit log. With the switch off the taxpayer's cards appear for nobody — staff or owner — and the section disappears when no taxpayer qualifies. The Tax Estimator home cards below are not affected.

**Who sees them.** The cards appear only when TAX_ESTIMATOR_V1 is on for the client's own tenant and a taxpayer is linked to the company.
- **Firm staff** with Tax Estimator access see every linked taxpayer they are allowed to see (the same visibility rules as the taxpayer list), a **Refresh** button that computes that taxpayer now, and **Not computed yet — Open taxpayer** when there is nothing to show yet.
- The company **owner** sees only their own estimate: the taxpayer linked to the client-portal contact that has the owner's e-mail address and **Tax estimates** access on this company. They see the same figures the client portal shows (no penalty, no other owners, rates or calculation details). If the taxpayer is set to show the latest finalized snapshot in the portal, so do the cards (the Base scenario's snapshot — the scenario the portal opens with). The cards also follow that contact's portal options: with **Quarterly estimates and vouchers** switched off, the owner sees only the projected tax, not the next payment or paid vs required. If more than one active portal contact of the client has the owner's e-mail address, the most restrictive of their options applies.
- Nobody else sees them.

**Where the figures come from.** The live estimate when it was computed today and nothing has changed since; otherwise the last finalized snapshot; otherwise nothing yet. Open the taxpayer's estimate, finalize it, or use **Refresh** to fill the cards.

## Tax Estimator home

Above the taxpayer list, firm staff see two cards across every taxpayer they can see:
- **Vouchers due in the next 30 days**: taxpayer, jurisdiction, installment, due date, amount and whether it is paid.
- **Behind on payments**: taxpayers whose estimated payments are short of the vouchers due so far, with the shortfall and the estimated penalty.

Click a row to open the taxpayer's estimate; the small refresh icon recomputes that taxpayer only. Taxpayers with a current-year setup but no estimate yet are listed under **Not computed yet**. A colleague's estimate that includes client companies you cannot reach is never shown to you; refresh to compute your own.`,
  },
  {
    id: 'tax-estimator-admin',
    title: 'Tax Estimator — enabling it and super-admin parameters',
    category: 'Tax Estimator',
    summary: 'Turn on TAX_ESTIMATOR_V1 per tenant; super admins maintain federal parameters and state rules, with audited overrides.',
    body: `## Turning on the Tax Estimator

TAX_ESTIMATOR_V1 is **off** for every tenant, including new ones. An administrator turns it on in the Feature Flags card on **Admin > Tenants > the tenant's page**.
- Turn it on for the firm's **practice tenant** (the tenant firm staff work in). Staff see the sidebar group and routes there.
- For the client portal view, it must also be on for each **client's tenant**, together with CLIENT_PORTAL_V1.
- Staff also need the tax_estimator permission (read to view, write to change data). Client users never see the module.
- Taxpayers are scoped to the firm, so a staff member only reaches the client companies they already have access to.

Turning the flag off hides the module again. Nothing is deleted.

## Tax parameters (super admin only)

**Admin > Tax parameters** lists the federal parameters for each tax year: brackets, standard deductions, Social Security wage base, QBI thresholds, retirement limits, penalty rates, due dates and so on. Each row shows its value, its **status** (verified, unverified or provisional), the citation and its source. Parameters are shipped with the release and re-synced at startup, and they are the same for every firm. A year can be created from the page, and the **Missing keys** view shows anything not yet seeded.

Use **Override** to change a value: enter the value in the units shown, and a **reason**, which is audited. **Revert** returns to the shipped value. Firms cannot override parameters.

**Mark verified** on a row records that a super admin checked the current value against its source: it sets the status to verified and records who, when and an optional note, and it is audited (it shows as "Verified" in Recent changes). Nothing else changes. **Verify all unverified** does the same for every not-yet-verified row of the year, after a confirmation. A verified row can still be overridden with a reason; the new value starts unverified until it is verified again. A verification is kept across releases as long as the shipped value is unchanged; if a release changes the value, the row takes the release's status again.

## AI parameter check (super admin only)

The **AI check** column asks Claude to confirm a parameter or state rule from **government sources only** (irs.gov, the U.S. Code, eCFR, the Federal Register, govinfo, congress.gov, ssa.gov, and the state's own revenue department and statutes). Click **Check** on a row, or **AI check unverified** to check every unverified row of the year (federal) or of one state; a progress bar shows how far it got and **Cancel** stops it. It needs AI turned on and an Anthropic API key in **Admin > AI**; otherwise the buttons are disabled and say why. Each row checked uses Anthropic usage on that key.

Each row then shows the latest result: **matches**, **differs**, **unconfirmed** (no government source confirming it was found) or **error**, with the date, and **stale** when the value changed after the check. Click the badge to see the quoted passage, the source link, the tax year it applies to and the reasoning. The app checks the AI's answer itself: the source must be on the trusted list and actually retrieved, the quote must appear in that page, the source must be for the right tax year, and the app (not the AI) compares the values. Anything that fails is shown as unconfirmed with the reason.

The check is **advisory**. It never changes a value and never marks anything verified. On a **differs** result you can click **Apply AI value**: it shows the current and new value and the source, and saves the new value as an override with an audited reason (and, if the box is ticked, the AI source as the citation). The row stays **unverified** until you check the source yourself and use **Mark verified**. Only government text you can open from the drawer counts; read it before you verify.

## State rules (super admin only)

The **States** view covers all 50 states plus DC: whether an estimate is required, thresholds, safe-harbor percentages, due dates, penalty method, farmer rules and nonresident method. Each rule has the same status, citation, override, revert and **Mark verified** controls, and **Verify all unverified** works per state and year. A state with no income tax shows "No income tax". Rules marked unverified are used and flagged: the summary shows "Rules unverified" and the readiness banner lists them.

## Verification status matters

An estimate that uses unverified or provisional values still computes, but says so in the trace, the warnings and the assumptions. Super admins and the firm's CPA should review those before the estimates are relied on for client vouchers.`,
  },
  {
    id: 'entering-bills-vendor-credits',
    title: 'Entering Bills and Vendor Credits (with the Duplicate Warning)',
    category: 'Transactions',
    summary: 'Enter a vendor bill or a vendor credit, what the "Possible duplicate" warning means, and how void bills and credits are shown.',
    body: `
## Entering Bills and Vendor Credits

A **bill** is what you owe a vendor. A **vendor credit** is what a vendor owes you back, for example for a return. Both are under **Payables** in the sidebar.

### Entering a Bill
1. Go to **Payables > Bills** and click **Enter Bill**
2. Choose the **Vendor**, the **Bill Date** and the **Due Date**
3. Type the vendor's own number in **Vendor Invoice #**
4. Add a line for each account, with its amount
5. Click **Create Bill**

A line with an amount but no account stops the save, for example "Line 2 has an amount ($60.00) but no account. Choose an account or clear the amount." Completely blank lines are ignored.

### The Duplicate Warning on a Bill
When the vendor already has a bill that is not void with the same **Vendor Invoice #**, a yellow **Possible duplicate** note appears under the number, with a link to the other bill.
- The bill is not saved until you tick **Save anyway. This is a different bill.** or change the number.
- Capital letters and spaces before or after the number are ignored, so "inv-100" and "INV-100 " are the same number.
- It is only a warning. Once **Save anyway** is ticked, the same number can be saved twice.

### Entering a Vendor Credit
1. Go to **Payables > Vendor Credits** and click **Enter Vendor Credit**
2. Choose the **Vendor** and the **Credit Date**
3. Type the vendor's number in **Vendor Credit Memo #**
4. Add the lines and click **Create Vendor Credit**

### The Duplicate Warning on a Vendor Credit
It works like the bill warning. When the vendor already has a vendor credit that is not void with the same **Vendor Credit Memo #**, a yellow **Possible duplicate** note appears under the number, with a link to the other credit. The credit is not saved until you tick **Save anyway. This is a different credit.** or change the number.
- A credit with no memo number is never checked.
- A bill and a credit with the same number are not duplicates of each other.
- If the check itself cannot be made, for example the connection dropped, the credit saves without a warning.

### Void Bills and Credits
- A void bill stays in the Bills list with a grey **Void** badge, a balance of $0.00 and no overdue days.
- The Status filter has a **Void** choice that lists only void bills. Unpaid, Partial, Paid and Overdue never include void bills. "All statuses" shows everything.
- On the bill page, **Pay Bill** is not offered on a void or fully paid bill.
- If a void is refused (payments are applied, the period is closed, or the bill is reconciled), the reason is shown in the Void box and the box stays open.
- A void vendor credit shows a **Void** badge and $0.00 available.

### Who Can Do What
Members with view-only access to Bills do not see **Enter Bill**, Edit or Void. Without the Pay Bills permission they do not see **Pay Bills** or **Pay Bill**.
`,
  },
  {
    id: 'paying-bills',
    title: 'Paying Bills',
    category: 'Transactions',
    summary: 'Pay one or many vendor bills by check, ACH, credit card or cash, and apply vendor credits.',
    body: `
## Paying Bills

**Payables > Pay Bills** pays one or many bills in one step.

### Paying
1. Choose **Pay From** (the bank account), the **Payment Date** and the **Payment Method**: Check (Print Later), Check (Hand-written), ACH, Credit Card, Cash or Other
2. Tick the bills under **Unpaid Bills** and check the amount in **Payment** for each
3. Click **Pay Selected**

Checks chosen as **Check (Print Later)** go to **Checks > Print Checks**. See *Printing Checks*.

### Paying with a Credit Card
When the Payment Method is **Credit Card**, the first box becomes **Credit card account** and lists only accounts with the detail type Credit Card.
- The payment is recorded against the card: the card balance goes up, and the bank account is not touched.
- It records the payment only. It does not charge the card.
- If the company has no credit card account, the page says to add one in the Chart of Accounts (type Liability, detail type Credit Card).
- Switching back to another method brings back the bank account.

### Applying Vendor Credits
Credits the vendor owes you are listed under **Available Vendor Credits**. Type the amount to use in **Apply** and choose the bill under **Apply To Bill**. The bill you chose stays chosen unless that bill is unticked. When credits cover the whole amount, the button reads **Apply Credits** and no money is paid.
`,
  },
  {
    id: 'payroll-import',
    title: 'Importing Payroll',
    category: 'Transactions',
    summary: 'Import a payroll report from your payroll provider as a journal entry: one file per import, account mapping, history, reverse and delete.',
    body: `
## Importing Payroll

**Payroll > Import Payroll** turns a report from your payroll provider into a payroll journal entry. The steps are **Upload**, **Map**, **Validate** and **Preview & Post**.

### Before the First Import
Set up the payroll accounts under **Payroll > Account Mapping** (also the **Payroll Account Mapping** card on the Settings page, and the link "Set up the payroll accounts first" on the upload step). It needs full access to Payroll Import.

### Uploading
- **One file per import.** If you drop two files, the first is used and a note says so.
- A checks file, for example the one from Payroll Relief, is uploaded on its own as a separate import.
- Gusto contractor payments are a separate export. Import that file on its own, as a second import.
- The provider guide on the upload step says which report to export for each provider.

### Mapping
The header row of the file is found automatically. If the wrong row is picked as the header, delete the title rows above the column names in the file and upload it again.

### Validating and Posting
- If validation cannot run, the step shows "Validation could not run" with the reason, and **Try again** and **Back to mapping**.
- The import is filed under the company selected in the company switcher. **Payroll > Import History** lists that company's imports.

### Import History
From Import History you can resume an unfinished import, and reverse or delete an import. If a reverse or delete is refused, the reason is shown and the box stays open. View-only members see the history only, without the Resume, Reverse, Delete and New Import buttons.

A person who has been excluded from a company does not see that company's payroll imports and cannot open them.

### Not Supported Yet
- **Toast "Custom Reports"** (the layout with one row for each earning or tax) cannot be imported as it comes from Toast. If you have Toast Payroll Pro, use the JE Report instead. Otherwise reshape the report in Excel to one row per employee, with one column for each earning and tax, then upload it and map the columns by hand.
- A second, companion file in the same import.
`,
  },
  {
    id: 'closing-date-password',
    title: 'Closing Date and the Closing Date Password',
    category: 'Settings',
    summary: 'Close the books up to a date (lock date), and set, change, remove or reset the closing date password that protects the closed period.',
    body: `
## Closing Date and the Closing Date Password

### The Closing Date
The closing date closes every transaction dated on or before it. It is shown in two places, and both show the same date:
- **Settings > Preferences**, section **Closing & Lock**, field **Lock Date**
- **Trial Balance > TB Settings**, card **Closing date**

What closing does:
- Client users cannot add, change or void a transaction dated on or before the closing date.
- Firm staff are warned first and, on some screens, can confirm and continue. The override is written to the audit log.
- Adjusting journal entries are still allowed, unless a closing date password is set (below).

When a save is refused, the message starts "This change was not saved. This period was closed on {date}." and then says what to do.

### Who Can Change the Closing Date
On both screens: the company owner, an accountant, a firm administrator of the firm that manages the company, or a super admin. Bookkeepers and read-only users cannot. They see the date greyed out with "Only the owner, an accountant or a firm administrator can change this date." On Preferences the Company Settings permission is needed too; a bookkeeper can still save the other preferences.

### What the Password Does
A closing date password is optional. When one is set:
- changing the closing date needs the password;
- saving, changing or voiding anything dated on or before the closing date needs the password. A staff confirmation alone is not enough;
- adjusting journal entries dated in the closed period need it too.

Knowing the password lets a person post into the closed period. It does not let them change or remove the password.

### Setting, Changing and Removing the Password
Both screens show **Closing date password:** Set or Not set, with buttons.
- **Set password** — type the new password twice. It must be at least 12 characters. It is never shown again, so store it safely.
- **Change password** — type the current password, then the new one twice.
- **Remove password** — type the current password. After this the closing date works without a password again.

Who can do this: the same people who can change the closing date (owner, accountant, firm administrator, super admin), and they also need the Company Settings permission. Everyone else sees the buttons greyed out with the reason.

A wrong current password is refused. After 10 wrong tries a person has to wait 15 minutes. Every set, change and removal is written to the audit log (who and when, never the password).

### Forgotten Password
Only the **company owner** (or a super admin) can reset a forgotten closing date password. An accountant or firm administrator can change the password with the current one, but cannot reset a forgotten one. They see the line "Forgot the password? Only the company owner can reset it, on this screen."

1. The owner opens **Settings > Preferences** (Closing & Lock) or **Trial Balance > TB Settings** (Closing date)
2. Click **Forgot password**, beside Change password and Remove password
3. Type **Your sign-in password**. This is the password you sign in to MyBooks with; the old closing date password is not needed. If you signed in through the firm sign-in (single sign-on), this box is not shown; go on to the next step
4. Type the **New closing date password** twice (at least 12 characters), or tick **Remove the password instead of setting a new one**
5. Click **Reset password** and confirm

The old closing date password stops working, and everyone who used it needs the new one. A wrong sign-in password says "Your sign-in password is not correct."; ten wrong tries in 15 minutes lock further tries for the rest of the 15 minutes. Every reset and every refused try is written to the audit log.

An owner (or super admin) who signed in through the firm sign-in (single sign-on) is not asked for a sign-in password: the box is not shown, and the reset is made after the confirmation. The audit log records that the reset came from a single sign-on session. Signed in with a MyBooks password, the sign-in password is always asked for.

### Where the Password Is Asked
When you save something dated in the closed period, a window titled **Closed period** opens.
- If the company has a closing date password, it asks for **Closing date password**. Type it and confirm, and the action is carried out. A wrong password says "That closing date password is not correct." and asks again.
- If the company has no password, firm staff are asked to confirm instead, and a client user only gets the explanation.

The window appears, among other places, on:
- **Batch Entry** — Save All
- **Bank Feed** — Approve (one line or many) and Undo
- **Practice > Uncategorized** — Save, Categorize and Post to suspense on Not posted; Save, Set category and Set payee on In suspense; Approve on Client suggested
- **Trial Balance > Adjusting Entries** — posting, saving, reversing or voiding an entry

A few actions are simply refused in a closed period, with the reason shown and no window: setting only a payee on a suspense entry in Practice > Uncategorized, the bulk edit on the Transactions list, and returning a printed check to the queue.
`,
  },
  {
    id: 'receipts-inbox',
    title: 'Receipts Inbox',
    category: 'Transactions',
    summary: 'View receipts that clients and staff uploaded, attach each one to a transaction, or dismiss it. Receipts here are not read by AI.',
    body: `
## Receipts Inbox

**Practice > Receipts Inbox** lists the receipts and documents that were uploaded for a client. It follows the **Attachments** permission.

### What You See
The list opens on **All** statuses. Use the Status box to narrow it. The statuses are: Not read yet, Could not be read, Unmatched, Auto-matched, Attached, Dismissed, Awaiting routing, Statement imported and In statement review.

Receipts uploaded here are **not read automatically**. A new upload shows **Not read yet** and stays that way until a staff member deals with it. (The receipt capture window on an expense is different: it does read the receipt. See *Receipt OCR & Statement Parsing*.)

### Working a Receipt
Each row has:
- **View the file** (the eye) — opens the file in a new tab. Allow pop-ups for this site
- **Attach to a transaction** (the paperclip) — for receipts that are Not read yet, Could not be read or Unmatched
- **Dismiss** — for a receipt you do not need

### Attaching
1. Click the paperclip. The **Attach to a transaction** window opens
2. If the receipt has an amount on record, suggested transactions are listed. Otherwise search by payee, amount, number or memo. The search looks in the receipt's own company
3. Click **Attach**. The receipt then shows **Attached**

Attach links the receipt to the transaction here in the Receipts Inbox. It does not add the file to the transaction's own Attachments panel. To have the file on the transaction itself, upload it there as well.

### Statements
A bank statement that arrives here can be sent to the statement import with **Route statement**. That needs full access to Attachments.

The dashboard count of receipts to review includes receipts that are Not read yet.
`,
  },
  {
    id: 'reminder-schedules',
    title: 'Reminder Schedules',
    category: 'Client Portal',
    summary: 'Set up automatic reminders to clients for unanswered questions, document requests and uncategorized transactions, with quiet hours and a time zone.',
    body: `
## Reminder Schedules

**Practice > Reminders** sends clients automatic reminders. Nothing is sent until someone adds a schedule: a new firm has none.

### Adding a Schedule
1. Go to **Practice > Reminders** and click **New schedule**
2. Choose the **Trigger**:
   - **Unanswered question** — questions sent to the client that are still open
   - **Document request** — documents you asked for and have not received
   - **Uncategorized transactions** — see *Letting clients suggest categories*
3. Set **Cadence (days, comma-separated)**, for example 3, 7, 14
4. Choose the **Channel**: Email only, SMS only, Both or Escalating. **Unanswered question** schedules are Email only; the Channel box is locked with the note "Question reminders are sent by email"
5. Set **Max per week**, the quiet hours and the **Time zone for quiet hours**
6. Save

A schedule cannot be edited. To change one, delete it and add a new one.

### Quiet Hours and Time Zone
Nothing is sent during a schedule's quiet hours. The hours are read in the schedule's own time zone. A new schedule starts in the time zone of the person creating it, and it can be changed in the window. The schedule list shows the zone next to the hours. Older schedules are in UTC and are labelled "UTC".

### Questions Must Be Sent First
A question asked from Close Review or with **Ask Client** on a transaction is saved as a draft. Reminders about it start only after it has been sent with **Send all** on **Practice > Client Portal > Questions**.

### Old Kinds of Schedule
A schedule or template for W-9 pending, Recurring task or Magic-link expiring is shown with the label "does not send yet". Nothing is sent for it. Delete it.

### Dispatch Now
**Dispatch now** sends what is due straight away. Only the company owner (and a super admin) sees the button.

### Stopping Reminders
- **For everyone**: the company owner can switch **Enable reminders** off in **Practice > Client Portal > Settings**. That stops everything the schedules send on their own, and Dispatch now. It does not stop what a person sends by hand: Send all for questions, the first notice of a document request, Remind now, and report notices.
- **For one person**: there is no stop button for a single person. Set the contact to Paused in **Practice > Client Portal > Contacts** (the **Pause** button on their row). This also stops their portal sign-in.
- **Text messages** end with "Reply STOP to opt out.", and a client who texts STOP is not texted again.
- Reminder emails cannot be stopped by replying to them. Nothing reads email replies.

### Opens and Clicks
The tiles at the top count messages sent and opened. The owner can switch **Track when reminders are opened** off in Client Portal > Settings. New emails are then not counted as opened; clicks on the portal link are still counted.

### Templates
The wording of each message can be changed under **Templates** on the same page. Document request templates can use {first_name}, {description}, {period_label}, {due_date}, {portal_link} and {firm_name}.

### Who Can Use It
Reminders follow the **Contacts** permission. The portal settings above can be changed only by the company owner (or a super admin). Other staff see them greyed out with "Only the company owner can change these portal settings."
`,
  },
  {
    id: 'center-1099',
    title: '1099 Center',
    category: 'Reports',
    summary: 'Collect W-9s from vendors, check TINs, export the 1099-NEC file, and e-file with Tax1099.',
    body: `
## 1099 Center

**Practice > 1099 Center** tracks the vendors who may need a 1099 for the tax year: what they were paid, whether a W-9 is on file, and what has been filed. It follows the **Contacts** permission.

### Asking for a W-9
1. Click **Request W-9** on the vendor's row
2. Choose how to send it and click **Send W-9 request**

The screen then says what really happened:
- "Sent by email." or, when a text went too, that it was sent by email and text.
- If no mail service is set up: the request was saved, but nothing was sent. Set the service up under System Settings, then send the request again. The same is said for texts when no text provider is set up.
- If the email went and the text failed, it says so with the reason.

### Checking TINs (IRS Bulk TIN Matching)
**Download TIN file** makes the file for the IRS matching service, and the result file is imported back afterwards. The file contains full taxpayer numbers, so both steps are for the **company owner**, an accountant or a super admin only. For everyone else both buttons are off, with the reason shown.

### Exporting and Corrections
- **Export 1099-NEC** makes the filing file. It is for the company owner (or a super admin) only. For others it is greyed out with "Only the company owner can export the 1099 file".
- **Create correction** is also owner only; other people do not see it.
- **Export does not file anything with the IRS.** It only makes a file.

### E-file with Tax1099
**E-file with Tax1099** sends the forms to Tax1099. In production this is a real filing with the IRS.
- The confirmation states how many vendors and what total will be sent, and lists the vendors left out for a missing TIN or address.
- If any of those vendors is already in an earlier submission for that year and form (submitted, processing or accepted), the window shows that submission: date, reference, status and vendor count. You must tick **I want to file these vendors again** before **File again** works. Without it nothing is sent.
- A rejected or failed submission does not count. A test (sandbox) submission does not block the real filing.
- After a successful submission the button is off for that year and form until the page is reloaded.
- To change an amount that was already filed, use a correction, not a second submission.
`,
  },
  {
    id: 'practice-report-builder',
    title: 'Report Builder (Practice)',
    category: 'Reports',
    summary: 'Build a client report from a template, publish it to the client portal, and notify the client.',
    body: `
## Report Builder

**Practice > Report Builder** makes a report for a client from a template, for a period, and publishes it to the client portal. It follows the **Reports** permission. (Report Packs, under Reports, are a different feature: they bundle the standard reports into one PDF.)

### Making a Report
1. Click **New report**
2. Choose the **Template**, the **Company** and the period
3. Open the report and click **Compute** to fill it with figures from the books
4. Review it, and add a summary or notes where the template has room for them

### Publishing
Click **Publish** when the report is ready. A published report is in the client's portal straight away.

Tick **Notify client** to email the portal contacts who have Financials access. The number in brackets is how many will be emailed; "(none)" means no active portal contact has that access.

After publishing, the banner says what really happened:
- "Published and notified" with the names, when the notice went out
- "Published, but SMTP is not configured, so no notice was emailed." when no mail service is set up. The report is already in the portal; set email up under System Settings and tell the client yourself
- "Published, but the client notice was not sent" with the reason, when the email failed

### Sharing a Link
A published report has **Copy link**, which copies a client view link that opens without signing in, and **Revoke link** to switch that link off. A new link can be copied afterwards.
`,
  },
  {
    id: 'ai-chat-assistant',
    title: 'AI Chat Assistant',
    category: 'AI Processing',
    summary: 'What the chat assistant needs before it appears, and what is sent to the AI provider.',
    body: `
## AI Chat Assistant

The chat assistant is a slide-out panel that answers questions about Vibe MyBooks and explains accounting terms.

### What It Needs
The chat button appears only when all of these are true:
1. A system administrator has turned on AI processing and chat for the installation
2. **Enable chat assistant for this company** is ticked in **Settings > Preferences**
3. The company owner has accepted AI processing for this company in **Settings > AI Processing**

If the third step is missing or out of date, the chat button does not appear until the owner accepts.

### What Is Sent
What you type, and the screen you are on, are sent to the AI provider.
`,
  },
  {
    id: 'online-payments-stripe',
    title: 'Online Payments (Stripe)',
    category: 'Settings',
    summary: 'Connect Stripe so customers can pay shared invoice links by card, and set up the Stripe webhook with the two events it needs.',
    body: `
## Online Payments (Stripe)

**Settings > Online Payments (Stripe)** connects your Stripe account, so customers can pay by credit card or digital wallet on a shared invoice link.

### Setting It Up
1. Log in to your Stripe Dashboard
2. Go to **Developers > API Keys** and copy the publishable key and the secret key
3. Go to **Developers > Webhooks** and click **Add endpoint**
4. Set the endpoint URL to the address shown in the Setup Instructions on the settings page (it ends in /api/v1/stripe/webhook)
5. Select two events: **payment_intent.succeeded** and **charge.refunded**. Without charge.refunded, refunds made in Stripe are not recorded in MyBooks
6. After creating the endpoint, copy the **Signing secret** (it starts with whsec_)
7. Paste the **Publishable Key**, **Secret Key** and **Webhook Signing Secret** on the settings page and click **Connect Stripe**

### Who Can Change It
Only the company owner, or a firm member with the Integrations & payments access right, can change payment settings.

### Disconnecting
**Disconnect** asks first. Online payments are switched off and the saved keys are deleted.

### Confirmation Emails
A customer who pays online gets a confirmation email, when email is set up. Payments you record yourself on **Receive Payment** send no email.
`,
  },
];
