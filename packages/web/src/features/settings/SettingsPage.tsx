// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { Link } from 'react-router-dom';
import {
  SlidersHorizontal,
  Building2,
  FileText,
  Users,
  Printer,
  Tag,
  HardDrive,
  ScrollText,
  Download,
  Scale,
  Mail,
  Key,
  Shield,
  FileArchive,
  Upload,
  Cloud,
  CreditCard,
  Brain,
  ListTree,
  MonitorUp, HelpCircle,
  Plug,
} from 'lucide-react';
import { useMe } from '../../api/hooks/useAuth';
import { usePermissions } from '../../api/hooks/usePermissions';
import { useSimpleMode } from '../../hooks/useSimpleMode';

const settingsCards = [
  {
    to: '/settings/preferences',
    icon: SlidersHorizontal,
    title: 'Preferences',
    description: 'Accounting method, fiscal year, tax rate, currency, and display options',
  },
  {
    to: '/settings/company',
    icon: Building2,
    title: 'Company Profile',
    description: 'Business name, address, phone, and logo',
  },
  {
    to: '/settings/invoice-template',
    icon: FileText,
    title: 'Invoice Template',
    description: 'Customize invoice layout and appearance',
  },
  {
    to: '/settings/email',
    icon: Mail,
    title: 'Email (SMTP)',
    description: 'Configure outbound email for invoices and notifications',
  },
  {
    to: '/settings/ai',
    icon: Brain,
    title: 'AI Processing',
    description: 'Review and consent to AI-assisted categorization, receipt OCR, and statement parsing',
  },
  {
    to: '/settings/ai/diagnostics',
    icon: Brain,
    title: 'AI Diagnostics',
    description: 'Check which AI tasks are working for your workspace and when each was last verified',
  },
  {
    to: '/settings/report-labels',
    icon: FileText,
    title: 'Report Headings',
    description: 'Customize section headings for P&L, Balance Sheet, and Cash Flow — plus an optional report footer',
  },
  {
    to: '/settings/detail-types',
    icon: ListTree,
    title: 'Detail Types',
    description: 'Add custom account detail types for the chart of accounts and report grouping',
  },
  {
    to: '/settings/suspense-account',
    icon: HelpCircle,
    title: 'Suspense Account',
    description: 'Choose which account holds amounts nobody has categorized yet',
  },
  {
    to: '/settings/online-payments',
    icon: CreditCard,
    title: 'Online Payments (Stripe)',
    description: 'Accept credit card and digital wallet payments on invoice links',
  },
  {
    to: '/settings/check-printing',
    icon: Printer,
    title: 'Check Printing',
    description: 'Check layout, formatting, and print settings',
  },
  {
    to: '/settings/payroll-accounts',
    icon: ListTree,
    title: 'Payroll Account Mapping',
    description: 'Choose the accounts payroll imports post wages, taxes, and deductions to',
  },
  {
    to: '/settings/tags',
    icon: Tag,
    title: 'Tags',
    description: 'Manage tag groups and tags for categorizing transactions',
  },
  {
    to: '/settings/backup',
    icon: HardDrive,
    title: 'Backup & Restore',
    description: 'Create backups and restore from previous snapshots',
  },
  {
    to: '/settings/screen-share',
    icon: MonitorUp,
    title: 'Screen Sharing',
    description: 'Who from your firm viewed screens through Get help, and when',
  },
  {
    to: '/settings/audit-log',
    icon: ScrollText,
    title: 'Audit Log',
    description: 'View a log of all changes made to your data',
  },
  {
    to: '/settings/export',
    icon: Download,
    title: 'Export Data',
    description: 'Export accounts, contacts, items, tags and transactions (by date range) to CSV',
  },
  {
    to: '/settings/opening-balances',
    icon: Scale,
    title: 'Opening Balances',
    description: 'Set starting balances when migrating from another system',
  },
  {
    to: '/settings/tenant-export',
    icon: FileArchive,
    title: 'Export Company Data',
    description: 'Export your company data as an encrypted file for your accountant',
  },
  {
    to: '/settings/tenant-import',
    icon: Upload,
    title: 'Import Client Data',
    description: 'Import a client\'s company data from another Vibe MyBooks installation',
  },
  {
    to: '/settings/remote-backup',
    icon: Cloud,
    title: 'Remote Backups',
    description: 'Schedule automatic backups to SFTP, WebDAV, or email',
  },
];

// Cards whose pages are gated server-side on company_settings:update
// (readonly / templated roles get 403 there since 2026-08-18). Hiding them
// keeps the UI honest with the API; the backend stays the real gate.
const REQUIRES_COMPANY_SETTINGS_UPDATE = new Set([
  '/settings/backup',
  '/settings/export',
  '/settings/opening-balances',
  '/settings/tenant-export',
  '/settings/tenant-import',
  '/settings/remote-backup',
  '/settings/storage',
]);

export function SettingsPage() {
  const { can } = usePermissions();
  const { data: me } = useMe();
  const canManageCompany = can('company_settings', 'update');
  const { restricted: simpleRestricted } = useSimpleMode();
  const allCards = [
    ...settingsCards,
    {
      to: '/settings/team',
      icon: Users,
      title: 'Team',
      description: 'Manage users who have access to your books',
    },
    {
      to: '/settings/security',
      icon: Shield,
      title: 'Security (2FA)',
      description: 'Two-factor authentication and your password',
    },
    {
      to: '/settings/api-keys',
      icon: Key,
      title: 'API Keys',
      description: 'Generate keys for external integrations and automation',
    },
    // Staff only, as its page and server route are.
    ...((me?.user as { userType?: string } | undefined)?.userType === 'client' ? [] : [{
      to: '/settings/connect-claude',
      icon: Plug,
      title: 'Connect to Claude',
      description: 'Use Claude with your books: the address, what is missing, and step-by-step guides',
    }]),
    {
      to: '/settings/connected-apps',
      icon: Key,
      title: 'Connected Apps',
      description: 'Manage third-party apps authorized to access your data',
    },
    {
      to: '/settings/storage',
      icon: HardDrive,
      title: 'File Storage',
      description: 'Configure where uploaded files are stored (local, cloud, S3)',
    },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Settings</h1>
      <p className="text-sm text-gray-500 mb-6">Manage your company configuration, data, and preferences.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
        {allCards.filter((card) => canManageCompany || !REQUIRES_COMPANY_SETTINGS_UPDATE.has(card.to))
          // Payroll mapping is for members who can change payroll imports
          // (its route asks the same), and not for Simple Mode.
          .filter((card) => card.to !== '/settings/payroll-accounts' || (can('payroll_import', 'update') && !simpleRestricted))
          .map((card) => (
          <Link
            key={card.to}
            to={card.to}
            className="bg-white rounded-lg border border-gray-200 shadow-sm p-5 hover:border-primary-300 hover:shadow-md transition-all flex items-start gap-4 group"
          >
            <div className="p-2 rounded-lg bg-gray-100 group-hover:bg-primary-50 transition-colors">
              <card.icon className="h-5 w-5 text-gray-600 group-hover:text-primary-600 transition-colors" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-900 group-hover:text-primary-700 transition-colors">
                {card.title}
              </h3>
              <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{card.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
