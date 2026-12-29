// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useSimpleMode } from '../../hooks/useSimpleMode';
import { SIMPLE_MODE_NEW_MENU, isSimpleModeHiddenPath } from '../../simple-mode';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  BadgeCheck,
  LayoutDashboard,
  Layers,
  Briefcase,
  BookOpen,
  Users,
  ArrowLeftRight,
  Plus,
  FileText,
  BarChart3,
  Landmark,
  Settings,
  LogOut,
  Grid3X3,
  Repeat,
  Paperclip,
  ScrollText,
  Tag,
  Package,
  CreditCard,
  PiggyBank,
  PenLine,
  Printer,
  Shield,
  Copy,
  Wallet,
  Wrench,
  ShieldCheck,
  ShieldAlert,
  Building2,
  UsersRound,
  HelpCircle,
  ChevronDown,
  Receipt,
  ScanLine,
  Banknote,
  RotateCcw,
  Upload,
  ClipboardList,
  Network,
  Cloud,
  FileUp,
  History,
  Store,
  Scale,
  LayoutTemplate,
  KeyRound,
  Activity,
  Sparkles,
  Plug,
  FileSpreadsheet,
  CheckCheck,
  Wand2,
  ClipboardCheck,
  Percent,
  Inbox,
} from 'lucide-react';
import clsx from 'clsx';
import { useLogout, useMe } from '../../api/hooks/useAuth';
import { signInRoute } from '../../api/client';
import { SidebarDisplayControls } from './SidebarDisplayControls';
import { CompanySwitcher } from './CompanySwitcher';
import { PracticeGroup } from './PracticeGroup';
import { TrialBalanceGroup } from './TrialBalanceGroup';
import { TaxEstimatorGroup } from './TaxEstimatorGroup';
import { FirmGroup } from './FirmGroup';
import { dispatchSidebarCollapseAll, useSidebarCollapseAll } from './sidebarEvents';
import type { LucideIcon } from 'lucide-react';
import type { ResourceKey, FirmCapabilityKey } from '@kis-books/shared';
import { usePermissions } from '../../api/hooks/usePermissions';
import { useFeatureFlags } from '../../api/hooks/useFeatureFlag';
import type { PracticeFeatureFlagKey } from '@kis-books/shared';
import { useFirmCapabilities } from '../../api/hooks/useFirmCapabilities';
import { useFirms } from '../../api/hooks/useFirms';
import { useLicense } from '../../api/hooks/useLicense';
import { isPracticeStaff, type StaffRole } from '../../hooks/usePracticeVisibility';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  // When true the item is hidden from readonly users. Default false
  // (visible to everyone). Used by GL-write features like Bulk Import
  // so a readonly account doesn't see a link that would just redirect
  // back to '/' on click.
  requiresWrite?: boolean;
  // Per-member permission resource. When set, the item is hidden unless
  // the user has at least `view` on it (see usePermissions). Only
  // affects restricted bookkeepers; everyone else resolves to full/view.
  resource?: ResourceKey;
  // The page behind the item needs this action on `resource` (its route
  // guard asks for it), so a view-only member is not shown a link that
  // would only say "no access".
  writeAction?: 'create' | 'update';
  // When true the item is shown ONLY to non-practice-staff users (a
  // bare tenant owner / self-signup client). Practice staff reach the
  // same feature via the Practice menu, so we don't double-list it.
  // Used by Banking → Rules.
  nonStaffOnly?: boolean;
  /** Hidden from firm members and super admins (they reach the same
   *  feature under Practice). UNLIKE nonStaffOnly it stays visible to
   *  non-firm accountants/bookkeepers — "firm member" is the line, not
   *  "practice staff". */
  nonFirmOnly?: boolean;
  /** Admin section only: a firm member holding this delegated admin
   *  capability sees the entry. Unannotated admin items are super-admin
   *  only. Mirrors AdminRoute's `capability` prop. */
  adminCapability?: FirmCapabilityKey;
  /** Tenant feature flag that must be ON for the item to render at all
   *  (DOM-absent when off, like the Practice group). */
  flag?: PracticeFeatureFlagKey;
}

interface NavGroup {
  label?: string;
  items: NavItem[];
}

/** In the menu only while the app asks for a license key. */
const LICENSE_PATH = '/admin/license';

