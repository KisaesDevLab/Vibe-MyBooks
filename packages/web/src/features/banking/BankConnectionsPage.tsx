// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlaidLink, type PlaidLinkOnSuccessMetadata } from 'react-plaid-link';
import type { PlaidAccount, PlaidItem } from '@kis-books/shared';
import { useBankConnections, useDisconnectBank } from '../../api/hooks/useBanking';
import { usePlaidItems, useCreateLinkToken, useExchangeToken, useSyncPlaidItem, useResyncPlaidItem, useUnmapCompany, useTogglePlaidSync, usePlaidActivity, useSendRepairInvite } from '../../api/hooks/usePlaid';
import { FixConnectionButton } from './FixConnectionButton';
import { useToast } from '../../components/ui/Toaster';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { BankImportModal } from './BankImportModal';
import { PlaidMappingWizard } from './PlaidMappingWizard';
import { RemapAccountModal } from './RemapAccountModal';
import { DisconnectDialog } from './DisconnectDialog';
import { ExistingInstitutionDialog } from './ExistingInstitutionDialog';
import { FullDisconnectDialog } from './FullDisconnectDialog';
import { apiClient } from '../../api/client';
import { InviteClientModal } from './InviteClientModal';
import { InviteLinkBox, undeliveredLink, type UndeliveredInvite } from './InviteLinkBox';
import { useBankConnectInvites, useResendBankConnectInvite, useRevokeBankConnectInvite, type BankConnectInviteRow, type InviteStatusFilter, type InviteKindFilter } from '../../api/hooks/useBankConnectInvites';
import { Pagination } from '../../components/ui/Pagination';
import { useFeatureFlag } from '../../api/hooks/useFeatureFlag';
import { Landmark, Upload, Unplug, RefreshCw, RotateCcw, AlertTriangle, CheckCircle, Link2, Pencil, Share2, Clock, Trash2, Send, Mail, MessageSquare, Search } from 'lucide-react';
import { CommitInput } from '../../components/forms/CommitInput';

// The `/plaid/items/:id` detail endpoint returns the item plus its
// child accounts and the denormalised hiddenAccountCount (accounts
// visible to other tenants). Narrow locally; both of those fields
// already live on the shared PlaidItem type.
interface PlaidItemDetail {
  item?: PlaidItem;
  accounts: PlaidAccount[];
  hiddenAccountCount?: number;
}

function PlaidLinkButton({ onSuccess }: { onSuccess: (publicToken: string, metadata: PlaidLinkOnSuccessMetadata) => void }) {
  const createLink = useCreateLinkToken();
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const toast = useToast();
  // A refusal (for example Plaid not set up on this server) is shown; the
  // button used to just stop spinning.
  const startLink = async () => {
    try {
      const r = await createLink.mutateAsync();
      setLinkToken(r.linkToken);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Could not start the bank connection.');
    }
  };
  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: (pt, m) => { onSuccess(pt, m); setLinkToken(null); },
    onExit: () => setLinkToken(null),
  });
  if (linkToken && ready) setTimeout(() => open(), 0);
  return <Button size="sm" onClick={startLink} loading={createLink.isPending}><Link2 className="h-4 w-4 mr-1" /> Connect Bank</Button>;
}

// Bank-connect invites (BANK_CONNECT_INVITES_V1): pending-invite list with
// status badges + resend/revoke. The invite itself is sent from
// InviteClientModal; connections made through an invite land in the
// "Connected via Plaid" list below like any other, ready to map.
const INVITE_PAGE_SIZES = ['10', '25', '50'];

/** Said after "sent via …" when one channel has no service behind it, so
 *  nobody assumes a text or an email went out that did not. */
function notConfiguredNote(notConfigured?: Array<'email' | 'sms'>): string {
  if (!notConfigured || notConfigured.length === 0) return '';
  const parts = notConfigured.map((c) => (c === 'sms' ? 'text messaging is not set up' : 'email is not set up'));
  return ` (${parts.join('; ')})`;
}

