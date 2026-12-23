// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PortalContactTaxOptionsDTO, PortalContactTaxOptionsResponseDTO } from '@kis-books/shared';
import { apiClient } from '../client';

// VIBE_MYBOOKS_PRACTICE_BUILD_PLAN Phase 8 — bookkeeper-side
// portal-contact admin hooks. Backed by /api/v1/practice/portal/...

export interface PortalContactSummary {
  id: string;
  email: string;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  status: 'active' | 'paused' | 'deleted';
  lastSeenAt: string | null;
  createdAt: string;
  companyCount: number;
}

export interface PortalContactCompanyLink {
  companyId: string;
  companyName: string;
  role: string;
  assignable: boolean;
  financialsAccess: boolean;
  filesAccess: boolean;
  questionsForUsAccess: boolean;
  bankingAccess: boolean;
  billPayAccess: boolean;
  categorizeAccess: boolean;
  bankRepairAccess?: boolean;
  billUploadAccess?: boolean;
  /** TAX_ESTIMATOR_V1 — sees the estimate / vouchers of taxpayers linked to this company. */
  taxEstimatesAccess?: boolean;
  /** Live Profit & Loss with drill-down and ask-a-question. */
  profitLossAccess?: boolean;
}

export interface PortalContactDetail {
  id: string;
  email: string;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  status: 'active' | 'paused' | 'deleted';
  lastSeenAt: string | null;
  createdAt: string;
  companies: PortalContactCompanyLink[];
}

export interface PortalInviteResult {
  sent: boolean;
  viaStub: boolean;
  rateLimited: boolean;
  /** A real email went out (absent on an older server). */
  delivered?: boolean;
  channels?: string[];
  notConfigured?: Array<'email' | 'sms'>;
  /**
   * Only when no mail server is set up: the invitation link, answered once
   * for staff to pass on by hand. Keep it in screen state only.
   */
  link?: string;
}

/** The link an invitation answer carries when nothing could be emailed, or null. */
export function portalInviteLink(res: { link?: string; delivered?: boolean } | null | undefined): string | null {
  return res && res.delivered !== true && typeof res.link === 'string' && res.link.length > 0 ? res.link : null;
}

export interface CreatePortalContactInput {
  email: string;
  /** Default true — email the person their invitation as soon as they exist. */
  sendInvite?: boolean;
  /** The email is already a live contact: add these companies to it. */
  mergeIntoExisting?: boolean;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  companies: Array<{
    companyId: string;
    role?: string;
    assignable?: boolean;
    financialsAccess?: boolean;
    filesAccess?: boolean;
    questionsForUsAccess?: boolean;
    bankingAccess?: boolean;
    billPayAccess?: boolean;
    taxEstimatesAccess?: boolean;
    profitLossAccess?: boolean;
  }>;
}

export interface UpdatePortalContactInput {
  email?: string;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  status?: 'active' | 'paused';
}

export interface PracticePortalSettings {
  remindersEnabled: boolean;
  reminderCadenceDays: number[];
  openTrackingEnabled: boolean;
  assignableQuestionsEnabled: boolean;
  customDomain: string | null;
  brandingLogoUrl: string | null;
  brandingPrimaryColor: string | null;
  announcementText: string | null;
  announcementEnabled: boolean;
  previewEnabled: boolean;
  previewAllowedRoles: string[];
  smsOutboundEnabled: boolean;
  smsAllowMultiSegment: boolean;
}

export function usePortalContacts(opts?: { status?: string; companyId?: string }) {
  const params = new URLSearchParams();
  if (opts?.status) params.set('status', opts.status);
  if (opts?.companyId) params.set('companyId', opts.companyId);
  const qs = params.toString();
  return useQuery({
    queryKey: ['practice', 'portal', 'contacts', opts ?? {}],
    queryFn: () =>
      apiClient<{ contacts: PortalContactSummary[] }>(
        `/practice/portal/contacts${qs ? `?${qs}` : ''}`,
      ),
  });
}

