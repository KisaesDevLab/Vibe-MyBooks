// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Two defaults on Practice > Client Portal:
//  - Add contact does not email an invitation unless the box is ticked.
//  - The practice-wide settings are owner-only on the server, so anyone else
//    sees them locked with the reason instead of switches that fail.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderRoute } from '../../../test-utils';

const createMutateAsync = vi.fn();
const updateMutate = vi.fn();
const saveContact = vi.fn();
const saveCompanies = vi.fn();
const saveTaxOptions = vi.fn();
const caps = { isOwner: true, isSuperAdmin: false };

vi.mock('../../../providers/CompanyProvider', () => ({
  useCompanyContext: () => ({
    activeCompanyId: 'co-1', activeCompanyName: 'Alder Co',
    companies: [{ id: 'co-1', businessName: 'Alder Co' }, { id: 'co-2', businessName: 'Birch Co' }],
  }),
}));
vi.mock('../../../api/hooks/useFirmCapabilities', () => ({
  useFirmCapabilities: () => caps,
}));
vi.mock('../../../api/hooks/useFirms', () => ({
  useFirms: () => ({ data: { firms: [] } }),
  useUpdateFirm: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('../../../api/hooks/useAccounts', () => ({
  useAccounts: () => ({ data: { data: [] } }),
}));
vi.mock('../../../api/hooks/usePortalContacts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/hooks/usePortalContacts')>();
  return {
    ...actual,
    useCreatePortalContact: () => ({ mutateAsync: createMutateAsync, isPending: false }),
    usePortalContact: () => ({
      isLoading: false,
      data: {
        contact: {
          id: 'c1', email: 'dana@example.com', phone: null, firstName: 'Dana', lastName: null, status: 'active',
          companies: ['co-1', 'co-2'].map((companyId) => ({
            companyId, companyName: companyId, role: 'owner', assignable: true, financialsAccess: true, filesAccess: true, questionsForUsAccess: true,
            bankingAccess: false, billPayAccess: false, categorizeAccess: false, taxEstimatesAccess: true,
          })),
        },
      },
    }),
    useUpdatePortalContact: () => ({ mutateAsync: saveContact, isPending: false }),
    useSetPortalContactCompanies: () => ({ mutateAsync: saveCompanies, isPending: false }),
    usePortalContactTaxOptions: () => ({
      data: { canGrant: true, options: { calculationSummary: true, quarterlyEstimates: true, paymentsOnRecord: true, pdfDownload: true } },
    }),
    useSetPortalContactTaxOptions: () => ({ mutateAsync: saveTaxOptions, isPending: false }),
    usePortalPracticeSettings: () => ({
      isLoading: false,
      data: {
        settings: {
          remindersEnabled: true, reminderCadenceDays: [3, 7, 14], openTrackingEnabled: true,
          assignableQuestionsEnabled: true, announcementText: null, announcementEnabled: false,
          previewEnabled: true, previewAllowedRoles: ['owner'], smsOutboundEnabled: false,
          smsAllowMultiSegment: false, customDomain: null, brandingLogoUrl: null, brandingPrimaryColor: null,
        },
      },
    }),
    useUpdatePortalPracticeSettings: () => ({ mutate: updateMutate, isPending: false }),
    usePortalCompanySettings: () => ({ data: undefined, isLoading: true }),
    useUpdatePortalCompanySettings: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  };
});

const apiClientMock = vi.fn();
vi.mock('../../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/client')>();
  return { ...actual, apiClient: (...args: unknown[]) => apiClientMock(...args) };
});

import { AddContactModal, EditContactModal, ResendInviteButton, SettingsTab } from './ClientPortalAdminPage';

beforeEach(() => {
  createMutateAsync.mockReset();
  createMutateAsync.mockResolvedValue({ id: 'c1', outcome: 'created', invite: null });
  updateMutate.mockReset();
  for (const m of [saveContact, saveCompanies, saveTaxOptions]) { m.mockReset(); m.mockResolvedValue({ ok: true }); }
  apiClientMock.mockReset();
  apiClientMock.mockResolvedValue({});
  caps.isOwner = true;
  caps.isSuperAdmin = false;
});

const emailInput = () => document.querySelector('input[type="email"]') as HTMLInputElement;

