// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { can as sharedCan, type PracticeFeatureFlagKey, type ResourceKey } from '@kis-books/shared';
import { useMe } from '../api/hooks/useAuth';
import { useFeatureFlags } from '../api/hooks/useFeatureFlag';
import { useFirms } from '../api/hooks/useFirms';

// Single source of truth for which Practice sidebar children are
// visible to the current user. Keeps the role/flag matrix in one
// place so the Sidebar component, the PracticeLayout redirect
// guard, and the Phase-1 unit tests can all consume the same
// derivation.
//
// Section grouping matches VIBE_MYBOOKS_PRACTICE_BUILD_PLAN
// Sidebar Integration Design (lines 43–69 of the plan).

export type PracticeNavKey =
  | 'close-review'
  | 'uncategorized'
  | 'rules'
  | 'client-rules'
  | 'receipts-inbox'
  | '1099'
  | 'client-portal'
  | 'reminders'
  | 'report-builder';

export type PracticeSection = 'close-cycle' | 'client-communication';

export interface PracticeNavItem {
  key: PracticeNavKey;
  label: string;
  path: string;
  section: PracticeSection;
  flag: PracticeFeatureFlagKey;
  minRole: 'owner' | 'bookkeeper';
  /** The permission-matrix resource the screen follows (view opens it).
   *  Same mapping as the server guard on the screen's Practice router. */
  resource: ResourceKey;
  /** Firm members + super admins only. Non-firm staff reach the same
   *  feature elsewhere (Uncategorized → Banking → Uncategorized). */
  firmOnly?: boolean;
}

// Static catalog — the order here is the order rendered in the
// sidebar within each section.
export const PRACTICE_NAV_CATALOG: readonly PracticeNavItem[] = [
  { key: 'close-review',    label: 'Close Review',    path: '/practice/close-review',    section: 'close-cycle',          flag: 'CLOSE_REVIEW_V1',      minRole: 'bookkeeper', resource: 'banking' },
  { key: 'uncategorized',   label: 'Uncategorized',   path: '/practice/uncategorized',   section: 'close-cycle',          flag: 'UNCATEGORIZED_REVIEW_V1', minRole: 'bookkeeper', resource: 'banking', firmOnly: true },
  { key: 'rules',           label: 'Rules',           path: '/practice/rules',           section: 'close-cycle',          flag: 'CONDITIONAL_RULES_V1', minRole: 'bookkeeper', resource: 'banking' },
  { key: 'client-rules',    label: 'Client Rules Overview', path: '/practice/client-rules', section: 'close-cycle', flag: 'CONDITIONAL_RULES_V1', minRole: 'bookkeeper', resource: 'banking' },
  { key: 'receipts-inbox', label: 'Receipts Inbox',  path: '/practice/receipts-inbox',  section: 'close-cycle',          flag: 'RECEIPT_PWA_V1',       minRole: 'bookkeeper', resource: 'attachments' },
  { key: '1099',            label: '1099 Center',     path: '/practice/1099',            section: 'close-cycle',          flag: 'TAX_1099_V1',          minRole: 'bookkeeper', resource: 'contacts' },
  { key: 'client-portal',   label: 'Client Portal',   path: '/practice/client-portal',   section: 'client-communication', flag: 'CLIENT_PORTAL_V1',     minRole: 'bookkeeper', resource: 'contacts' },
  { key: 'reminders',       label: 'Reminders',       path: '/practice/reminders',       section: 'client-communication', flag: 'REMINDERS_V1',         minRole: 'bookkeeper', resource: 'contacts' },
  { key: 'report-builder',  label: 'Report Builder',  path: '/practice/report-builder',  section: 'client-communication', flag: 'REPORT_BUILDER_V1',    minRole: 'bookkeeper', resource: 'reports' },
];

// The matrix resource for a /practice/* path, for the PracticeLayout guard.
// /practice/settings (classification thresholds) has no menu entry; its
// router follows 'banking'.
export function practiceResourceForPath(pathname: string): ResourceKey | undefined {
  if (pathname === '/practice/settings') return 'banking';
  return PRACTICE_NAV_CATALOG.find((i) => i.path === pathname)?.resource;
}

export type StaffRole = 'owner' | 'accountant' | 'bookkeeper' | 'readonly' | string | undefined;