const adminNavItems: NavItem[] = [
  { to: '/admin', label: 'Admin Dashboard', icon: ShieldCheck },
  { to: '/admin/tenants', label: 'Tenants', icon: Building2, adminCapability: 'admin_tenant_ops' },
  { to: '/admin/users', label: 'Users', icon: UsersRound, adminCapability: 'admin_user_support' },
  { to: '/admin/firms', label: 'Firms', icon: Briefcase },
  { to: '/admin/coa-templates', label: 'COA Templates', icon: LayoutTemplate },
  { to: '/admin/report-letters', label: 'CPA Report Letters', icon: FileText },
  { to: '/admin/tfa', label: 'Two-Factor Auth', icon: KeyRound },
  { to: '/admin/security', label: 'Installation Security', icon: Shield },
  { to: '/admin/plaid', label: 'Plaid Config', icon: Landmark },
  { to: '/admin/plaid/connections', label: 'Plaid Monitor', icon: Activity },
  { to: '/admin/ai', label: 'AI Processing', icon: Sparkles },
  { to: '/admin/mcp', label: 'MCP / API', icon: Plug },
  { to: '/admin/tailscale', label: 'Tailscale', icon: Network },
  { to: '/admin/tunnel', label: 'Cloudflare Tunnel', icon: Cloud },
  { to: '/admin/ip-allowlist', label: 'Staff IP Allowlist', icon: ShieldAlert },
  { to: '/admin/tax-codes', label: 'Tax Codes', icon: Percent },
  { to: '/admin/tax-parameters', label: 'Tax Parameters', icon: Percent },
  { to: '/admin/system', label: 'System Settings', icon: Wrench },
  { to: LICENSE_PATH, label: 'License', icon: BadgeCheck },
];

