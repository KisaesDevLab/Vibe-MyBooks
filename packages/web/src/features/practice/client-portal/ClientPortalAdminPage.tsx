// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Paperclip,
  Plus,
  Trash2,
  Pause,
  Play,
  Search,
  Users,
  Settings as SettingsIcon,
  MessageSquare,
  CheckCircle2,
  Send,
  Eye,
  Upload,
  KeyRound,
  Mail,
} from 'lucide-react';
import { useCompanyContext } from '../../../providers/CompanyProvider';
import { useToast } from '../../../components/ui/Toaster';
import { InviteLinkBox, type UndeliveredInvite } from '../../banking/InviteLinkBox';
import { SortableTh } from '../../../components/ui/SortableTh';
import { useColumnView } from '../../../hooks/useColumnView';
import { selectRows } from '../../../utils/columnView';
import {
  usePortalContacts,
  useCreatePortalContact,
  useUpdatePortalContact,
  useDeletePortalContact,
  useSetPortalContactCompanies,
  usePortalContact,
  usePortalContactTaxOptions,
  useSetPortalContactTaxOptions,
  usePortalPracticeSettings,
  useUpdatePortalPracticeSettings,
  usePortalCompanySettings,
  useUpdatePortalCompanySettings,
  portalInviteLink,
  type PortalContactSummary,
  type CreatePortalContactInput,
  type PortalInviteResult,
} from '../../../api/hooks/usePortalContacts';
import { useAccounts } from '../../../api/hooks/useAccounts';
import { useFirms, useUpdateFirm } from '../../../api/hooks/useFirms';
import { useQuery } from '@tanstack/react-query';
import {
  useQuestionsList,
  useQuestionDetail,
  useCreateQuestion,
  useBookkeeperReply,
  useResolveQuestion,
  usePendingBatches,
  useMarkBatchNotified,
  type QuestionSortKey,
} from '../../../api/hooks/usePortalQuestions';
import { useFirmCapabilities } from '../../../api/hooks/useFirmCapabilities';
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner';
import { Pagination } from '../../../components/ui/Pagination';
import { apiClient, isApiError } from '../../../api/client';
import { PortalContactDocumentsPanel } from '../reminders/PortalContactDocumentsPanel';
import { PortalOptionsFields } from '../../tax-estimator/portal/PortalOptionsFields';
import { PORTAL_CONTACT_TAX_OPTION_KEYS, type PortalContactTaxOptionsDTO } from '@kis-books/shared';
import { CommitInput } from '../../../components/forms/CommitInput';

// VIBE_MYBOOKS_PRACTICE_BUILD_PLAN Phase 8 — bookkeeper-side
// portal contact admin page. Replaces the prior placeholder.

type Tab = 'contacts' | 'questions' | 'settings';

