// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useSimpleMode } from '../../hooks/useSimpleMode';
import { isSimpleModeHiddenPath } from '../../simple-mode';
import { useNavigate } from 'react-router-dom';
import { BarChart3, DollarSign, Users, Landmark, Receipt, BookOpen, Wallet, Layers, Plus } from 'lucide-react';
import { Button } from '../../components/ui/Button';

const reportGroups = [
  {
    title: 'Financial Statements',
    icon: BarChart3,
    reports: [
      { label: 'Profit and Loss', path: '/reports/profit-loss' },
      { label: 'Balance Sheet', path: '/reports/balance-sheet' },
      { label: 'Cash Flow Statement', path: '/reports/cash-flow' },
      { label: 'Assets by Account', path: '/reports/assets-by-account' },
      { label: 'Liabilities by Account', path: '/reports/liabilities-by-account' },
      { label: 'Equity by Account', path: '/reports/equity-by-account' },
    ],
  },
  {
    title: 'Receivables',
    icon: DollarSign,
    reports: [
      { label: 'AR Aging Summary', path: '/reports/ar-aging-summary' },
      { label: 'AR Aging Detail', path: '/reports/ar-aging-detail' },
      { label: 'Customer Balance Summary', path: '/reports/customer-balance-summary' },
      { label: 'Customer Balance Detail', path: '/reports/customer-balance-detail' },
      { label: 'Invoice List', path: '/reports/invoice-list' },
    ],
  },
  {
    title: 'Sales',
    icon: DollarSign,
    reports: [
      { label: 'Sales by Customer', path: '/reports/sales-by-customer' },
      { label: 'Sales by Item', path: '/reports/sales-by-item' },
      { label: 'Revenues by Category', path: '/reports/revenue-by-category' },
    ],
  },
  {
    title: 'Expenses',
    icon: Receipt,
    reports: [
      { label: 'Expenses by Vendor', path: '/reports/expense-by-vendor' },
      { label: 'Expenses by Category', path: '/reports/expense-by-category' },
      { label: 'Vendor Balance Summary', path: '/reports/vendor-balance-summary' },
      { label: 'Transactions by Vendor', path: '/reports/transaction-list-by-vendor' },
    ],
  },
  {
    title: 'Accounts Payable',
    icon: Receipt,
    reports: [
      { label: 'AP Aging Summary', path: '/reports/ap-aging-summary' },
      { label: 'AP Aging Detail', path: '/reports/ap-aging-detail' },
      { label: 'Unpaid Bills', path: '/reports/unpaid-bills' },
      { label: 'Bill Payment History', path: '/reports/bill-payment-history' },
      { label: '1099 Preparation', path: '/reports/ap-1099-prep' },
    ],
  },
  {
    title: 'Banking',
    icon: Landmark,
    reports: [
      { label: 'Bank Account Balances', path: '/reports/bank-balances' },
      { label: 'Bank Reconciliation', path: '/reports/bank-reconciliation-summary' },
      { label: 'Deposit Detail', path: '/reports/deposit-detail' },
      { label: 'Check Register', path: '/reports/check-register' },
    ],
  },
  {
    title: 'Tax',
    icon: Receipt,
    reports: [
      { label: 'Sales Tax Liability', path: '/reports/sales-tax-liability' },
      { label: 'Taxable Sales Summary', path: '/reports/taxable-sales-summary' },
      { label: 'Sales Tax Payments', path: '/reports/sales-tax-payments' },
      { label: '1099 Vendor Summary', path: '/reports/vendor-1099-summary' },
    ],
  },
  {
    title: 'Budgets',
    icon: Wallet,
    reports: [
      { label: 'Budget vs Actual', path: '/reports/budget-vs-actual' },
      { label: 'Budget Overview', path: '/reports/budget-overview' },
    ],
  },
  {
    title: 'General',
    icon: BookOpen,
    reports: [
      { label: 'General Ledger', path: '/reports/general-ledger' },
      { label: 'Trial Balance', path: '/reports/trial-balance' },
      { label: 'Account Activity Summary', path: '/reports/account-activity-summary' },
      { label: 'Transaction List', path: '/reports/transaction-list' },
      { label: 'Transaction Report', path: '/reports/transaction-report' },
      { label: 'Journal Entry Report', path: '/reports/journal-entry-report' },
    ],
  },
];

export function ReportsPage() {
  const navigate = useNavigate();
  const { restricted: simpleRestricted } = useSimpleMode();
  // Simple Mode (D10): a restricted user sees only the kept reports; empty groups go.
  const groups = simpleRestricted
    ? reportGroups
      .map((g) => ({ ...g, reports: g.reports.filter((r) => !isSimpleModeHiddenPath(r.path)) }))
      .filter((g) => g.reports.length > 0)
    : reportGroups;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
        <Button onClick={() => navigate('/reports/packs/new')}>
          <Plus className="h-4 w-4 mr-1" /> Build Report Pack
        </Button>
      </div>

      <button
        onClick={() => navigate('/reports/packs')}
        className="w-full text-left bg-white rounded-lg border border-gray-200 shadow-sm p-6 mb-6 hover:border-primary-300 hover:shadow transition-colors"
      >
        <div className="flex items-center gap-3">
          <Layers className="h-6 w-6 text-primary-600" />
          <div>
            <h2 className="font-semibold text-gray-800">Report Packs</h2>
            <p className="text-sm text-gray-500">
              Bundle several reports into one combined PDF you can reuse and regenerate.
            </p>
          </div>
        </div>
      </button>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {groups.map((group) => (
          <div key={group.title} className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-4">
              <group.icon className="h-5 w-5 text-primary-600" />
              <h2 className="font-semibold text-gray-800">{group.title}</h2>
            </div>
            <div className="space-y-1">
              {group.reports.map((report) => (
                <button key={report.path} onClick={() => navigate(report.path)}
                  className="block w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 hover:text-primary-600 rounded-lg transition-colors">
                  {report.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