const navGroups: NavGroup[] = [
  {
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Transactions',
    items: [
      { to: '/registers', label: 'Registers', icon: ScrollText, resource: 'transactions' },
      { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight, resource: 'transactions' },
      { to: '/transactions/batch', label: 'Batch Entry', icon: Grid3X3, resource: 'batch_entry' },
      // Lands on the ENTRY screen (fill in this period's amounts) — the
      // everyday task; the template builder is one click away via
      // "Manage templates".
      { to: '/transactions/journal-templates/enter', label: 'Journal Templates', icon: LayoutTemplate, resource: 'transactions' },
      { to: '/recurring', label: 'Recurring', icon: Repeat, resource: 'recurring' },
      { to: '/duplicates', label: 'Duplicates', icon: Copy, resource: 'duplicates' },
      // Bulk historical-data import (CoA / contacts / TB / GL from
      // Accounting Power or QuickBooks Online). Visible to any
      // non-readonly staff — see StaffWriteRoute. Moved here from the
      // Admin section because the gate is no longer super-admin only.
      { to: '/imports', label: 'Bulk Import', icon: Upload, requiresWrite: true, resource: 'bulk_import' },
    ],
  },
  {
    label: 'Sales',
    items: [
      { to: '/invoices', label: 'Invoices', icon: FileText, resource: 'invoices' },
      { to: '/receive-payment', label: 'Receive Payment', icon: CreditCard, resource: 'receive_payment' },
      { to: '/banking/deposit', label: 'Bank Deposit', icon: PiggyBank, resource: 'banking' },
      { to: '/daily-sales', label: 'Daily Sales (POS)', icon: Store, resource: 'daily_sales' },
      { to: '/items', label: 'Items', icon: Package, resource: 'items' },
    ],
  },
  {
    label: 'Payables',
    items: [
      { to: '/bills', label: 'Bills', icon: Receipt, resource: 'bills' },
      { to: '/bills/capture', label: 'Bill Capture', icon: ScanLine, resource: 'bills', requiresWrite: true, flag: 'AP_BILL_CAPTURE_V1' },
      { to: '/pay-bills', label: 'Pay Bills', icon: Banknote, resource: 'pay_bills', writeAction: 'create' },
      { to: '/vendor-credits', label: 'Vendor Credits', icon: RotateCcw, resource: 'vendor_credits' },
    ],
  },
  {
    label: 'Payroll',
    items: [
      { to: '/payroll/import', label: 'Import Payroll', icon: FileSpreadsheet, resource: 'payroll_import', writeAction: 'create' },
      { to: '/payroll/imports', label: 'Import History', icon: ClipboardList, resource: 'payroll_import' },
      { to: '/settings/payroll-accounts', label: 'Account Mapping', icon: Network, resource: 'payroll_import', requiresWrite: true, writeAction: 'update' },
    ],
  },
  {
    label: 'Checks',
    items: [
      { to: '/checks/write', label: 'Write Check', icon: PenLine, resource: 'checks', writeAction: 'create' },
      { to: '/checks/print', label: 'Print Checks', icon: Printer, resource: 'checks', writeAction: 'update' },
      { to: '/checks/printed', label: 'Printed Checks', icon: History, resource: 'checks', writeAction: 'update' },
    ],
  },
  {
    label: 'Banking',
    items: [
      { to: '/banking', label: 'Banking', icon: Landmark, resource: 'banking' },
      { to: '/banking/feed', label: 'Bank Feed', icon: Inbox, resource: 'banking' },
      { to: '/banking/statement-upload', label: 'Import Statement', icon: FileUp, resource: 'banking' },
      { to: '/banking/statement-imports', label: 'Statement Processing', icon: History, resource: 'banking' },
      { to: '/banking/reconcile', label: 'Reconcile', icon: CheckCheck, resource: 'banking' },
      { to: '/banking/reconciliation-history', label: 'Reconcile History', icon: ClipboardCheck, resource: 'banking' },
      // Team members (not firm staff) suggest categories for what sits in
      // suspense; the firm reviews on Practice → Uncategorized. Hidden from
      // firm members and super admins, who use the Practice entry. readonly
      // cannot suggest (the API refuses it), so requiresWrite hides it there.
      { to: '/banking/uncategorized', label: 'Uncategorized', icon: Layers, resource: 'banking', requiresWrite: true, nonFirmOnly: true },
      // Non-firm users only — staff manage rules from Practice → Rules.
      // The route (BankingRulesRoute) redirects staff there anyway.
      { to: '/banking/rules', label: 'Rules', icon: Wand2, resource: 'banking', nonStaffOnly: true },
    ],
  },
  {
    label: 'Reporting',
    items: [
      { to: '/reports', label: 'Reports', icon: BarChart3, resource: 'reports' },
      { to: '/budgets', label: 'Budgets', icon: Wallet, resource: 'budgets' },
      { to: '/budgets/vs-actuals', label: 'Budget vs. Actuals', icon: Scale, resource: 'budgets' },
    ],
  },
  {
    label: 'Manage',
    items: [
      { to: '/accounts', label: 'Chart of Accounts', icon: BookOpen, resource: 'accounts' },
      { to: '/contacts', label: 'Contacts', icon: Users, resource: 'contacts' },
      { to: '/attachments', label: 'Attachments', icon: Paperclip, resource: 'attachments' },
      { to: '/settings/tags', label: 'Tags', icon: Tag, resource: 'tags' },
      { to: '/settings', label: 'Settings', icon: Settings },
      { to: '/help', label: 'Knowledge Base', icon: HelpCircle },
    ],
  },
];

// Menu paths nested under another menu path (Batch Entry under
// Transactions, Bank Deposit under Banking, Budget vs. Actuals under
// Budgets). On such a page only the nested entry is highlighted; the
// parent still lights up for its own pages (a transaction's detail page).
const MENU_PATHS: readonly string[] = [...adminNavItems, ...navGroups.flatMap((g) => g.items)].map((i) => i.to);

/** The longer menu paths under `to` that take the highlight from it. */
export function nestedMenuPaths(to: string, paths: readonly string[] = MENU_PATHS): string[] {
  if (to === '/') return [];
  return paths.filter((p) => p.startsWith(`${to}/`));
}