export function ClientPortalAdminPage() {
  // Deep link: the Client Rules Overview's "Open questions" count lands on
  // ?tab=questions.
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const [tab, setTab] = useState<Tab>(
    requestedTab === 'questions' || requestedTab === 'settings' ? requestedTab : 'contacts',
  );

  return (
    <div className="px-6 py-6 max-w-6xl mx-auto">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Client Portal</h1>
          <p className="text-sm text-gray-600 mt-1">
            Manage portal contacts and questions. Contacts can answer questions, upload files, and view reports
            you publish — they don't count against any user license.
          </p>
        </div>
      </header>

      <nav className="border-b border-gray-200 mb-6">
        <div className="flex gap-6">
          <TabButton active={tab === 'contacts'} onClick={() => setTab('contacts')}>
            <Users className="h-4 w-4" /> Contacts
          </TabButton>
          <TabButton active={tab === 'questions'} onClick={() => setTab('questions')}>
            <MessageSquare className="h-4 w-4" /> Questions
          </TabButton>
          <TabButton active={tab === 'settings'} onClick={() => setTab('settings')}>
            <SettingsIcon className="h-4 w-4" /> Settings
          </TabButton>
        </div>
      </nav>

      {tab === 'contacts' ? <ContactsTab /> : tab === 'questions' ? <QuestionsTab /> : <SettingsTab />}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 pb-3 -mb-px text-sm font-medium border-b-2 transition-colors ${
        active
          ? 'border-indigo-600 text-indigo-700'
          : 'border-transparent text-gray-600 hover:text-gray-900'
      }`}
    >
      {children}
    </button>
  );
}

// ── Contacts tab ─────────────────────────────────────────────────

function ContactsTab() {
  const [statusFilter, setStatusFilter] = useState<'active' | 'paused' | 'all'>('active');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const { data, isLoading, isError } = usePortalContacts({ status: statusFilter });
  const contacts = useMemo(() => data?.contacts ?? [], [data]);

  const filtered = useMemo(() => {
    if (!search.trim()) return contacts;
    const q = search.trim().toLowerCase();
    return contacts.filter(
      (c) =>
        c.email.toLowerCase().includes(q) ||
        (c.firstName ?? '').toLowerCase().includes(q) ||
        (c.lastName ?? '').toLowerCase().includes(q),
    );
  }, [contacts, search]);

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <CommitInput
            value={search}
            onCommit={setSearch}
            placeholder="Search by name or email"
            className="w-full pl-10 pr-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'active' | 'paused' | 'all')}
          className="text-sm border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="all">All</option>
        </select>
        <ImportCsvButton />
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-md"
        >
          <Plus className="h-4 w-4" /> Add Contact
        </button>
      </div>

      {isLoading ? (
        <div className="py-12 flex items-center justify-center">
          <LoadingSpinner />
        </div>
      ) : isError ? (
        <ErrorBox message="Failed to load contacts." />
      ) : filtered.length === 0 ? (
        <EmptyState onAdd={() => setShowAdd(true)} hasSearch={!!search.trim()} />
      ) : (
        <ContactsTable
          contacts={filtered}
          onEdit={setEditId}
        />
      )}

      {showAdd && <AddContactModal onClose={() => setShowAdd(false)} />}
      {editId && <EditContactModal contactId={editId} onClose={() => setEditId(null)} />}
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="p-4 border border-red-200 bg-red-50 rounded-md text-sm text-red-700">
      {message} <button className="underline" onClick={() => window.location.reload()}>Retry</button>
    </div>
  );
}

function EmptyState({ onAdd, hasSearch }: { onAdd: () => void; hasSearch: boolean }) {
  if (hasSearch) {
    return (
      <div className="text-center py-16 text-gray-500 text-sm">No contacts match your search.</div>
    );
  }
  return (
    <div className="text-center py-16 border border-dashed border-gray-300 rounded-lg">
      <Users className="mx-auto h-10 w-10 text-gray-400 mb-3" />
      <h3 className="text-base font-medium text-gray-900 mb-1">No portal contacts yet</h3>
      <p className="text-sm text-gray-500 mb-4">
        Add a contact and link them to one or more companies to give them portal access.
      </p>
      <button
        onClick={onAdd}
        className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-md"
      >
        <Plus className="h-4 w-4" /> Add Contact
      </button>
    </div>
  );
}

function FlagToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="inline-flex items-center gap-1.5 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5"
      />
      <span>{label}</span>
    </label>
  );
}

function ImportCsvButton() {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const onFile = async (file: File) => {
    setBusy(true);
    setResult(null);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      // Skip header if first row's first column is "email" (case-insensitive).
      const startIdx = lines[0]?.split(',')[0]?.trim().toLowerCase() === 'email' ? 1 : 0;
      const rows = lines.slice(startIdx).map((line) => {
        const cells = line.split(',').map((c) => c.trim());
        const [email, phone, firstName, lastName, companyIdsRaw, role] = cells;
        const companyIds = (companyIdsRaw ?? '')
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          email: email ?? '',
          phone: phone || undefined,
          firstName: firstName || undefined,
          lastName: lastName || undefined,
          companyIds,
          role: role || undefined,
        };
      });

      const token = localStorage.getItem('accessToken');
      const res = await fetch(`${import.meta.env.BASE_URL}api/v1/practice/portal/contacts/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token ?? ''}`,
        },
        body: JSON.stringify({ rows }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { inserted: number; linked: number; skipped: { email: string; reason: string }[] };
      setResult(
        `Imported ${data.inserted} new, linked ${data.linked} existing. ${data.skipped.length} skipped.`,
      );
    } catch (e) {
      setResult(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };

  return (
    <>
      <button
        onClick={() => ref.current?.click()}
        disabled={busy}
        className="inline-flex items-center gap-2 text-sm font-medium text-gray-700 hover:bg-gray-100 px-3 py-2 rounded-md disabled:opacity-50"
        title="Import contacts from CSV (columns: email,phone,first,last,company_ids;-delimited,role)"
      >
        <Upload className="h-4 w-4" /> {busy ? 'Importing…' : 'Import CSV'}
      </button>
      <input
        ref={ref}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
        }}
      />
      {result && (
        <span className="text-xs text-gray-600 ml-2">{result}</span>
      )}
    </>
  );
}

export function ResendInviteButton({ contact }: { contact: PortalContactSummary }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  // With no mail server the server answers the new link once; it lives only
  // here and is gone when the box is closed.
  const [undelivered, setUndelivered] = useState<UndeliveredInvite | null>(null);
  if (contact.status !== 'active') return null;

  const send = async () => {
    if (!confirm(`Email the portal invitation to ${contact.email}? The link sent before stops working.`)) return;
    setState('sending');
    try {
      const data = await apiClient<PortalInviteResult>(
        `/practice/portal/contacts/${contact.id}/invite`,
        { method: 'POST' },
      );
      const link = portalInviteLink(data);
      if (link) {
        setState('idle');
        setUndelivered({
          link, recipientName: contactLabel(contact), notConfigured: data.notConfigured, replaced: true, kind: 'portal',
        });
        return;
      }
      if (data.viaStub) {
        throw new Error('SMTP is not configured — the invitation was logged on the server but no email was delivered. Set up SMTP under System Settings first.');
      }
      if (!data.sent) throw new Error('The email could not be delivered — check the SMTP settings.');
      setState('sent');
      setTimeout(() => setState('idle'), 4000);
    } catch (e) {
      setState('idle');
      alert(e instanceof Error ? e.message : 'Send failed.');
    }
  };

  if (state === 'sent') {
    return (
      <span title="Invitation sent" className="p-1.5 inline-flex text-emerald-600">
        <CheckCircle2 className="h-4 w-4" />
      </span>
    );
  }
  return (
    <>
      <button
        title={`Resend the portal invitation to ${contact.email} (7-day link)`}
        aria-label={`Resend invite to ${contact.email}`}
        onClick={() => void send()}
        disabled={state === 'sending'}
        className="p-1.5 rounded hover:bg-indigo-50 text-indigo-600 disabled:opacity-50"
      >
        <Mail className="h-4 w-4" />
      </button>
      {undelivered && <InviteLinkBox invite={undelivered} onClose={() => setUndelivered(null)} />}
    </>
  );
}

/** The name the link box tells staff to send the link to. */
function contactLabel(c: { firstName?: string | null; lastName?: string | null; email: string }): string {
  return [c.firstName, c.lastName].filter(Boolean).join(' ') || c.email;
}

function SendLoginLinkButton({ contact }: { contact: PortalContactSummary }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  if (contact.status !== 'active') return null;

  const send = async () => {
    if (!confirm(`Email a portal sign-in link to ${contact.email}?`)) return;
    setState('sending');
    try {
      // apiClient (not raw fetch) so an expired access token refreshes
      // transparently like every other control on this page.
      const data = await apiClient<{ sent: boolean; viaStub: boolean }>(
        `/practice/portal/contacts/${contact.id}/send-login-link`,
        { method: 'POST' },
      );
      if (data.viaStub) {
        throw new Error('SMTP is not configured — the link was logged on the server but no email was delivered. Set up SMTP under System Settings first.');
      }
      if (!data.sent) throw new Error('The email could not be delivered — check the SMTP settings.');
      setState('sent');
      setTimeout(() => setState('idle'), 4000);
    } catch (e) {
      setState('idle');
      alert(e instanceof Error ? e.message : 'Send failed.');
    }
  };

  if (state === 'sent') {
    return (
      <span title="Sign-in link sent" className="p-1.5 inline-flex text-emerald-600">
        <CheckCircle2 className="h-4 w-4" />
      </span>
    );
  }
  return (
    <button
      title={`Email a portal sign-in link to ${contact.email}`}
      onClick={() => void send()}
      disabled={state === 'sending'}
      className="p-1.5 rounded hover:bg-indigo-50 text-indigo-600 disabled:opacity-50"
    >
      <KeyRound className="h-4 w-4" />
    </button>
  );
}

function PreviewButton({ contactId }: { contactId: string }) {
  const { data } = usePortalContact(contactId);
  const companies = data?.contact.companies ?? [];
  if (companies.length === 0) return null;
  const first = companies[0]!;
  return (
    <button
      title={`Preview as this contact at ${first.companyName}`}
      onClick={() => startPreview(contactId, first.companyId)}
      className="p-1.5 rounded hover:bg-indigo-50 text-indigo-600"
    >
      <Eye className="h-4 w-4" />
    </button>
  );
}

async function startPreview(contactId: string, companyId: string): Promise<void> {
  const token = localStorage.getItem('accessToken');
  const res = await fetch(`${import.meta.env.BASE_URL}api/v1/practice/portal/preview/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token ?? ''}`,
    },
    credentials: 'include',
    body: JSON.stringify({ contactId, companyId, origin: 'contact_list' }),
  });
  if (!res.ok) {
    alert('Could not start preview — your role may not be allowed.');
    return;
  }
  const data = await res.json();
  // Open the portal in a new tab — the preview cookie is set on this
  // origin and will accompany the new request.
  window.open(data.redirectUrl, '_blank', 'noopener');
}

function ContactsTable({
  contacts,
  onEdit,
}: {
  contacts: PortalContactSummary[];
  onEdit: (id: string) => void;
}) {
  const update = useUpdatePortalContact();
  const remove = useDeletePortalContact();
  // Loaded whole, sorted client-side.
  const view = useColumnView<'name' | 'phone' | 'companies' | 'status' | 'lastSeen'>('vibe:portal-contacts:view', {
    sortKeys: ['name', 'phone', 'companies', 'status', 'lastSeen'],
    defaultDir: (k) => (k === 'lastSeen' ? 'desc' : 'asc'),
  });
  const sortedContacts = selectRows(contacts, view, {
    sortValue: {
      name: (c) => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.email,
      phone: (c) => c.phone ?? null,
      companies: (c) => c.companyCount,
      status: (c) => c.status,
      lastSeen: (c) => c.lastSeenAt ?? null,
    },
  });

  return (
    <div className="border border-gray-200 rounded-lg overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b border-gray-200 font-medium text-gray-700">
          <tr>
            <SortableTh padding="px-4 py-2" label="Name / Email" {...view.thProps('name')} />
            <SortableTh padding="px-4 py-2" label="Phone" {...view.thProps('phone')} />
            <SortableTh padding="px-4 py-2" label="Companies" {...view.thProps('companies')} />
            <SortableTh padding="px-4 py-2" label="Status" {...view.thProps('status')} />
            <SortableTh padding="px-4 py-2" label="Last Seen" {...view.thProps('lastSeen')} />
            <th className="text-right px-4 py-2 font-medium text-gray-700">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {sortedContacts.map((c) => {
            const fullName = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.email;
            return (
              <tr key={c.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <button onClick={() => onEdit(c.id)} className="text-left hover:underline">
                    <div className="font-medium text-gray-900">{fullName}</div>
                    {(c.firstName || c.lastName) && (
                      <div className="text-xs text-gray-500">{c.email}</div>
                    )}
                  </button>
                </td>
                <td className="px-4 py-3 text-gray-700">{c.phone || '—'}</td>
                <td className="px-4 py-3 text-gray-700">{c.companyCount}</td>
                <td className="px-4 py-3">
                  <StatusPill status={c.status} />
                </td>
                <td className="px-4 py-3 text-gray-500 text-xs">
                  {c.lastSeenAt ? new Date(c.lastSeenAt).toLocaleDateString() : 'Never'}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <ResendInviteButton contact={c} />
                    <SendLoginLinkButton contact={c} />
                    <PreviewButton contactId={c.id} />
                    {c.status === 'active' ? (
                      <button
                        title="Pause"
                        onClick={() => update.mutate({ id: c.id, input: { status: 'paused' } })}
                        className="p-1.5 rounded hover:bg-gray-100 text-gray-600"
                      >
                        <Pause className="h-4 w-4" />
                      </button>
                    ) : c.status === 'paused' ? (
                      <button
                        title="Resume"
                        onClick={() => update.mutate({ id: c.id, input: { status: 'active' } })}
                        className="p-1.5 rounded hover:bg-gray-100 text-gray-600"
                      >
                        <Play className="h-4 w-4" />
                      </button>
                    ) : null}
                    <button
                      title="Delete"
                      onClick={() => {
                        if (confirm(`Delete contact ${c.email}? Their response history will be retained.`)) {
                          remove.mutate(c.id);
                        }
                      }}
                      className="p-1.5 rounded hover:bg-red-50 text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: 'bg-green-50 text-green-700 ring-green-600/20',
    paused: 'bg-yellow-50 text-yellow-700 ring-yellow-600/20',
    deleted: 'bg-gray-100 text-gray-600 ring-gray-400/20',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ring-1 ring-inset ${
        styles[status] ?? styles['deleted']
      }`}
    >
      {status}
    </span>
  );
}