function BankConnectInvitesCard() {
  const [status, setStatus] = useState<InviteStatusFilter | ''>('');
  const [kind, setKind] = useState<InviteKindFilter | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const search = searchInput.trim();
  const [pageSize, setPageSize] = useState('10');
  const [offset, setOffset] = useState(0);
  const limit = Number(pageSize);
  // Any filter change starts back at the first page.
  useEffect(() => { setOffset(0); }, [status, kind, search]);

  const { data, isLoading } = useBankConnectInvites({
    limit, offset,
    ...(status ? { status } : {}),
    ...(kind ? { kind } : {}),
    ...(search ? { search } : {}),
  });
  const resend = useResendBankConnectInvite();
  const revoke = useRevokeBankConnectInvite();
  const toast = useToast();
  // Revoking kills the client's link for good, so it asks first.
  const [confirmRevoke, setConfirmRevoke] = useState<BankConnectInviteRow | null>(null);
  // Resend replaces the link the client already has, so it asks first too.
  const [confirmResend, setConfirmResend] = useState<BankConnectInviteRow | null>(null);
  // A resend that could not be sent: the new link, shown once to copy.
  const [undelivered, setUndelivered] = useState<UndeliveredInvite | null>(null);

  const invites = data?.invites ?? [];
  const total = data?.total ?? 0;
  const filtered = !!(status || kind || search);
  // A revoke under the Open filter can empty the last page; step back.
  useEffect(() => {
    if (data && offset > 0 && offset >= total) setOffset(Math.max(0, offset - limit));
  }, [data, offset, total, limit]);
  // Hide the card only when the firm has never sent an invite. With a
  // filter on, an empty result still shows the bar so it can be cleared.
  if (isLoading || (!filtered && total === 0)) return null;

  const badge = (s: BankConnectInviteRow['status'], sentVia?: BankConnectInviteRow['sentVia']) => {
    const map: Record<BankConnectInviteRow['status'], string> = {
      sent: 'bg-gray-100 text-gray-700',
      viewed: 'bg-blue-100 text-blue-700',
      connected: 'bg-green-100 text-green-700',
      expired: 'bg-amber-100 text-amber-700',
      revoked: 'bg-red-100 text-red-600',
    };
    // An invite nobody was sent (no mail / text service) must not read "sent".
    const label = s === 'sent' && sentVia === 'link' ? 'not sent' : s;
    return <span className={`px-2 py-0.5 rounded text-xs font-medium ${map[s]}`}>{label}</span>;
  };

  const selectCls = 'rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-700';

  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm mt-6">
      <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mr-auto">Client connection invites</h2>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <CommitInput
            type="search"
            value={searchInput}
            onCommit={setSearchInput}
            placeholder="Search name, email, phone"
            aria-label="Search invites"
            className="w-56 rounded-md border border-gray-300 py-1 pl-7 pr-2 text-sm"
          />
        </div>
        <select aria-label="Filter by status" className={selectCls} value={status}
          onChange={(e) => setStatus(e.target.value as InviteStatusFilter | '')}>
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="connected">Connected</option>
          <option value="expired">Expired</option>
          <option value="revoked">Revoked</option>
        </select>
        <select aria-label="Filter by type" className={selectCls} value={kind}
          onChange={(e) => setKind(e.target.value as InviteKindFilter | '')}>
          <option value="">All types</option>
          <option value="connect">New connection</option>
          <option value="repair">Login fix</option>
        </select>
        {filtered && (
          <Button size="sm" variant="ghost" onClick={() => { setStatus(''); setKind(''); setSearchInput(''); }}>
            Clear
          </Button>
        )}
      </div>
      {invites.length === 0 && (
        <p className="px-4 py-6 text-center text-sm text-gray-500">No invites match these filters.</p>
      )}
      <div className="divide-y divide-gray-100">
        {invites.map((inv) => (
          <div key={inv.id} className="px-4 py-2.5 flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-gray-900">{inv.recipientName}</span>
            <span className="flex items-center gap-1 text-gray-400">
              {(inv.sentVia === 'email' || inv.sentVia === 'both') && <Mail className="h-3.5 w-3.5" />}
              {(inv.sentVia === 'sms' || inv.sentVia === 'both') && <MessageSquare className="h-3.5 w-3.5" />}
              {inv.sentVia === 'link' && (
                <span className="inline-flex items-center gap-1 text-xs text-amber-700" title="Nothing was emailed or texted. The link was given to staff to send by hand.">
                  <Link2 className="h-3.5 w-3.5" /> link copied by staff
                </span>
              )}
            </span>
            {inv.kind === 'repair' && (
              <span className="px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-700">
                login fix{inv.autoSent ? ' · auto' : ''}
              </span>
            )}
            {badge(inv.status, inv.sentVia)}
            {inv.status === 'connected' && inv.connectionsCount > 0 && (
              <span className="text-xs text-green-700">{inv.connectionsCount} connection{inv.connectionsCount === 1 ? '' : 's'}</span>
            )}
            <span className="text-xs text-gray-400 ml-auto">
              {inv.sentVia === 'link' ? 'created' : 'sent'} {new Date(inv.sentAt).toLocaleDateString()} · expires {new Date(inv.expiresAt).toLocaleDateString()}
            </span>
            {inv.status !== 'revoked' && (
              <Button size="sm" variant="ghost"
                loading={resend.isPending && resend.variables === inv.id}
                onClick={() => setConfirmResend(inv)}>
                Resend
              </Button>
            )}
            {(inv.status === 'sent' || inv.status === 'viewed' || inv.status === 'connected') && (
              <Button size="sm" variant="ghost"
                loading={revoke.isPending && revoke.variables === inv.id}
                aria-label={`Revoke the invite for ${inv.recipientName}`}
                title="Revoke this invite"
                onClick={() => setConfirmRevoke(inv)}>
                <Trash2 className="h-3.5 w-3.5 text-red-500" />
              </Button>
            )}
          </div>
        ))}
      </div>
      {total > Number(INVITE_PAGE_SIZES[0]) && (
        <div className="border-t border-gray-100 px-4 py-2">
          <Pagination
            total={total}
            limit={limit}
            offset={offset}
            onChange={setOffset}
            unit="invites"
            pageSize={pageSize}
            pageSizeOptions={INVITE_PAGE_SIZES}
            onPageSizeChange={(size) => { setPageSize(size); setOffset(0); }}
          />
        </div>
      )}
      <ConfirmDialog
        open={confirmResend !== null}
        title="Make a new link for this invite?"
        message={`A new link is made for ${confirmResend?.recipientName ?? 'the client'} and the link they have now stops working. It is sent the same way as before. If email or text messaging is not set up on this server, nothing is sent: you get the new link to copy and send yourself.`}
        confirmLabel="Make new link"
        onCancel={() => setConfirmResend(null)}
        onConfirm={() => {
          const inv = confirmResend;
          setConfirmResend(null);
          if (inv) resend.mutate(inv.id, {
            onSuccess: (r) => {
              const link = undeliveredLink(r);
              if (link) {
                // Not sent: never say "re-sent". Show the new link to copy.
                setUndelivered({ link, recipientName: inv.recipientName, notConfigured: r.notConfigured, replaced: true });
                return;
              }
              if (r.channels.length === 0) {
                toast.error('The invite was not sent: no email or text service is set up on this server.');
                return;
              }
              toast.success(`Invite re-sent via ${r.channels.join(' + ')}${notConfiguredNote(r.notConfigured)} — the old link no longer works.`);
            },
            onError: (err) => toast.error(err instanceof Error ? err.message : 'Resend failed.'),
          });
        }}
      />
      {undelivered && <InviteLinkBox invite={undelivered} onClose={() => setUndelivered(null)} />}
      <ConfirmDialog
        open={confirmRevoke !== null}
        title="Revoke this invite?"
        message={`The link sent to ${confirmRevoke?.recipientName ?? 'the client'} stops working. This cannot be undone; to let them connect later, send a new invite.`}
        confirmLabel="Revoke invite"
        variant="danger"
        onCancel={() => setConfirmRevoke(null)}
        onConfirm={() => {
          const inv = confirmRevoke;
          setConfirmRevoke(null);
          if (inv) revoke.mutate(inv.id, {
            onSuccess: () => toast.success('Invite revoked — the link is dead.'),
            onError: (err) => toast.error(err instanceof Error ? err.message : 'Revoke failed.'),
          });
        }}
      />
    </div>
  );
}