// "Practice staff" = someone who works the books for clients: super
// admin, an accountant/bookkeeper role, or a member of an actual firm.
// A bare tenant owner with no firm membership is a client of the
// practice, not staff — self-signups land here since register() stopped
// auto-joining them to the appliance firm.
export function isPracticeStaff(role: StaffRole, isSuperAdmin: boolean, isFirmMember: boolean): boolean {
  return isSuperAdmin || role === 'accountant' || role === 'bookkeeper' || isFirmMember;
}

// The stricter line for `firmOnly` items: actual firm membership (any firm)
// or super admin. A non-firm accountant/bookkeeper is practice staff but
// NOT firm-only eligible. Super admins qualify even on a box with no firms.
export function isFirmOnlyEligible(isSuperAdmin: boolean, isFirmMember: boolean): boolean {
  return isSuperAdmin || isFirmMember;
}

// Pure helper — exported so the unit test can drive the matrix
// without a React render. Mirrors the role-vocabulary decision in
// phase-1-plan.md: readonly sees no Practice children; bookkeeper
// and accountant are both bookkeeper-tier; owner is admin-tier.
export function filterPracticeNav(
  items: readonly PracticeNavItem[],
  role: StaffRole,
  userType: 'staff' | 'client' | undefined,
  flags: Partial<Record<PracticeFeatureFlagKey, { enabled: boolean }>>,
  isPracticeStaff: boolean = true,
  canSeeFirmOnly: boolean = true,
  // Permission matrix: may the user at least view this resource? Defaults
  // to yes (no map yet, or a server without one), like usePermissions.
  canView: (resource: ResourceKey) => boolean = () => true,
): PracticeNavItem[] {
  if (userType === 'client') return [];
  if (role === 'readonly' || !role) return [];
  // Practice is a staff surface. A bare tenant owner (e.g. a client
  // who self-signed up) is NOT practice staff — staff means super
  // admin, an accountant/bookkeeper role, or actual firm membership.
  if (!isPracticeStaff) return [];
  return items.filter((item) => {
    if (item.firmOnly && !canSeeFirmOnly) return false;
    if (!canView(item.resource)) return false;
    if (item.minRole === 'owner' && role !== 'owner') return false;
    // bookkeeper-tier: owner, accountant, bookkeeper are all allowed
    if (item.minRole === 'bookkeeper' && !['owner', 'accountant', 'bookkeeper'].includes(role)) return false;
    return flags[item.flag]?.enabled === true;
  });
}

export interface PracticeVisibility {
  ready: boolean;
  showGroup: boolean;
  items: PracticeNavItem[];
  sections: Record<PracticeSection, PracticeNavItem[]>;
}

export function usePracticeVisibility(): PracticeVisibility {
  const { data: meData } = useMe();
  const { data: flagsData } = useFeatureFlags();
  const { data: firmsData } = useFirms();

  const ready = !!meData && !!flagsData && !!firmsData;
  if (!ready) {
    return {
      ready: false,
      showGroup: false,
      items: [],
      sections: { 'close-cycle': [], 'client-communication': [] },
    };
  }

  const role = meData!.user?.role as StaffRole;
  // Treat missing userType as 'staff' for backwards-compatibility
  // with pre-Phase-1 servers.
  const userType = (meData!.user as { userType?: 'staff' | 'client' }).userType ?? 'staff';

  const user = meData!.user as { isSuperAdmin?: boolean } | undefined;
  const items = filterPracticeNav(
    PRACTICE_NAV_CATALOG,
    role,
    userType,
    flagsData!.flags ?? {},
    isPracticeStaff(role, !!user?.isSuperAdmin, (firmsData!.firms ?? []).length > 0),
    isFirmOnlyEligible(!!user?.isSuperAdmin, (firmsData!.firms ?? []).length > 0),
    // Fails open while the map is absent; the server guard is the real gate.
    (resource) => !meData!.permissions || sharedCan(meData!.permissions, resource, 'read'),
  );

  return {
    ready: true,
    showGroup: items.length > 0,
    items,
    sections: {
      'close-cycle': items.filter((i) => i.section === 'close-cycle'),
      'client-communication': items.filter((i) => i.section === 'client-communication'),
    },
  };
}