/** Whether a nested menu entry owns this location. */
export function shadowedByNested(pathname: string, nested: readonly string[]): boolean {
  return nested.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function SidebarLink({ item, end, onClick, collapsed }: { item: NavItem; end?: boolean; onClick?: () => void; collapsed?: boolean }) {
  const { pathname } = useLocation();
  const shadowed = shadowedByNested(pathname, nestedMenuPaths(item.to));
  return (
    <NavLink
      to={item.to}
      end={end}
      aria-current={shadowed ? 'false' : 'page'}
      onClick={onClick}
      // Collapsed rail: icon-only, centered, with the label surfaced via
      // title (hover tooltip) + aria-label (screen readers).
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        clsx(
          'flex items-center rounded-lg text-sm font-medium transition-colors',
          collapsed ? 'justify-center px-2 py-2' : 'gap-3 px-3 py-2',
          isActive && !shadowed ? 'sidebar-active' : 'sidebar-item',
        )
      }
      style={({ isActive }) => isActive && !shadowed
        ? { backgroundColor: '#1F2937', color: '#FFFFFF' }
        : { color: '#D1D5DB' }
      }
      onMouseEnter={(e) => {
        const el = e.currentTarget;
        if (!el.classList.contains('sidebar-active')) {
          el.style.backgroundColor = '#1F2937';
          el.style.color = '#FFFFFF';
        }
      }}
      onMouseLeave={(e) => {
        const el = e.currentTarget;
        if (!el.classList.contains('sidebar-active')) {
          el.style.backgroundColor = '';
          el.style.color = '#D1D5DB';
        }
      }}
    >
      <item.icon className="h-5 w-5 shrink-0" />
      {!collapsed && item.label}
    </NavLink>
  );
}

function AdminSection({ onNavigate, collapsed, items }: { onNavigate?: () => void; collapsed?: boolean; items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  useSidebarCollapseAll(() => setOpen(false));

  return (
    <>
      {collapsed ? (
        // Rail mode: the section toggle shrinks to an icon-only button
        // (ShieldCheck mirrors the Admin Dashboard entry).
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          title="Admin"
          aria-label="Admin"
          className="flex items-center justify-center w-full px-2 py-2 rounded-lg cursor-pointer hover:opacity-80 transition-opacity"
          style={{ color: '#9CA3AF' }}
        >
          <ShieldCheck className="h-5 w-5" />
        </button>
      ) : (
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex items-center justify-between w-full px-3 py-1.5 text-xs font-semibold uppercase tracking-wider cursor-pointer hover:opacity-80 transition-opacity"
          style={{ color: '#9CA3AF' }}
        >
          <span>Admin</span>
          <ChevronDown
            className={clsx('h-3.5 w-3.5 transition-transform duration-200', open && 'rotate-180')}
          />
        </button>
      )}
      {open && (
        <>
          {items.map((item) => (
            <SidebarLink key={item.to} item={item} end={item.to === '/admin'} onClick={onNavigate} collapsed={collapsed} />
          ))}
        </>
      )}
      <div className="my-2" style={{ borderBottom: '1px solid #374151' }} />
    </>
  );
}

// `resource`: the form's route guard asks for create on it, so the option is
// left out for a member who cannot create there.
const newTxnOptions: Array<{ label: string; path: string; resource?: ResourceKey }> = [
  { label: 'Expense', path: '/transactions/new/expense' },
  { label: 'Bill', path: '/bills/new', resource: 'bills' },
  { label: 'Vendor Credit', path: '/vendor-credits/new', resource: 'vendor_credits' },
  { label: 'Pay Bills', path: '/pay-bills', resource: 'pay_bills' },
  { label: 'Deposit', path: '/transactions/new/deposit' },
  { label: 'Transfer', path: '/transactions/new/transfer' },
  { label: 'Cash Sale', path: '/transactions/new/cash-sale' },
  { label: 'Invoice', path: '/invoices/new' },
  { label: 'Write Check', path: '/checks/write', resource: 'checks' },
  { label: 'Journal Entry', path: '/transactions/new/journal-entry' },
];

function NewTransactionButton({ collapsed }: { collapsed?: boolean }) {
  const navigate = useNavigate();
  const { restricted: simpleRestricted } = useSimpleMode();
  // Simple Mode (D13): a restricted user's New menu holds only the kept forms.
  const { can: canDo } = usePermissions();
  const options = (simpleRestricted
    ? SIMPLE_MODE_NEW_MENU.map((path) => newTxnOptions.find((o) => o.path === path)).filter((o): o is typeof newTxnOptions[number] => !!o)
    : newTxnOptions
  ).filter((o) => !o.resource || canDo(o.resource, 'create'));
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) &&
          btnRef.current && !btnRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleClick = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.top, left: rect.right + 4 });
    }
    setOpen(!open);
  };

  return (
    <>
      <button
        ref={btnRef}
        onClick={handleClick}
        title={collapsed ? 'New Transaction' : undefined}
        aria-label={collapsed ? 'New Transaction' : undefined}
        className={clsx(
          'flex items-center w-full rounded-lg text-sm font-medium transition-colors',
          collapsed ? 'justify-center px-2 py-2' : 'gap-3 px-3 py-2',
        )}
        style={{ color: '#D1D5DB' }}
        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#1F2937'; e.currentTarget.style.color = '#FFFFFF'; }}
        onMouseLeave={(e) => { if (!open) { e.currentTarget.style.backgroundColor = ''; e.currentTarget.style.color = '#D1D5DB'; } }}
      >
        <Plus className="h-5 w-5 shrink-0" />
        {!collapsed && 'New Transaction'}
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          className="w-48 bg-white rounded-lg border border-gray-200 shadow-lg py-1"
          style={{ position: 'fixed', top: menuPos.top, left: menuPos.left, zIndex: 9999 }}
        >
          {options.map((opt) => (
            <button
              key={opt.path}
              onClick={() => { navigate(opt.path); setOpen(false); }}
              className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              {opt.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}

const COLLAPSED_GROUPS_STORAGE_KEY = 'sidebar-collapsed-groups';

// First-view defaults: every labeled group starts collapsed *except*
// Transactions, which is the most common entry point. Once the user
// toggles a group, their preference is persisted to localStorage and
// these defaults no longer apply.
const DEFAULT_COLLAPSED_GROUPS: Record<string, boolean> = {
  Sales: true,
  Payables: true,
  Payroll: true,
  Checks: true,
  Banking: true,
  Reporting: true,
  Manage: true,
};

function useCollapsedGroups() {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      const stored = localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY);
      return stored ? (JSON.parse(stored) as Record<string, boolean>) : { ...DEFAULT_COLLAPSED_GROUPS };
    } catch {
      return { ...DEFAULT_COLLAPSED_GROUPS };
    }
  });

  const persist = (next: Record<string, boolean>) => {
    try {
      localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota / privacy-mode errors
    }
  };

  const toggle = (label: string) => {
    setCollapsed((prev) => {
      const next = { ...prev, [label]: !prev[label] };
      persist(next);
      return next;
    });
  };

  // Title click: fold every labeled group at once.
  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const group of navGroups) if (group.label) next[group.label] = true;
    persist(next);
    setCollapsed(next);
  };

  return { collapsed, toggle, collapseAll };
}