// Repair a broken login: staff run Plaid Link update mode in-app, or email
// the client of record a public fix-login link (repair invite).
function SendRepairLinkButton({ itemId }: { itemId: string }) {
  const toast = useToast();
  const sendRepair = useSendRepairInvite();
  // The fix link could not be sent: shown once for staff to copy.
  const [undelivered, setUndelivered] = useState<UndeliveredInvite | null>(null);
  const send = async () => {
    try {
      const r = await sendRepair.mutateAsync({ itemId });
      const link = undeliveredLink(r);
      if (link) {
        setUndelivered({ link, recipientName: r.recipientName, notConfigured: r.notConfigured });
        return;
      }
      if (r.channels.length === 0) {
        toast.error('The fix link was not sent: no email or text service is set up on this server.');
        return;
      }
      toast.success(`Fix-login link sent to ${r.recipientName} (${r.channels.join(' + ')})${notConfiguredNote(r.notConfigured)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the fix link');
    }
  };
  return (
    <>
      <Button size="sm" variant="secondary" onClick={send} loading={sendRepair.isPending}>
        <Send className="h-3.5 w-3.5 mr-1" />Email fix link
      </Button>
      {undelivered && <InviteLinkBox invite={undelivered} onClose={() => setUndelivered(null)} />}
    </>
  );
}

const statusBadge = (s: string) => {
  if (s === 'active') return <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700"><CheckCircle className="h-3 w-3" />Active</span>;
  if (s === 'login_required') return <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700"><AlertTriangle className="h-3 w-3" />Login Required</span>;
  if (s === 'error') return <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700">Error</span>;
  return <span className="text-xs text-gray-500">{s}</span>;
};

function ActivityLog({ itemId }: { itemId: string }) {
  const { data } = usePlaidActivity(itemId);
  const logs = data?.activity || [];
  return (
    <div className="border-t border-gray-100 pt-3 mt-2">
      <p className="text-xs font-medium text-gray-500 mb-2">Activity</p>
      {logs.length === 0 ? <p className="text-xs text-gray-400">No activity recorded.</p> : (
        <div className="space-y-1 max-h-40 overflow-y-auto">
          {logs.map((l) => (
            <div key={l.id} className="text-xs text-gray-600 flex justify-between">
              <span>{l.action.replace(/_/g, ' ')} {l.performedByName && `by ${l.performedByName}`}</span>
              <span className="text-gray-400">{new Date(l.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BankConnectionsPage() {
  const navigate = useNavigate();
  const { data: legacyData, isLoading: legacyLoading, isError: legacyError, refetch: refetchLegacy } = useBankConnections();
  const { data: plaidData, isLoading: plaidLoading, isError: plaidError, refetch } = usePlaidItems();
  const disconnect = useDisconnectBank();
  const exchangeToken = useExchangeToken();
  const syncItem = useSyncPlaidItem();
  const resyncItem = useResyncPlaidItem();
  const [resyncId, setResyncId] = useState<string | null>(null);
  const toast = useToast();
  const unmapCompany = useUnmapCompany();
  const toggleSync = useTogglePlaidSync();
  // Lines that arrived while an account was paused or not yet mapped were
  // skipped and the bank will not resend them on a normal sync. After a
  // resume or a late mapping, say so on that connection and offer Re-import.
  const [replayHint, setReplayHint] = useState<{ itemId: string; reason: 'paused' | 'unmapped' } | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const invitesEnabled = useFeatureFlag('BANK_CONNECT_INVITES_V1') === true;
  const [mappingData, setMappingData] = useState<{ accounts: PlaidAccount[]; hiddenAccountCount: number; hintItemId?: string } | null>(null);
  const [remapAccount, setRemapAccount] = useState<PlaidAccount | null>(null);
  const [disconnectItem, setDisconnectItem] = useState<{ id: string; name: string } | null>(null);
  const [showActivity, setShowActivity] = useState<string | null>(null);
  const [existingInstitution, setExistingInstitution] = useState<{ publicToken: string; metadata: PlaidLinkOnSuccessMetadata; item: PlaidItem; accounts: PlaidAccount[]; hiddenCount: number } | null>(null);
  const [fullDisconnect, setFullDisconnect] = useState<{ id: string; name: string; accounts: PlaidAccount[]; hiddenCount: number } | null>(null);
  const [unmapCompanyId, setUnmapCompanyId] = useState<string | null>(null);
  // Set when the server refuses the exchange because this tenant already syncs
  // one of the accounts. The refusal is the whole point, so this explains it
  // rather than surfacing a bare error toast.
  const [duplicateBlocked, setDuplicateBlocked] = useState<string | null>(null);

  const handlePlaidSuccess = useCallback(async (publicToken: string, metadata: PlaidLinkOnSuccessMetadata) => {
    let result;
    try {
      result = await exchangeToken.mutateAsync({
        publicToken,
        institutionId: metadata.institution?.institution_id,
        institutionName: metadata.institution?.name,
        // Link reports a missing mask as null; the API takes it as absent.
        accounts: metadata.accounts.map((a) => ({ ...a, mask: a.mask ?? undefined })),
        linkSessionId: metadata.link_session_id,
      });
    } catch (err) {
      // ACCOUNT_ALREADY_CONNECTED: the tenant already syncs this account, so
      // the server removed the item at Plaid and refused. Show what it said —
      // the message names the bank, the account and what to do instead.
      const message = err instanceof Error ? err.message : '';
      if (/already connected to this client/i.test(message)) {
        setDuplicateBlocked(message);
        return;
      }
      // Nothing above this call catches a rejection (it runs inside Plaid
      // Link's callback), so say what the server said.
      toast.error(message || 'The bank connection could not be saved. Try Connect Bank again.');
      return;
    }

    // The connection is saved at this point; only reading its accounts can
    // still fail. Then the Map button on the connection does the same job.
    const readDetail = async (itemId: string): Promise<PlaidItemDetail | null> => {
      try {
        return await apiClient<PlaidItemDetail>(`/plaid/items/${itemId}`);
      } catch (err) {
        toast.error(
          `The bank is connected, but its accounts could not be loaded${err instanceof Error && err.message ? ` (${err.message})` : ''}. Use Map on the connection to finish.`,
          { durationMs: 9000 },
        );
        refetch();
        return null;
      }
    };

    // If existing institution was detected, show the choice dialog
    if (result.isExisting && result.item) {
      const detail = await readDetail(result.item.id);
      if (!detail) return;
      setExistingInstitution({
        publicToken,
        metadata,
        item: result.item,
        accounts: detail.accounts || [],
        hiddenCount: detail.hiddenAccountCount || 0,
      });
      return;
    }

    // Privacy-safe duplicate warning: this account is already connected under
    // another tenant on the system. Warn (don't block) — connecting again
    // double-bills Plaid and duplicates the feed.
    if (result.connectedElsewhere) {
      toast.info(
        'One or more of these accounts is already connected elsewhere on this system. Connecting it again may double Plaid billing and duplicate imported transactions.',
        { durationMs: 9000 },
      );
    }

    if (result.item?.id) {
      const detail = await readDetail(result.item.id);
      if (!detail) return;
      setMappingData({ accounts: detail.accounts || [], hiddenAccountCount: detail.hiddenAccountCount || 0 });
    }
  }, [exchangeToken, toast, refetch]);

  if (legacyLoading || plaidLoading) return <LoadingSpinner className="py-12" />;
  // Both queries are surfaced independently so an admin can tell which
  // half of the page is broken — Plaid being down shouldn't hide legacy
  // CSV connections and vice versa.
  if (legacyError && plaidError) {
    return (
      <div className="bg-white rounded-lg border p-12 text-center">
        <p className="text-red-600 mb-4">Failed to load bank connections.</p>
        <Button variant="secondary" onClick={() => { refetchLegacy(); refetch(); }}>Retry</Button>
      </div>
    );
  }
  const legacyConnections = legacyData?.connections || [];
  // 'plaid'-provider connections are internal routing rows that back Plaid
  // accounts in the bank feed — they're surfaced under the Plaid section, not
  // as separate "File Import" cards.
  const fileImports = legacyConnections.filter((c) => c.provider !== 'plaid');
  const plaidItems = plaidData?.items || [];
  const needsAttention = plaidItems.filter((i) => ['login_required', 'pending_disconnect', 'error'].includes(i.itemStatus));

  return (
    <div>
      <ConfirmDialog
        open={!!resyncId}
        title="Re-import all transactions?"
        message="Resets the sync and re-fetches this bank's full available history from Plaid. Use this to recover transactions you deleted locally. Existing transactions are not duplicated. This can take a moment for accounts with long history."
        confirmLabel="Re-import all"
        onCancel={() => setResyncId(null)}
        onConfirm={() => {
          const id = resyncId;
          setResyncId(null);
          if (id) resyncItem.mutate(id, {
            onSuccess: (r) => toast.success(`Re-import complete — ${r.added} transaction${r.added === 1 ? '' : 's'} imported.`),
            onError: (e) => toast.error(e instanceof Error ? e.message : 'Re-import failed'),
          });
        }}
      />
      <ConfirmDialog
        open={!!unmapCompanyId}
        title="Disconnect this company?"
        message="Other companies using this connection are not affected. You can reconnect at any time."
        confirmLabel="Disconnect"
        variant="danger"
        onCancel={() => setUnmapCompanyId(null)}
        onConfirm={() => {
          if (unmapCompanyId) unmapCompany.mutate({ itemId: unmapCompanyId }, {
            onSuccess: () => toast.success('Company disconnected from this bank connection.'),
            onError: (e) => toast.error(e instanceof Error && e.message ? e.message : 'Could not disconnect the company.'),
          });
          setUnmapCompanyId(null);
        }}
      />
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Bank Connections</h1>
        <div className="flex gap-2">
          <PlaidLinkButton onSuccess={handlePlaidSuccess} />
          {invitesEnabled && (
            <Button size="sm" variant="secondary" onClick={() => setShowInvite(true)}>
              <Send className="h-4 w-4 mr-1" /> Invite client
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => setShowImport(true)}><Upload className="h-4 w-4 mr-1" /> Import File</Button>
        </div>
      </div>

      {needsAttention.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
          <div className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-600" />
            <p className="text-sm font-medium text-amber-800">{needsAttention.length} connection{needsAttention.length > 1 ? 's' : ''} need attention</p>
          </div>
          {needsAttention.map((item) => (
            <div key={item.id} className="mt-2 flex items-center justify-between gap-2">
              <span className="text-sm text-amber-700">{item.institutionName} — {item.errorMessage || item.itemStatus.replace(/_/g, ' ')}</span>
              <div className="flex items-center gap-2 shrink-0">
                {invitesEnabled && <SendRepairLinkButton itemId={item.id} />}
                <FixConnectionButton itemId={item.id} onRepaired={() => { toast.success('Connection repaired — syncing now.'); refetch(); }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {plaidItems.length > 0 && (
        <div className="space-y-3 mb-6">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Connected via Plaid</h2>
          {plaidItems.map((item) => {
            const myAccounts = (item.accounts || []).filter((a) => a.mapping);
            const unassigned = (item.accounts || []).filter((a) => !a.mapping);
            const isShared = (item.hiddenAccountCount || 0) > 0;

            return (
              <div key={item.id} className="bg-white rounded-lg border border-gray-200 shadow-sm p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <Landmark className="h-8 w-8 text-primary-600" />
                    <div>
                      <p className="font-medium text-gray-900 flex items-center gap-2">
                        {item.institutionName || 'Bank'}
                        {isShared && <span className="text-xs text-gray-400 flex items-center gap-0.5"><Share2 className="h-3 w-3" />Shared</span>}
                      </p>
                      <p className="text-xs text-gray-500">
                        {myAccounts.length} mapped{unassigned.length > 0 && ` · ${unassigned.length} unassigned`}
                        {(item.hiddenAccountCount ?? 0) > 0 && ` · ${item.hiddenAccountCount} in other companies`}
                        {' · '}Last sync: {item.lastSyncAt ? new Date(item.lastSyncAt).toLocaleString() : 'Never'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {statusBadge(item.itemStatus)}
                    {myAccounts.length > 0 && (
                      <Button variant="secondary" size="sm" onClick={() => navigate('/banking/feed')}>Review Feed</Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => syncItem.mutate(item.id, {
                      onSuccess: (r) => {
                        // A silent "nothing happened" is indistinguishable
                        // from a broken sync — always say what came back.
                        if (r.skipped) { toast.info('A sync just ran — give it a few seconds and try again.'); return; }
                        const parts = [`${r.added} new`, `${r.modified} updated`];
                        if (r.removed) parts.push(`${r.removed} removed`);
                        let msg = `Sync complete — ${parts.join(', ')}.`;
                        if (r.refreshRequested && r.added === 0 && r.modified === 0) {
                          msg += ' The bank was asked for fresh data — if transactions are still missing, sync again in a minute.';
                        }
                        if (r.skippedByStartDate) {
                          msg += ` ${r.skippedByStartDate} older transaction${r.skippedByStartDate === 1 ? ' was' : 's were'} skipped because ${r.skippedByStartDate === 1 ? 'it is' : 'they are'} dated before the account’s start date. To bring them in, move the start date earlier: click the pencil beside the account.`;
                        }
                        toast.success(msg);
                      },
                      onError: (e) => toast.error(e instanceof Error ? e.message : 'Sync failed'),
                    })} loading={syncItem.isPending} title="Sync new transactions"><RefreshCw className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="sm" onClick={() => setResyncId(item.id)} loading={resyncItem.isPending && resyncId === item.id} title="Re-import all transactions (reset sync)"><RotateCcw className="h-4 w-4" /></Button>
                    {unassigned.length > 0 && (
                      <Button variant="secondary" size="sm" onClick={() => setMappingData({
                        accounts: item.accounts ?? [],
                        hiddenAccountCount: item.hiddenAccountCount || 0,
                        // Only a connection that has synced before has skipped anything.
                        ...(item.lastSyncAt ? { hintItemId: item.id } : {}),
                      })}>Map</Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => setShowActivity(showActivity === item.id ? null : item.id)} title="Activity"><Clock className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="sm" onClick={() => setUnmapCompanyId(item.id)} title="Disconnect company">
                      <Unplug className="h-4 w-4 text-amber-500" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setFullDisconnect({ id: item.id, name: item.institutionName || 'Bank', accounts: item.accounts || [], hiddenCount: item.hiddenAccountCount || 0 })} title="Delete entire connection">
                      <Trash2 className="h-4 w-4 text-red-400" />
                    </Button>
                  </div>
                </div>

                {myAccounts.length > 0 && (
                  <div className="border-t border-gray-100 pt-2 space-y-1">
                    {myAccounts.map((acct) => (
                      <div key={acct.id} className="flex items-center justify-between text-sm py-1.5">
                        <div className="flex items-center gap-2">
                          <input type="checkbox" checked={acct.mapping?.isSyncEnabled !== false}
                            aria-label={`Import transactions for ${acct.name ?? 'this account'}`}
                            title="Untick to pause importing for this account"
                            disabled={toggleSync.isPending}
                            onChange={(e) => {
                              const enabled = e.target.checked;
                              toggleSync.mutate({ accountId: acct.id, enabled }, {
                                onSuccess: () => {
                                  refetch();
                                  if (enabled) setReplayHint({ itemId: item.id, reason: 'paused' });
                                  else toast.info(`Importing is paused for ${acct.name ?? 'this account'}. Transactions that arrive while it is paused are not imported.`);
                                },
                                onError: (err) => toast.error(err instanceof Error && err.message ? err.message : 'Could not change the setting for this account.'),
                              });
                            }}
                            className="rounded border-gray-300 text-primary-600 h-3.5 w-3.5" />
                          <span className="text-gray-700">{acct.name} {acct.mask && `(****${acct.mask})`}</span>
                          {acct.mapping?.syncStartDate && <span className="text-xs text-gray-400">from {acct.mapping.syncStartDate}</span>}
                        </div>
                        <div className="flex items-center gap-2">
                          {/* Which chart-of-accounts account this feeds. "Mapped"
                              on its own told nobody anything, and a bank wired
                              to a system account looked identical to a correct
                              one. */}
                          <span
                            className={`text-xs ${acct.mapping?.mappedAccountSystemTag ? 'text-amber-700' : 'text-gray-600'}`}
                            title={acct.mapping?.mappedAccountSystemTag
                              ? 'This is a system account, not a bank account. A bank feed almost certainly should not post here.'
                              : 'Chart of accounts account this feed posts into'}
                          >
                            {acct.mapping?.mappedAccountSystemTag && (
                              <AlertTriangle className="mr-1 inline h-3.5 w-3.5 align-text-bottom" />
                            )}
                            {acct.mapping?.mappedAccountName
                              ? `${acct.mapping.mappedAccountNumber ? `${acct.mapping.mappedAccountNumber} — ` : ''}${acct.mapping.mappedAccountName}`
                              : 'Mapped'}
                          </span>
                          <button onClick={() => setRemapAccount(acct)} className="text-gray-400 hover:text-primary-600" title="Change the mapped account"><Pencil className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {unassigned.length > 0 && (
                  <div className="border-t border-gray-100 pt-2 mt-1">
                    <p className="text-xs text-gray-400 mb-1">Unassigned:</p>
                    {unassigned.map((acct) => (
                      <div key={acct.id} className="flex items-center justify-between text-sm py-1 text-gray-500">
                        <span>{acct.name} {acct.mask && `(****${acct.mask})`} · {acct.accountSubtype}</span>
                        <span className="text-xs text-amber-600">Not mapped</span>
                      </div>
                    ))}
                  </div>
                )}

                {replayHint?.itemId === item.id && (
                  <div role="status" className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span>
                      {replayHint.reason === 'paused'
                        ? 'Transactions that arrived while this account was paused were not imported.'
                        : 'Transactions that arrived before this account was mapped were not imported.'}
                      {' '}Run Re-import all to fetch them. Nothing is duplicated.
                    </span>
                    <span className="flex items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => { setReplayHint(null); setResyncId(item.id); }}>Re-import all</Button>
                      <Button size="sm" variant="ghost" onClick={() => setReplayHint(null)}>Dismiss</Button>
                    </span>
                  </div>
                )}

                {showActivity === item.id && <ActivityLog itemId={item.id} />}
              </div>
            );
          })}
        </div>
      )}

      {fileImports.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">File Imports</h2>
          {fileImports.map((conn) => (
            <div key={conn.id} className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer"
              onClick={() => navigate('/banking/feed')}>
              <div className="flex items-center gap-3">
                <Landmark className="h-8 w-8 text-gray-400" />
                <div><p className="font-medium text-gray-900">{conn.accountName || conn.institutionName || 'Bank Account'}</p>
                  <p className="text-sm text-gray-500">{conn.provider === 'manual' ? 'File Import' : conn.provider}</p></div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); navigate('/banking/feed'); }}>Review Feed</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Partial-failure notice: one query failed, the other rendered.
          Surface the failure so an admin doesn't mistake a Plaid outage
          for "no connections". */}
      {plaidError && !legacyError && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          Plaid connections couldn't be loaded. File imports below are still shown.
          <button onClick={() => refetch()} className="ml-2 underline font-medium">Retry Plaid</button>
        </div>
      )}
      {legacyError && !plaidError && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          File-import connections couldn't be loaded. Plaid connections above are still shown.
          <button onClick={() => refetchLegacy()} className="ml-2 underline font-medium">Retry imports</button>
        </div>
      )}

      {plaidItems.length === 0 && legacyConnections.length === 0 && !plaidError && !legacyError && (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center text-gray-500">
          <Landmark className="h-12 w-12 mx-auto mb-4 text-gray-300" />
          <p className="mb-2">No bank connections yet.</p>
          <p className="text-sm">Connect your bank via Plaid or import a CSV/OFX file.</p>
        </div>
      )}

      {/* Invite history sits last: it grows with every send and resend, and
          the connections themselves are what staff come here to work. */}
      {invitesEnabled && <BankConnectInvitesCard />}

      {showImport && <BankImportModal onClose={() => setShowImport(false)} />}
      {showInvite && <InviteClientModal onClose={() => setShowInvite(false)} />}
      {mappingData && <PlaidMappingWizard accounts={mappingData.accounts} hiddenAccountCount={mappingData.hiddenAccountCount} onClose={() => setMappingData(null)} onComplete={() => {
        if (mappingData.hintItemId) setReplayHint({ itemId: mappingData.hintItemId, reason: 'unmapped' });
        setMappingData(null);
        refetch();
      }} />}
      {remapAccount && <RemapAccountModal account={remapAccount} onClose={() => setRemapAccount(null)} onSaved={() => { setRemapAccount(null); refetch(); }} />}
      {disconnectItem && <DisconnectDialog itemId={disconnectItem.id} institutionName={disconnectItem.name} onClose={() => setDisconnectItem(null)} onRemoved={() => { setDisconnectItem(null); refetch(); }} />}
      {fullDisconnect && (
        <FullDisconnectDialog
          itemId={fullDisconnect.id}
          institutionName={fullDisconnect.name}
          accounts={fullDisconnect.accounts}
          hiddenAccountCount={fullDisconnect.hiddenCount}
          onClose={() => setFullDisconnect(null)}
          onRemoved={() => { setFullDisconnect(null); refetch(); }}
        />
      )}
      {existingInstitution && (
        <ExistingInstitutionDialog
          institutionName={existingInstitution.metadata.institution?.name || 'Bank'}
          existingAccountCount={existingInstitution.accounts.length}
          hiddenAccountCount={existingInstitution.hiddenCount}
          onUseShared={() => {
            // Open mapping wizard for the existing item's unassigned accounts
            setMappingData({ accounts: existingInstitution.accounts, hiddenAccountCount: existingInstitution.hiddenCount });
            setExistingInstitution(null);
          }}
          onConnectSeparately={() => {
            // A Plaid public token is SINGLE USE and was already spent by the
            // exchange that produced this dialog, so replaying it here — which
            // is what this did — always failed. The only way to make a second,
            // independent connection is a fresh Link session.
            setExistingInstitution(null);
            toast.info(
              'To connect a different login at this bank, run Connect Bank again and sign in with that login.',
              { durationMs: 9000 },
            );
          }}
          onCancel={() => setExistingInstitution(null)}
        />
      )}

      {duplicateBlocked && (
        <ConfirmDialog
          open
          title="That account is already connected"
          message={duplicateBlocked}
          confirmLabel="OK"
          onConfirm={() => setDuplicateBlocked(null)}
          onCancel={() => setDuplicateBlocked(null)}
        />
      )}
    </div>
  );
}