export function usePortalContact(id: string | undefined) {
  return useQuery({
    queryKey: ['practice', 'portal', 'contacts', id],
    queryFn: () =>
      apiClient<{ contact: PortalContactDetail }>(`/practice/portal/contacts/${id}`),
    enabled: !!id,
  });
}

export function useCreatePortalContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePortalContactInput) =>
      apiClient<{ id: string; outcome?: 'created' | 'restored' | 'merged'; invite: PortalInviteResult | null }>('/practice/portal/contacts', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['practice', 'portal', 'contacts'] }),
  });
}

export function useUpdatePortalContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdatePortalContactInput }) =>
      apiClient<{ ok: boolean }>(`/practice/portal/contacts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['practice', 'portal', 'contacts'] }),
  });
}

export function useDeletePortalContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient<{ ok: boolean }>(`/practice/portal/contacts/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['practice', 'portal', 'contacts'] }),
  });
}

export function useSetPortalContactCompanies() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      companies,
    }: {
      id: string;
      companies: CreatePortalContactInput['companies'];
    }) =>
      apiClient<{ ok: boolean }>(`/practice/portal/contacts/${id}/companies`, {
        method: 'PUT',
        body: JSON.stringify({ companies }),
      }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['practice', 'portal', 'contacts'] });
      qc.invalidateQueries({ queryKey: ['practice', 'portal', 'contacts', vars.id] });
    },
  });
}

// Tax Estimator Q51 — what this contact sees of the tax estimates shared with them.
export function usePortalContactTaxOptions(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['portal-contacts', 'tax-estimate-options', id],
    queryFn: () => apiClient<PortalContactTaxOptionsResponseDTO>(`/practice/portal/contacts/${id}/tax-estimate-options`),
    enabled: !!id && enabled,
  });
}

export function useSetPortalContactTaxOptions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, options }: { id: string; options: Partial<PortalContactTaxOptionsDTO> }) =>
      apiClient<PortalContactTaxOptionsResponseDTO>(`/practice/portal/contacts/${id}/tax-estimate-options`, {
        method: 'PUT',
        body: JSON.stringify(options),
      }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['portal-contacts', 'tax-estimate-options', vars.id] });
    },
  });
}

export function usePortalPracticeSettings() {
  return useQuery({
    queryKey: ['practice', 'portal', 'settings', 'practice'],
    queryFn: () =>
      apiClient<{ settings: PracticePortalSettings }>('/practice/portal/settings/practice'),
  });
}

export function useUpdatePortalPracticeSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<PracticePortalSettings>) =>
      apiClient<{ settings: PracticePortalSettings }>('/practice/portal/settings/practice', {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['practice', 'portal', 'settings', 'practice'] }),
  });
}

// Per-company portal settings (PORTAL_BILL_PAY_V1 bank account + notify
// staff live here alongside the older per-company overrides).
export interface CompanyPortalSettings {
  remindersEnabled: boolean | null;
  reminderCadenceDays: number[] | null;
  assignableQuestionsEnabled: boolean | null;
  financialsAccessDefault: boolean | null;
  filesAccessDefault: boolean | null;
  previewRequireReauth: boolean;
  paused: boolean;
  billPayBankAccountId: string | null;
  billPayNotifyUserId: string | null;
}

export function usePortalCompanySettings(companyId: string | null) {
  return useQuery({
    queryKey: ['practice', 'portal', 'settings', 'company', companyId],
    queryFn: () =>
      apiClient<{ settings: CompanyPortalSettings }>(`/practice/portal/settings/company/${companyId}`),
    enabled: !!companyId,
  });
}

export function useUpdatePortalCompanySettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ companyId, input }: { companyId: string; input: Partial<CompanyPortalSettings> }) =>
      apiClient<{ settings: CompanyPortalSettings }>(`/practice/portal/settings/company/${companyId}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: (_d, vars) =>
      qc.invalidateQueries({ queryKey: ['practice', 'portal', 'settings', 'company', vars.companyId] }),
  });
}