const DEFAULT_APP_NAME = 'Vibe MyBooks';

// `collapsed` renders the desktop icons-only rail: nav items show just
// their icon (label via title/aria-label), section headings and the
// composite widgets (company switcher, practice/firm groups, display
// controls) are hidden, and every nav item stays reachable because the
// rail ignores the per-group collapse state. The mobile drawer always
// receives collapsed={false} (see AppShell).
export function Sidebar({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const { restricted: simpleRestricted } = useSimpleMode();
  const logout = useLogout();
  const { data: meData } = useMe();
  const isSuperAdmin = meData?.user?.isSuperAdmin === true;
  const userRole = meData?.user?.role;
  const isAccountantRole = userRole === 'accountant' || userRole === 'bookkeeper';
  const { data: firmsData } = useFirms();
  // Practice staff (super admin, accountant/bookkeeper, or a firm
  // member) reach Rules via the Practice menu; non-staff owners get
  // the Banking → Rules entry instead. Mirrors the gate in
  // usePracticeVisibility / PracticeLayout / BankingRulesRoute.
  const isFirmMember = (firmsData?.firms ?? []).length > 0;
  const isStaff = isPracticeStaff(userRole as StaffRole, isSuperAdmin, isFirmMember);
  const { can } = usePermissions();
  const { data: featureFlags } = useFeatureFlags();
  // Delegated admin (Firm → Staff → Access rights): a firm member with an
  // admin capability sees the Admin section trimmed to the pages they may
  // use. Super admins see every entry.
  const { isDelegatedAdmin, hasAdminCap } = useFirmCapabilities();
  const { data: license } = useLicense();
  const visibleAdminItems = isSuperAdmin
    ? adminNavItems.filter((item) => item.to !== LICENSE_PATH || license?.asks)
    : adminNavItems.filter((item) => item.adminCapability !== undefined && hasAdminCap(item.adminCapability));
  const { collapsed: collapsedGroups, toggle: toggleGroup, collapseAll: collapseAllGroups } = useCollapsedGroups();
  // Branding may be missing during the initial /me fetch — fall back to
  // the default name so the header never flashes empty.
  const appName = meData?.branding?.appName || DEFAULT_APP_NAME;
  const isCustomAppName = meData?.branding?.isCustomName === true;

  const handleLogout = () => {
    // Back to the sign-in page this browser uses (the firm page after a firm sign-in).
    const page = signInRoute().slice(1);
    logout.mutate(undefined, {
      onSuccess: () => {
        window.location.href = `${import.meta.env.BASE_URL}${page}`;
      },
    });
  };

  return (
    <aside className="flex flex-col w-full h-full min-h-screen" style={{ backgroundColor: '#111827', color: '#D1D5DB' }}>
      {collapsed ? (
        // Rail header: first letter of the app name as a compact mark.
        <div className="py-5 text-center" style={{ borderBottom: '1px solid #374151' }} title={appName}>
          <h1 className="text-xl font-bold" style={{ color: '#FFFFFF' }}>{appName.charAt(0)}</h1>
        </div>
      ) : (
        <div className="px-6 py-5" style={{ borderBottom: '1px solid #374151' }}>
          {/* Clicking the title folds every menu group (main groups
              here; Admin / Practice / Trial Balance via the event). */}
          <button
            type="button"
            onClick={() => { collapseAllGroups(); dispatchSidebarCollapseAll(); }}
            title="Collapse all menu groups"
            aria-label="Collapse all menu groups"
            className="block w-full text-left cursor-pointer hover:opacity-80 transition-opacity"
          >
            <h1 className="text-xl font-bold" style={{ color: '#FFFFFF' }}>{appName}</h1>
          </button>
        </div>
      )}

      {!collapsed && <CompanySwitcher />}

      {!collapsed && isAccountantRole && (
        <div className="mx-3 mt-2 px-3 py-1.5 rounded-lg text-xs font-medium text-center"
          style={{ backgroundColor: '#312E81', color: '#C4B5FD' }}>
          {userRole === 'bookkeeper' ? 'Bookkeeper' : 'Accountant'} View
        </div>
      )}

      <nav className={clsx('flex-1 py-4 space-y-0.5 overflow-y-auto', collapsed ? 'px-2' : 'px-3')}>
        {(isSuperAdmin || isDelegatedAdmin) && (
          <AdminSection onNavigate={onNavigate} collapsed={collapsed} items={visibleAdminItems} />
        )}

        {navGroups.map((group, gi) => {
          // Simple Mode (D7): a restricted user doesn't see hidden screens,
          // and a group left with nothing (Sales, Payables, Payroll) goes too.
          const groupItems = simpleRestricted ? group.items.filter((item) => !isSimpleModeHiddenPath(item.to)) : group.items;
          if (groupItems.length === 0) return null;
          const isCollapsed = group.label ? collapsedGroups[group.label] === true : false;
          // Rail mode has no group headers, so honoring the per-group
          // collapse state would strand items with no way to reach
          // them — the rail always shows every (permitted) item.
          const expanded = collapsed || !isCollapsed;
          return (
            <div key={gi}>
              {group.label && !collapsed && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label!)}
                  aria-expanded={expanded}
                  className="flex items-center justify-between w-full px-3 pt-3 pb-1 text-xs font-semibold uppercase tracking-wider cursor-pointer hover:opacity-80 transition-opacity"
                  style={{ color: '#9CA3AF' }}
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={clsx('h-3.5 w-3.5 transition-transform duration-200', expanded && 'rotate-180')}
                  />
                </button>
              )}
              {/* Rail: thin divider stands in for the hidden heading. */}
              {group.label && collapsed && (
                <div className="my-2 mx-2" style={{ borderBottom: '1px solid #374151' }} />
              )}
              {expanded && (
                <>
                  {group.label === 'Transactions' && <NewTransactionButton collapsed={collapsed} />}
                  {groupItems
                    // requiresWrite items hide from readonly accounts —
                    // the StaffWriteRoute gate would redirect them away
                    // anyway, but seeing a link that won't work is worse
                    // UX than not seeing it at all.
                    .filter((item) => !(item.requiresWrite && userRole === 'readonly'))
                    // Hide any resource the user can't even view (a
                    // restricted bookkeeper). can() fails open when the
                    // permission map is absent, so nothing regresses.
                    .filter((item) => !item.resource || can(item.resource))
                    .filter((item) => !item.resource || !item.writeAction || can(item.resource, item.writeAction))
                    // nonStaffOnly items (Banking → Rules) hide from
                    // practice staff, who use the Practice menu instead.
                    .filter((item) => !item.nonStaffOnly || !isStaff)
                    // nonFirmOnly items (Banking → Uncategorized) hide from
                    // firm members + super admins, who use Practice instead.
                    .filter((item) => !item.nonFirmOnly || !(isFirmMember || isSuperAdmin))
                    // Flag-gated items render only once the flag is known ON.
                    .filter((item) => !item.flag || featureFlags?.flags[item.flag]?.enabled === true)
                    .map((item) => (
                      <SidebarLink
                        key={item.to}
                        item={item}
                        end={item.to === '/' || item.to === '/settings'}
                        onClick={onNavigate}
                        collapsed={collapsed}
                      />
                    ))}
                </>
              )}
              {/* Practice group sits between Reporting and Manage
                  per VIBE_MYBOOKS_PRACTICE_BUILD_PLAN sidebar spec.
                  It self-gates by role + user_type + flags, so this
                  unconditional render just positions it — nothing
                  is rendered for staff/readonly or client users.
                  Hidden on the collapsed rail (composite widget with
                  its own headings/toggles); expand the sidebar to
                  reach it. */}
              {group.label === 'Reporting' && !collapsed && <PracticeGroup onNavigate={onNavigate} />}
              {/* Trial Balance group (TB module) — same self-gating
                  pattern as Practice: flag + staff role, DOM-absent
                  otherwise. Sits between Practice and Firm. */}
              {group.label === 'Reporting' && !collapsed && <TrialBalanceGroup onNavigate={onNavigate} />}
              {/* Tax Estimator group — flag + firm staff + tax_estimator read;
                  DOM-absent otherwise. */}
              {group.label === 'Reporting' && !collapsed && <TaxEstimatorGroup onNavigate={onNavigate} />}
              {/* 3-tier rules plan, Phase 1 — Firm sidebar entry.
                  Self-gates on `useFirms()` returning a non-empty
                  list, so non-firm users never see the link. Sits
                  below Practice on the same hierarchy level. */}
              {group.label === 'Reporting' && !collapsed && <FirmGroup onNavigate={onNavigate} />}
            </div>
          );
        })}
      </nav>

      {!collapsed && <SidebarDisplayControls />}

      <div className={clsx('py-3', collapsed ? 'px-2' : 'px-3')} style={{ borderTop: '1px solid #374151' }}>
        <button
          onClick={handleLogout}
          title={collapsed ? 'Log out' : undefined}
          aria-label={collapsed ? 'Log out' : undefined}
          className={clsx(
            'flex items-center w-full rounded-lg text-sm font-medium transition-colors',
            collapsed ? 'justify-center px-2 py-2' : 'gap-3 px-3 py-2',
          )}
          style={{ color: '#D1D5DB' }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#1F2937'; e.currentTarget.style.color = '#FFFFFF'; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = ''; e.currentTarget.style.color = '#D1D5DB'; }}
        >
          <LogOut className="h-5 w-5 shrink-0" />
          {!collapsed && 'Log out'}
        </button>
        {!collapsed && license?.licensed_to && (
          <div className="mt-2 break-words px-3 text-center text-[11px]" style={{ color: '#9CA3AF' }}>
            Licensed to {license.licensed_to}
          </div>
        )}
        {!collapsed && isCustomAppName && (
          <div className="mt-2 px-3 text-center text-[11px]" style={{ color: '#6B7280' }}>
            powered by{' '}
            <a
              href="https://www.vibemyfirm.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
              style={{ color: '#9CA3AF' }}
            >
              VibeMyFirm
            </a>
          </div>
        )}
      </div>
    </aside>
  );
}