describe('Add Portal Contact', () => {
  it('does not email an invitation unless the box is ticked', async () => {
    renderRoute(<AddContactModal onClose={() => {}} />);
    const invite = screen.getByRole('checkbox', { name: /Email them an invitation now/ });
    expect(invite).not.toBeChecked();

    fireEvent.change(emailInput(), { target: { value: 'dana@example.com' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Alder Co/ }));
    fireEvent.submit(emailInput().closest('form')!);
    await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(1));
    expect(createMutateAsync.mock.calls[0]![0]).toMatchObject({ email: 'dana@example.com', sendInvite: false });
    expect(await screen.findByText(/No invitation was emailed/)).toBeInTheDocument();
  });

  it('sends the invitation when the box is ticked', async () => {
    renderRoute(<AddContactModal onClose={() => {}} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /Email them an invitation now/ }));
    fireEvent.change(emailInput(), { target: { value: 'dana@example.com' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Alder Co/ }));
    fireEvent.submit(emailInput().closest('form')!);
    await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(1));
    expect(createMutateAsync.mock.calls[0]![0]).toMatchObject({ sendInvite: true });
  });
});

describe('Edit Portal Contact', () => {
  const onClose = vi.fn();
  beforeEach(() => { onClose.mockReset(); });
  const save = async () => {
    fireEvent.submit(emailInput().closest('form')!);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  };

  it('takes a company away without saving the contact again', async () => {
    renderRoute(<EditContactModal contactId="c1" onClose={onClose} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Birch Co' }));
    await save();
    expect(saveCompanies).toHaveBeenCalledTimes(1);
    expect(saveCompanies.mock.calls[0]![0]).toMatchObject({ id: 'c1', companies: [{ companyId: 'co-1', financialsAccess: true }] });
    expect(saveCompanies.mock.calls[0]![0].companies).toHaveLength(1);
    expect(saveContact).not.toHaveBeenCalled();
    expect(saveTaxOptions).not.toHaveBeenCalled();
  });

  it('saves only the details when only they changed', async () => {
    renderRoute(<EditContactModal contactId="c1" onClose={onClose} />);
    fireEvent.change(emailInput(), { target: { value: 'dana.r@example.com' } });
    await save();
    expect(saveContact).toHaveBeenCalledWith({ id: 'c1', input: { email: 'dana.r@example.com', phone: null, firstName: 'Dana', lastName: null } });
    expect(saveCompanies).not.toHaveBeenCalled();
  });

  it('saves nothing when nothing changed, a company switched off and on again included', async () => {
    renderRoute(<EditContactModal contactId="c1" onClose={onClose} />);
    const flag = screen.getAllByRole('checkbox', { name: 'Can view financials' })[0]!;
    fireEvent.click(flag);
    fireEvent.click(flag);
    await save();
    for (const m of [saveContact, saveCompanies, saveTaxOptions]) expect(m).not.toHaveBeenCalled();
  });
});

describe('Client Portal settings', () => {
  it('the owner can change the switches', () => {
    renderRoute(<SettingsTab />);
    const reminders = screen.getByRole('checkbox', { name: 'Enable reminders' });
    expect(reminders).not.toBeDisabled();
    fireEvent.click(reminders);
    expect(updateMutate).toHaveBeenCalledWith({ remindersEnabled: false });
    expect(screen.queryByText(/Only the company owner can change these portal settings/)).toBeNull();
  });

  it('says what each reminder switch does', () => {
    renderRoute(<SettingsTab />);
    expect(screen.getByText(/Off stops everything the schedules under Practice > Reminders send on their own/)).toBeInTheDocument();
    expect(screen.getByText(/Off leaves the hidden tracking image out of portal emails/)).toBeInTheDocument();
  });

  it('someone who is not the owner sees them locked, with the reason', () => {
    caps.isOwner = false;
    renderRoute(<SettingsTab />);
    expect(screen.getByText(/Only the company owner can change these portal settings/)).toBeInTheDocument();
    for (const name of ['Enable reminders', 'Track when reminders are opened', 'Enable assignable questions', 'Show banner', 'Enable outbound SMS', 'Allow preview mode']) {
      expect(screen.getByRole('checkbox', { name })).toBeDisabled();
    }
    expect(screen.getByRole('textbox', { name: 'Announcement text' })).toBeDisabled();
  });

  it('a super admin can change them too', () => {
    caps.isOwner = false;
    caps.isSuperAdmin = true;
    renderRoute(<SettingsTab />);
    expect(screen.getByRole('checkbox', { name: 'Enable reminders' })).not.toBeDisabled();
  });
});

// Owner decision 2026-12-22 (fourth Q&A): with no mail server the invitation
// is still made and its link is shown once for staff to copy, as for the
// bank connection invite. It never says the invitation was emailed.
describe('Portal contact invitation with no mail server', () => {
  const LINK = 'https://books.example.com/portal/auth/verify?token=abc123';
  const notSent = { sent: false, viaStub: true, rateLimited: false, delivered: false, channels: [], notConfigured: ['email'], link: LINK };

  const addWithInvite = async (onClose: () => void) => {
    renderRoute(<AddContactModal onClose={onClose} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /Email them an invitation now/ }));
    fireEvent.change(emailInput(), { target: { value: 'dana@example.com' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Alder Co/ }));
    fireEvent.submit(emailInput().closest('form')!);
    await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(1));
  };

  it('Add contact: shows the link to copy, and closes only on Done', async () => {
    createMutateAsync.mockResolvedValue({ id: 'c1', outcome: 'created', invite: notSent });
    const onClose = vi.fn();
    await addWithInvite(onClose);
    expect(await screen.findByText('Invite created. It was not sent.')).toBeInTheDocument();
    expect(screen.getByText(/Email is not set up\. Copy this link and send it to dana@example\.com yourself\./)).toBeInTheDocument();
    expect(screen.getByLabelText('Link for the client')).toHaveValue(LINK);
    expect(screen.getByText(/It works for 7 days and can be used once\./)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Link for the client')).toBeNull();
  });

  it('Add contact: an invitation that was emailed shows no link box', async () => {
    createMutateAsync.mockResolvedValue({
      id: 'c1', outcome: 'created',
      invite: { sent: true, viaStub: false, rateLimited: false, delivered: true, channels: ['email'] },
    });
    const onClose = vi.fn();
    await addWithInvite(onClose);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Invite created. It was not sent.')).toBeNull();
  });

  const contact = {
    id: 'c9', email: 'kurt@example.com', phone: null, firstName: 'Kurt', lastName: 'Krueger',
    status: 'active' as const, lastSeenAt: null, createdAt: '2026-12-01T00:00:00.000Z', companyCount: 1,
  };

  it('Resend invite: asks first, then shows the new link once', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    apiClientMock.mockResolvedValue({ ok: true, ...notSent });
    renderRoute(<ResendInviteButton contact={contact} />);
    fireEvent.click(screen.getByRole('button', { name: 'Resend invite to kurt@example.com' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Invite created. It was not sent.')).toBeInTheDocument();
    expect(apiClientMock).toHaveBeenCalledWith('/practice/portal/contacts/c9/invite', { method: 'POST' });
    expect(screen.getByText(/send it to Kurt Krueger yourself/)).toBeInTheDocument();
    expect(screen.getByLabelText('Link for the client')).toHaveValue(LINK);
    expect(screen.getByText(/The link made before no longer works\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByLabelText('Link for the client')).toBeNull();
    confirm.mockRestore();
  });

  it('Resend invite: nothing is sent when the question is cancelled', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderRoute(<ResendInviteButton contact={contact} />);
    fireEvent.click(screen.getByRole('button', { name: 'Resend invite to kurt@example.com' }));
    expect(apiClientMock).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('Resend invite: an emailed invitation shows no link box', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    apiClientMock.mockResolvedValue({ ok: true, sent: true, viaStub: false, delivered: true, channels: ['email'] });
    renderRoute(<ResendInviteButton contact={contact} />);
    fireEvent.click(screen.getByRole('button', { name: 'Resend invite to kurt@example.com' }));
    expect(await screen.findByTitle('Invitation sent')).toBeInTheDocument();
    expect(screen.queryByText('Invite created. It was not sent.')).toBeNull();
    confirm.mockRestore();
  });
});