// ── Add modal ─────────────────────────────────────────────────────

// Exported for its test.
export function AddContactModal({ onClose }: { onClose: () => void }) {
  const { companies } = useCompanyContext();
  const create = useCreatePortalContact();

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [selectedCompanies, setSelectedCompanies] = useState<string[]>([]);
  const [role, setRole] = useState('staff');
  // Off by default: adding a contact must not email a client by surprise
  // (set-up, training, a contact added ahead of time). Staff tick the box,
  // or use Resend invite later; the toast after saving says which happened.
  const [sendInvite, setSendInvite] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The email is already a live contact in this tenant: offer to add the
  // selected companies to that contact instead.
  const [existing, setExisting] = useState<{ status: string; name: string | null } | null>(null);
  // The contact was added and the invitation made, but there is no mail
  // server: the server answered the link once. It replaces this window until
  // staff press Done, and is kept nowhere else.
  const [undelivered, setUndelivered] = useState<UndeliveredInvite | null>(null);
  const toast = useToast();

  const submit = async (e: React.FormEvent, mergeIntoExisting = false) => {
    e.preventDefault();
    setError(null);

    if (selectedCompanies.length === 0) {
      setError('Select at least one company.');
      return;
    }

    const input: CreatePortalContactInput = {
      email: email.trim(),
      phone: phone.trim() || null,
      firstName: firstName.trim() || null,
      lastName: lastName.trim() || null,
      companies: selectedCompanies.map((id) => ({ companyId: id, role })),
      sendInvite,
      ...(mergeIntoExisting ? { mergeIntoExisting: true } : {}),
    };
    try {
      const res = await create.mutateAsync(input);
      setExisting(null);
      if (res.outcome === 'restored') toast.success('This contact had been removed earlier — restored with the details you entered.');
      if (res.outcome === 'merged') toast.success('Added the selected companies to the existing contact.');
      // The contact exists either way — an invitation that did not go out is
      // said out loud rather than assumed, because the whole point is that
      // the person hears from us.
      const link = sendInvite ? portalInviteLink(res.invite) : null;
      if (link) {
        setUndelivered({
          link,
          recipientName: contactLabel({ firstName: input.firstName, lastName: input.lastName, email: input.email }),
          notConfigured: res.invite?.notConfigured,
          kind: 'portal',
        });
        return;
      }
      if (sendInvite && res.invite && !res.invite.sent) {
        alert(res.invite.viaStub
          ? 'Contact added, but SMTP is not configured — the invitation was logged on the server, not delivered. Set SMTP up under System Settings, then use Resend invite.'
          : 'Contact added, but the invitation could not be delivered. Check the SMTP settings, then use Resend invite.');
      }
      if (!sendInvite && (res.outcome ?? 'created') === 'created') {
        toast.success('Contact added. No invitation was emailed. Use Resend invite when you want them to hear about the portal.');
      }
      onClose();
    } catch (err) {
      if (isApiError(err) && err.code === 'DUPLICATE_EMAIL') {
        const d = (err.details ?? {}) as { status?: string; name?: string | null };
        setExisting({ status: d.status ?? 'active', name: d.name ?? null });
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to add contact. The email may already be in use.';
      setError(msg);
    }
  };

  if (undelivered) {
    return <InviteLinkBox invite={undelivered} onClose={() => { setUndelivered(null); onClose(); }} />;
  }

  return (
    <ModalShell title="Add Portal Contact" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" required>
          <input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setExisting(null); }}
            required
            autoFocus
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name">
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </Field>
          <Field label="Last name">
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </Field>
        </div>
        <Field label="Phone">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 555 555 5555"
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </Field>
        <Field label="Role">
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="owner">Owner</option>
            <option value="controller">Controller</option>
            <option value="bookkeeper-liaison">Bookkeeper liaison</option>
            <option value="staff">Staff</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <label className="flex items-start gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={sendInvite}
            onChange={(e) => setSendInvite(e.target.checked)}
          />
          <span>
            <span className="font-medium text-gray-800">Email them an invitation now</span>
            <span className="block text-xs text-gray-600">
              A welcome message from your firm with a link that signs them in. Good for 7 days.
              Leave this unticked to add the contact quietly; you can send the invitation later
              with Resend invite.
            </span>
          </span>
        </label>

        <Field label="Companies" required>
          <div className="border border-gray-300 rounded-md max-h-44 overflow-y-auto p-2">
            {companies.length === 0 ? (
              <p className="text-xs text-gray-500 py-2 px-1">No companies in this tenant yet.</p>
            ) : (
              companies.map((c) => (
                <label key={c.id} className="flex items-center gap-2 py-1 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCompanies.includes(c.id)}
                    onChange={(e) => {
                      setSelectedCompanies((prev) =>
                        e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                      );
                    }}
                  />
                  {c.businessName}
                </label>
              ))
            )}
          </div>
        </Field>

        {error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            {error}
          </div>
        )}

        {existing && (
          <div role="alert" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 space-y-2">
            <p>
              <span className="font-medium">{existing.name ?? email.trim()}</span> is already a portal contact
              {existing.status === 'paused' ? ' (paused)' : ''}. Add the selected companies to that contact? Their
              current companies and access stay as they are.
            </p>
            <button
              type="button"
              disabled={create.isPending}
              onClick={(e) => void submit(e, true)}
              className="px-3 py-1.5 text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-md disabled:opacity-50"
            >
              Add to existing contact
            </button>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-md"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={create.isPending || !!existing}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md disabled:opacity-50"
          >
            {create.isPending ? 'Adding…' : 'Add contact'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ── Edit modal ────────────────────────────────────────────────────

export function EditContactModal({ contactId, onClose }: { contactId: string; onClose: () => void }) {
  const { companies } = useCompanyContext();
  const { data, isLoading } = usePortalContact(contactId);
  const update = useUpdatePortalContact();
  const setCos = useSetPortalContactCompanies();
  // Tax Estimator Q51: what this contact sees of the tax estimates shared with them.
  const taxOptsQuery = usePortalContactTaxOptions(contactId);
  const setTaxOpts = useSetPortalContactTaxOptions();
  const [taxOpts, setTaxOptsDraft] = useState<PortalContactTaxOptionsDTO | null>(null);
  if (taxOptsQuery.data && taxOpts === null) setTaxOptsDraft(taxOptsQuery.data.options);

  const contact = data?.contact;
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  // Per-company assignment + access flags. We track the full
  // assignment shape locally so the bookkeeper can grant
  // financials/files/questions-for-us access without leaving the
  // edit modal.
  interface CoAssign {
    companyId: string;
    role: string;
    assignable: boolean;
    financialsAccess: boolean;
    filesAccess: boolean;
    questionsForUsAccess: boolean;
    bankingAccess: boolean;
    billPayAccess: boolean;
    categorizeAccess: boolean;
    bankRepairAccess: boolean;
    billUploadAccess: boolean;
    taxEstimatesAccess: boolean;
    profitLossAccess: boolean;
  }
  const savedAssignments = (saved: NonNullable<typeof contact>['companies']): CoAssign[] =>
    saved.map((c) => ({
      companyId: c.companyId,
      role: c.role,
      assignable: c.assignable,
      financialsAccess: c.financialsAccess,
      filesAccess: c.filesAccess,
      questionsForUsAccess: c.questionsForUsAccess,
      bankingAccess: c.bankingAccess,
      billPayAccess: c.billPayAccess,
      categorizeAccess: c.categorizeAccess,
      bankRepairAccess: c.bankRepairAccess ?? false,
      billUploadAccess: c.billUploadAccess ?? false,
      taxEstimatesAccess: c.taxEstimatesAccess ?? false,
      profitLossAccess: c.profitLossAccess ?? false,
    }));
  const [assignments, setAssignments] = useState<CoAssign[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  if (contact && !hydrated) {
    setEmail(contact.email);
    setPhone(contact.phone ?? '');
    setFirstName(contact.firstName ?? '');
    setLastName(contact.lastName ?? '');
    setAssignments(savedAssignments(contact.companies));
    setHydrated(true);
  }

  const isLinked = (id: string) => assignments.some((a) => a.companyId === id);
  const toggleLink = (id: string, on: boolean) => {
    setAssignments((prev) =>
      on
        ? prev.some((a) => a.companyId === id)
          ? prev
          : [
              ...prev,
              {
                companyId: id,
                role: 'staff',
                assignable: true,
                financialsAccess: false,
                filesAccess: true,
                questionsForUsAccess: true,
                bankingAccess: false,
                billPayAccess: false,
                categorizeAccess: false,
                bankRepairAccess: false,
                billUploadAccess: false,
                taxEstimatesAccess: false,
                profitLossAccess: false,
              },
            ]
        : prev.filter((a) => a.companyId !== id),
    );
  };
  const setFlag = (id: string, key: keyof Omit<CoAssign, 'companyId' | 'role'>, val: boolean) => {
    setAssignments((prev) => prev.map((a) => (a.companyId === id ? { ...a, [key]: val } : a)));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!contact) return;

    if (assignments.length === 0) {
      setError('Contact must be linked to at least one company.');
      return;
    }

    try {
      // Each part is saved only when it changed: taking a company away must work
      // even while the contact's details can't be edited.
      const input = {
        email: email.trim(),
        phone: phone.trim() || null,
        firstName: firstName.trim() || null,
        lastName: lastName.trim() || null,
      };
      if (
        input.email !== contact.email || input.phone !== (contact.phone || null) ||
        input.firstName !== (contact.firstName || null) || input.lastName !== (contact.lastName || null)
      ) {
        await update.mutateAsync({ id: contact.id, input });
      }
      const inOrder = (list: CoAssign[]) => JSON.stringify([...list].sort((a, b) => a.companyId.localeCompare(b.companyId)));
      if (inOrder(assignments) !== inOrder(savedAssignments(contact.companies))) {
        // The full list: the server replaces the set.
        await setCos.mutateAsync({ id: contact.id, companies: assignments });
      }
      // Q51: send only the sections that changed (turning one on needs firm staff).
      const loaded = taxOptsQuery.data?.options;
      if (taxOpts && loaded) {
        const changed = Object.fromEntries(PORTAL_CONTACT_TAX_OPTION_KEYS.filter((k) => taxOpts[k] !== loaded[k]).map((k) => [k, taxOpts[k]]));
        if (Object.keys(changed).length > 0) await setTaxOpts.mutateAsync({ id: contact.id, options: changed });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    }
  };

  return (
    <ModalShell title="Edit Portal Contact" onClose={onClose}>
      {isLoading || !contact ? (
        <div className="py-10 flex items-center justify-center">
          <LoadingSpinner />
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email" required>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="First name">
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </Field>
            <Field label="Last name">
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </Field>
          </div>
          <Field label="Phone">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </Field>

          <Field label="Companies & access" required>
            <div className="border border-gray-300 rounded-md max-h-72 overflow-y-auto divide-y divide-gray-100">
              {companies.length === 0 ? (
                <p className="text-xs text-gray-500 py-2 px-2">No companies available.</p>
              ) : (
                companies.map((c) => {
                  const linked = isLinked(c.id);
                  const a = assignments.find((x) => x.companyId === c.id);
                  return (
                    <div key={c.id} className="px-2 py-2">
                      <label className="flex items-center gap-2 text-sm cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={linked}
                          onChange={(e) => toggleLink(c.id, e.target.checked)}
                        />
                        {c.businessName}
                      </label>
                      {linked && a && (
                        <div className="ml-6 mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-gray-700">
                          <FlagToggle
                            label="Assignable for questions"
                            checked={a.assignable}
                            onChange={(v) => setFlag(c.id, 'assignable', v)}
                          />
                          <FlagToggle
                            label="Can ask questions"
                            checked={a.questionsForUsAccess}
                            onChange={(v) => setFlag(c.id, 'questionsForUsAccess', v)}
                          />
                          <FlagToggle
                            label="Can upload receipts"
                            checked={a.filesAccess}
                            onChange={(v) => setFlag(c.id, 'filesAccess', v)}
                          />
                          <FlagToggle
                            label="Can view financials"
                            checked={a.financialsAccess}
                            onChange={(v) => setFlag(c.id, 'financialsAccess', v)}
                          />
                          <FlagToggle
                            label="Can view bank & card activity"
                            checked={a.bankingAccess}
                            onChange={(v) => setFlag(c.id, 'bankingAccess', v)}
                          />
                          <FlagToggle
                            label="Can pay bills"
                            checked={a.billPayAccess}
                            onChange={(v) => setFlag(c.id, 'billPayAccess', v)}
                          />
                          <FlagToggle
                            label="Can suggest categories"
                            checked={a.categorizeAccess}
                            onChange={(v) => setFlag(c.id, 'categorizeAccess', v)}
                          />
                          <FlagToggle
                            label="Can fix bank logins"
                            checked={a.bankRepairAccess}
                            onChange={(v) => setFlag(c.id, 'bankRepairAccess', v)}
                          />
                          <FlagToggle
                            label="Can upload bills"
                            checked={a.billUploadAccess}
                            onChange={(v) => setFlag(c.id, 'billUploadAccess', v)}
                          />
                          <FlagToggle
                            label="Tax estimates"
                            checked={a.taxEstimatesAccess}
                            onChange={(v) => setFlag(c.id, 'taxEstimatesAccess', v)}
                          />
                          <FlagToggle
                            label="Live profit & loss"
                            checked={a.profitLossAccess}
                            onChange={(v) => setFlag(c.id, 'profitLossAccess', v)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            <p className="mt-1 text-[11px] text-gray-500">
              Defaults: questions + receipts on; financials, bank activity, bill pay, category
              suggestions, bank-login fixes, bill uploads and tax estimates off (you decide who sees the books, who can queue
              payments, who gets asked "what was this?", and who can re-sign-in to the bank when a
              connection breaks). A suggested category never posts on its own.
            </p>
          </Field>

          {taxOpts && taxOptsQuery.data && assignments.some((a) => a.taxEstimatesAccess) && (
            <Field label="Tax estimates in the portal">
              <div className="border border-gray-300 rounded-md px-3 py-2">
                <PortalOptionsFields idPrefix={`cpo-${contactId}`} value={taxOpts} canGrant={taxOptsQuery.data.canGrant}
                  disabled={setTaxOpts.isPending}
                  onChange={(k, on) => setTaxOptsDraft({ ...taxOpts, [k]: on })} />
              </div>
            </Field>
          )}

          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <PortalContactDocumentsPanel contactId={contactId} />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={update.isPending || setCos.isPending || setTaxOpts.isPending}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md disabled:opacity-50"
            >
              {update.isPending || setCos.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}

// ── Settings tab ─────────────────────────────────────────────────

// The name every portal email is signed with. It lives on the FIRM, which
// is otherwise only reachable through Admin → Firms — so a firm still called
// "Default Practice" introduced itself to clients that way, with no obvious
// place to change it (reported 2026-09-24). Editable here because this is
// the screen about how the firm appears to its clients.
function FirmNameSetting() {
  const { data } = useFirms();
  const update = useUpdateFirm();
  const toast = useToast();
  const firms = data?.firms ?? [];
  const firm = firms.length === 1 ? firms[0] : null;
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);

  if (firms.length === 0) return null;
  if (!firm) {
    return (
      <Section title="Your firm's name" description="Shown to clients on every portal email.">
        <p className="text-sm text-gray-600">
          You belong to more than one firm, so names are edited per firm under
          <strong> Admin → Firms</strong>.
        </p>
      </Section>
    );
  }

  const save = () => {
    const name = draft.trim();
    if (!name || name === firm.name) { setEditing(false); return; }
    update.mutate({ firmId: firm.id, patch: { name } }, {
      onSuccess: () => { setEditing(false); toast.success('Firm name updated.'); },
      onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not rename the firm.'),
    });
  };

  return (
    <Section
      title="Your firm's name"
      description="Clients see this on every portal email — the invitation, sign-in links and reminders."
    >
      {editing ? (
        <div className="flex items-center gap-2">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
            maxLength={255}
            className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={save}
            disabled={update.isPending}
            className="px-3 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md disabled:opacity-50"
          >
            Save
          </button>
          <button type="button" onClick={() => setEditing(false)} className="px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-gray-900">{firm.name}</span>
          <button
            type="button"
            onClick={() => { setDraft(firm.name); setEditing(true); }}
            className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
          >
            Change
          </button>
        </div>
      )}
    </Section>
  );
}

// Exported for its test.
export function SettingsTab() {
  const { data, isLoading } = usePortalPracticeSettings();
  const update = useUpdatePortalPracticeSettings();
  const settings = data?.settings;
  const { isOwner, isSuperAdmin } = useFirmCapabilities();
  const canEdit = isOwner || isSuperAdmin;

  if (isLoading || !settings) {
    return (
      <div className="py-12 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  const toggle = (patch: Parameters<typeof update.mutate>[0]) => update.mutate(patch);
  // The server lets only the company owner (or a super admin) change these
  // practice-wide settings. Everyone else sees them, switched off for edits,
  // with the reason, instead of a switch that fails when pressed.
  const locked = !canEdit;

  return (
    <div className="space-y-6 max-w-2xl">
      {locked && (
        <p role="note" className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          Only the company owner can change these portal settings. You can see them here.
        </p>
      )}
      <FirmNameSetting />

      <Section title="Reminders" description="Automatic email/SMS prompts for unanswered portal items.">
        <ToggleRow
          label="Enable reminders"
          checked={settings.remindersEnabled}
          disabled={locked}
          onChange={(v) => toggle({ remindersEnabled: v })}
        />
        <p className="text-xs text-gray-500">
          Off stops everything the schedules under Practice &gt; Reminders send on their own, and
          Dispatch now. Messages a person sends by hand still go out: Send all for questions, the
          first notice of a document request, Remind now, and report notices.
        </p>
        <ToggleRow
          label="Track when reminders are opened"
          checked={settings.openTrackingEnabled}
          disabled={locked}
          onChange={(v) => toggle({ openTrackingEnabled: v })}
        />
        <p className="text-xs text-gray-500">
          Off leaves the hidden tracking image out of portal emails, so the open rate under
          Practice &gt; Reminders stops counting new emails. Clicks on the portal link are still counted.
        </p>
        <div className="text-xs text-gray-500 mt-2">
          Each schedule under Practice &gt; Reminders sets its own cadence.
        </div>
      </Section>

      <Section title="Question routing" description="Lets contacts pick the right teammate to answer a question.">
        <ToggleRow
          label="Enable assignable questions"
          checked={settings.assignableQuestionsEnabled}
          disabled={locked}
          onChange={(v) => toggle({ assignableQuestionsEnabled: v })}
        />
      </Section>

      <Section title="Announcement banner" description="Shown across the top of the portal for every contact.">
        <ToggleRow
          label="Show banner"
          checked={settings.announcementEnabled}
          disabled={locked}
          onChange={(v) => toggle({ announcementEnabled: v })}
        />
        <textarea
          disabled={locked}
          aria-label="Announcement text"
          value={settings.announcementText ?? ''}
          onChange={(e) => toggle({ announcementText: e.target.value })}
          placeholder="e.g. We're closing for the holidays Dec 24–26."
          rows={3}
          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </Section>

      <Section
        title="Text messaging (SMS)"
        description="Outbound texts for reminders and bank-connect invites. Requires an SMS provider under Admin settings; keep off until your number is registered for the destination country (e.g. US 10DLC)."
      >
        <ToggleRow
          label="Enable outbound SMS"
          checked={settings.smsOutboundEnabled}
          disabled={locked}
          onChange={(v) => toggle({ smsOutboundEnabled: v })}
        />
        <ToggleRow
          label="Allow multi-segment texts (longer messages, higher cost)"
          checked={settings.smsAllowMultiSegment}
          disabled={locked}
          onChange={(v) => toggle({ smsAllowMultiSegment: v })}
        />
      </Section>

      <Section
        title="Preview mode (View as Client)"
        description="Lets staff load the portal as a specific contact to verify what they'll see. Wired in Phase 9."
      >
        <ToggleRow
          label="Allow preview mode"
          checked={settings.previewEnabled}
          disabled={locked}
          onChange={(v) => toggle({ previewEnabled: v })}
        />
      </Section>

      <BillPaySettingsSection />
    </div>
  );
}

// PORTAL_BILL_PAY_V1 — per-company: which bank account client-marked
// payments draw on, and which staff member is emailed when checks are
// queued. Both required-ish: without a bank account the portal shows
// "contact your accountant" to clients who have the toggle on.
function BillPaySettingsSection() {
  const { companies } = useCompanyContext();
  const [companyId, setCompanyId] = useState<string | null>(companies[0]?.id ?? null);
  const { data, isLoading } = usePortalCompanySettings(companyId);
  const update = useUpdatePortalCompanySettings();
  const toast = useToast();

  const { data: accountsData } = useAccounts({ isActive: true, limit: 500, offset: 0 });
  const bankAccounts = (accountsData?.data ?? []).filter(
    (a) =>
      a.accountType === 'asset' &&
      ['bank', 'checking', 'savings'].includes((a as { detailType?: string | null }).detailType ?? ''),
  );

  const { data: usersData } = useQuery({
    queryKey: ['company-users'],
    queryFn: () => apiClient<{ users: Array<{ id: string; displayName: string; email: string; isActive: boolean }> }>('/company/users'),
  });
  const staff = (usersData?.users ?? []).filter((u) => u.isActive);

  const settings = data?.settings;

  const save = (patch: { billPayBankAccountId?: string | null; billPayNotifyUserId?: string | null }) => {
    if (!companyId) return;
    update.mutate(
      { companyId, input: patch },
      {
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : 'Failed to save bill pay settings.'),
      },
    );
  };

  return (
    <Section
      title="Client bill pay"
      description="Per company: the bank account client-marked bill payments draw on, and who gets the 'checks ready to print' email."
    >
      <label className="block text-xs font-medium text-gray-600">
        Company
        <select
          value={companyId ?? ''}
          onChange={(e) => setCompanyId(e.target.value || null)}
          className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          {companies.map((c) => (
            <option key={c.id} value={c.id}>{c.businessName}</option>
          ))}
        </select>
      </label>

      {isLoading || !settings ? (
        <div className="py-4 flex justify-center"><LoadingSpinner /></div>
      ) : (
        <>
          <label className="block text-xs font-medium text-gray-600">
            Checking account for client-requested payments
            <select
              value={settings.billPayBankAccountId ?? ''}
              onChange={(e) => save({ billPayBankAccountId: e.target.value || null })}
              className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">Not configured — portal bill pay disabled</option>
              {bankAccounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-gray-600">
            Notify when checks are queued
            <select
              value={settings.billPayNotifyUserId ?? ''}
              onChange={(e) => save({ billPayNotifyUserId: e.target.value || null })}
              className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All owners (default)</option>
              {staff.map((u) => (
                <option key={u.id} value={u.id}>{u.displayName} ({u.email})</option>
              ))}
            </select>
          </label>
          {!settings.billPayBankAccountId && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              No bank account set — contacts with the &quot;Can pay bills&quot; toggle will see
              &quot;contact your accountant&quot; instead of the pay button.
            </p>
          )}
        </>
      )}
    </Section>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
      <h2 className="text-base font-semibold text-gray-900">{title}</h2>
      <p className="text-sm text-gray-600 mt-0.5 mb-3">{description}</p>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`flex items-center justify-between py-1 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
      <span className={`text-sm ${disabled ? 'text-gray-500' : 'text-gray-800'}`}>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        title={disabled ? 'Only the company owner can change this' : undefined}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4"
      />
    </label>
  );
}

// ── Shared bits ─────────────────────────────────────────────────

function ModalShell({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-5 py-3 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 text-sm">
            ×
          </button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  );
}

// ── Questions tab (bookkeeper inbox) ────────────────────────────

const QUESTION_SORT_KEYS: readonly QuestionSortKey[] = ['body', 'companyName', 'contactEmail', 'status', 'createdAt'];

function QuestionsTab() {
  const [statusFilter, setStatusFilter] = useState<'unresolved' | 'open' | 'responded' | 'resolved' | 'all'>('unresolved');
  const [showAsk, setShowAsk] = useState(false);
  const [openQuestionId, setOpenQuestionId] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState('50');
  const [offset, setOffset] = useState(0);
  const limit = Number(pageSize);
  // Sort is server-side (the inbox paginates).
  const view = useColumnView<QuestionSortKey>('vibe:portal-questions:view', {
    sortKeys: QUESTION_SORT_KEYS, defaultSort: { col: 'createdAt', dir: 'desc' },
    defaultDir: (col) => (col === 'createdAt' ? 'desc' : 'asc'),
  });
  useEffect(() => setOffset(0), [view.signature]);

  const toast = useToast();
  const { data, isLoading, isError } = useQuestionsList({
    status: statusFilter, limit, offset,
    ...(view.sortCol ? { sortBy: view.sortCol, sortDir: view.sortDir } : {}),
  });
  const { data: pending } = usePendingBatches();
  const markNotified = useMarkBatchNotified();
  const questions = data?.questions ?? [];
  const total = data?.total ?? 0;
  const batches = pending?.batches ?? [];

  return (
    <div className="space-y-6">
      {batches.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-amber-900">
                Ready to send: {batches.length} contact{batches.length === 1 ? '' : 's'}
              </h3>
              <p className="text-xs text-amber-800 mt-1">
                Questions you've drafted but not yet released. Send emails them to the
                contacts who can answer and makes the questions visible in the portal.
              </p>
              <ul className="mt-2 text-xs text-amber-900 list-disc list-inside space-y-0.5">
                {batches.map((b) => (
                  <li key={b.contactId}>
                    {b.firstName ?? b.email} · {b.questionIds.length} question
                    {b.questionIds.length === 1 ? '' : 's'}
                  </li>
                ))}
              </ul>
            </div>
            <button
              onClick={() =>
                markNotified.mutate(batches.flatMap((b) => b.questionIds), {
                  // Say what actually happened to the mail, rather than
                  // letting the button imply a delivery it cannot promise.
                  onSuccess: (r) => {
                    const sent = r.results.filter((x) => x.outcome === 'sent').length;
                    if (r.viaStub) {
                      toast.error(`Released ${r.released} question(s), but SMTP is not configured — nothing was emailed.`);
                    } else if (sent > 0) {
                      toast.success(`Released ${r.released} question(s) and emailed ${sent} contact(s).`);
                    } else if (r.noAudience > 0) {
                      toast.error(`Released ${r.released} question(s), but no active portal contact can answer them — add one on the Contacts tab.`);
                    } else {
                      toast.error(`Released ${r.released} question(s), but nothing could be emailed. Check the SMTP settings.`);
                    }
                  },
                  onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not send.'),
                })
              }
              disabled={markNotified.isPending}
              className="text-xs font-medium bg-amber-700 hover:bg-amber-800 text-white px-3 py-2 rounded-md disabled:opacity-50"
            >
              <Send className="inline-block h-3.5 w-3.5 mr-1" />
              Send all
            </button>
          </div>
        </section>
      )}

      <div className="flex items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value as typeof statusFilter); setOffset(0); }}
          className="text-sm border border-gray-300 rounded-md px-3 py-2"
        >
          <option value="unresolved">Unresolved</option>
          <option value="open">Open</option>
          <option value="responded">Responded</option>
          <option value="resolved">Resolved</option>
          <option value="all">All</option>
        </select>
        <div className="flex-1" />
        <button
          onClick={() => setShowAsk(true)}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-md"
        >
          <Plus className="h-4 w-4" /> Ask Client
        </button>
      </div>

      {isLoading ? (
        <div className="py-12 flex items-center justify-center">
          <LoadingSpinner />
        </div>
      ) : isError ? (
        <ErrorBox message="Failed to load questions." />
      ) : questions.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-gray-300 rounded-lg">
          <MessageSquare className="mx-auto h-10 w-10 text-gray-400 mb-3" />
          <h3 className="text-base font-medium text-gray-900 mb-1">No questions match this filter</h3>
          <p className="text-sm text-gray-500">
            Click "Ask Client" to send a question to a portal contact.
          </p>
        </div>
      ) : (
        <div className="border border-gray-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <SortableTh padding="px-4 py-2" className="font-medium text-gray-700" label="Question" {...view.thProps('body')} />
                <SortableTh padding="px-4 py-2" className="font-medium text-gray-700" label="Company" {...view.thProps('companyName')} />
                <SortableTh padding="px-4 py-2" className="font-medium text-gray-700" label="Contact" {...view.thProps('contactEmail')} />
                <SortableTh padding="px-4 py-2" className="font-medium text-gray-700" label="Status" {...view.thProps('status')} />
                <SortableTh padding="px-4 py-2" className="font-medium text-gray-700" label="Asked" {...view.thProps('createdAt')} />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {questions.map((q) => (
                <tr
                  key={q.id}
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={() => setOpenQuestionId(q.id)}
                >
                  <td className="px-4 py-3 text-gray-900 max-w-md">
                    <div className="line-clamp-1">{q.body}</div>
                    {q.notifiedAt === null && (
                      <span className="text-xs text-amber-700">draft — not yet sent</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{q.companyName}</td>
                  <td className="px-4 py-3 text-gray-700">{q.contactEmail ?? '—'}</td>
                  <td className="px-4 py-3"><QuestionStatusPill status={q.status} /></td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {new Date(q.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!isLoading && !isError && (
        <Pagination
          total={total}
          limit={limit}
          offset={offset}
          onChange={setOffset}
          unit="questions"
          pageSize={pageSize}
          pageSizeOptions={['25', '50', '100', '250', '500']}
          onPageSizeChange={(size) => { setPageSize(size); setOffset(0); }}
        />
      )}

      {showAsk && <AskClientModal onClose={() => setShowAsk(false)} />}
      {openQuestionId && (
        <QuestionDetailModal
          questionId={openQuestionId}
          onClose={() => setOpenQuestionId(null)}
        />
      )}
    </div>
  );
}

function QuestionStatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    open: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    viewed: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    responded: 'bg-blue-50 text-blue-800 ring-blue-600/20',
    resolved: 'bg-green-50 text-green-800 ring-green-600/20',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ring-1 ring-inset ${
        styles[status] ?? styles['open']
      }`}
    >
      {status}
    </span>
  );
}

function AskClientModal({ onClose }: { onClose: () => void }) {
  const { companies, activeCompanyId } = useCompanyContext();
  const [companyId, setCompanyId] = useState<string>(activeCompanyId ?? companies[0]?.id ?? '');
  const [body, setBody] = useState('');
  const [contactId, setContactId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const { data: contactsData } = usePortalContacts({ companyId, status: 'active' });
  const create = useCreateQuestion();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!companyId) {
      setError('Select a company.');
      return;
    }
    try {
      await create.mutateAsync({
        companyId,
        body: body.trim(),
        assignedContactId: contactId || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create question.');
    }
  };

  return (
    <ModalShell title="Ask a portal contact" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Company" required>
          <select
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.businessName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Assign to (optional)">
          <select
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
          >
            <option value="">— Anyone with portal access —</option>
            {(contactsData?.contacts ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {[c.firstName, c.lastName].filter(Boolean).join(' ') || c.email}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Question" required>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            required
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="What would you like the client to clarify?"
          />
        </Field>
        {error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            {error}
          </div>
        )}
        <p className="text-xs text-gray-500">
          The question is saved as a draft. Use "Send all" in the Ready-to-send banner to release
          it to the contact's portal.
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-md"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={create.isPending || !body.trim()}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-md"
          >
            {create.isPending ? 'Creating…' : 'Create question'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function QuestionDetailModal({
  questionId,
  onClose,
}: {
  questionId: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const { data, isLoading } = useQuestionDetail(questionId);
  const reply = useBookkeeperReply(questionId);
  const resolve = useResolveQuestion();
  const [text, setText] = useState('');
  const q = data?.question;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    await reply.mutateAsync(text.trim());
    setText('');
  };

  // Staff downloads need the JWT header, so fetch → blob → save.
  const downloadAttachment = async (attachmentId: string, filename: string) => {
    const res = await fetch(
      `${import.meta.env.BASE_URL}api/v1/practice/portal/questions/${questionId}/attachments/${attachmentId}/download`,
      { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } },
    );
    if (!res.ok) {
      toast.error(`Download failed (${res.status}) — refresh and try again`);
      return;
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ModalShell title={q ? `Question · ${q.companyName}` : 'Question'} onClose={onClose}>
      {isLoading || !q ? (
        <div className="py-10 flex items-center justify-center">
          <LoadingSpinner />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <p className="text-xs text-gray-500">
              <QuestionStatusPill status={q.status} />{' '}
              <span className="ml-2">
                asked {new Date(q.createdAt).toLocaleString()} · {q.contactEmail ?? 'unassigned'}
              </span>
            </p>
            <p className="mt-2 text-sm text-gray-900 whitespace-pre-wrap">{q.body}</p>
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {q.messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-lg p-3 border ${
                  m.senderType === 'contact'
                    ? 'border-indigo-200 bg-indigo-50/40 mr-6'
                    : 'border-gray-200 bg-white ml-6'
                }`}
              >
                <p className="text-xs text-gray-500">
                  {m.senderType === 'contact' ? 'Client' : 'You'} ·{' '}
                  {new Date(m.createdAt).toLocaleString()}
                </p>
                <p className="mt-1 text-sm text-gray-900 whitespace-pre-wrap">{m.body}</p>
                {(m.attachments ?? []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(m.attachments ?? []).map((a) => (
                      <button key={a.attachmentId} type="button"
                        onClick={() => downloadAttachment(a.attachmentId, a.filename)}
                        className="inline-flex items-center gap-1.5 text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-2 py-1 hover:bg-indigo-100"
                        title={`Download ${a.filename}`}>
                        <Paperclip className="h-3 w-3" />
                        {a.filename}
                        {a.sizeBytes != null && <span className="text-indigo-400">({Math.max(1, Math.round(a.sizeBytes / 1024))} KB)</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {q.status !== 'resolved' && (
            <form onSubmit={submit} className="space-y-2">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="Reply…"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await resolve.mutateAsync(questionId);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-sm font-medium text-green-700 hover:bg-green-50 px-3 py-2 rounded-md"
                >
                  <CheckCircle2 className="h-4 w-4" /> Resolve
                </button>
                <button
                  type="submit"
                  disabled={reply.isPending || !text.trim()}
                  className="inline-flex items-center gap-1 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-3 py-2 rounded-md"
                >
                  <Send className="h-4 w-4" /> Send reply
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </ModalShell>
  );
}

export default ClientPortalAdminPage;
