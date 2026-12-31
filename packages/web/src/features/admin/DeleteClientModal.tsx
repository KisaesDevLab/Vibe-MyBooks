// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Landmark } from 'lucide-react';
import type { ClientDeletionLogin, ClientDeletionPreview, ClientDeletionResult } from '@kis-books/shared';
import { apiClient } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { useToast } from '../../components/ui/Toaster';

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const who = (u: ClientDeletionLogin) => (u.displayName ? `${u.displayName} (${u.email})` : u.email);

/**
 * "Delete client completely" (super admin): what will be removed, who moves,
 * which bank logins stay connected and what stands in the way, then the
 * client's name typed to confirm. The server decides everything again when
 * the delete runs; this only shows its preview.
 */
export function DeleteClientModal({ tenantId, onClose, onDeleted }: {
  tenantId: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [typed, setTyped] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'tenant-deletion-preview', tenantId],
    queryFn: () => apiClient<ClientDeletionPreview>(`/admin/tenants/${tenantId}/deletion-preview`),
    // Always what is true now, never a list from an earlier visit.
    gcTime: 0,
    staleTime: 0,
  });

  const remove = useMutation({
    mutationFn: () => apiClient<ClientDeletionResult>(`/admin/tenants/${tenantId}`, {
      method: 'DELETE',
      body: JSON.stringify({ confirmName: typed }),
    }),
    onSuccess: (r) => {
      toast.success(`${r.tenantName} was deleted.`, r.bankLoginsKept > 0 ? {
        detail: `${plural(r.bankLoginsKept, 'bank login is', 'bank logins are')} still connected. Map the accounts to another client under Admin > Plaid Monitor.`,
      } : undefined);
      if (r.filesPending > 0 || r.filesLeftIn) {
        toast.error('Some files are still there.', {
          detail: [
            r.filesPending > 0 && `${plural(r.filesPending, 'file')} could not be removed yet. The server tries again every hour for 7 days.`,
            r.filesLeftIn && `Files in the client’s own ${r.filesLeftIn} may have to be deleted there by hand.`,
          ].filter(Boolean).join(' '),
          durationMs: 20_000,
        });
      }
      onDeleted();
      // Dropped, not refetched: a remembered list would show the deleted client for a moment.
      qc.removeQueries({ queryKey: ['admin', 'tenants'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'plaid-connections'] });
    },
  });

  const blocked = !data || data.blockers.length > 0;
  const nameMatches = !!data && typed.trim() === data.tenantName.trim();
  const stillOff = data?.loginsMoved.filter((u) => !u.isActive) ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div role="dialog" aria-modal="true" aria-labelledby="delete-client-title"
        className="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-6 w-6 text-red-600" />
          <h3 id="delete-client-title" className="text-lg font-semibold text-gray-900">Delete client completely?</h3>
        </div>

        {isLoading && (
          <div className="space-y-2 animate-pulse" role="status" aria-label="Checking what will be deleted">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-4 bg-gray-200 rounded" />)}
          </div>
        )}
        {isError && <ErrorMessage message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} />}

        {data && (
          <div className="text-sm text-gray-700 space-y-3">
            <p>
              This permanently deletes <strong>{data.tenantName}</strong> and everything in it:{' '}
              {plural(data.counts.companies, 'company', 'companies')}, {plural(data.counts.transactions, 'transaction')},{' '}
              {plural(data.counts.contacts, 'contact')}, {plural(data.counts.attachments, 'attachment')}, and all settings,
              reports, portal access and history. It cannot be undone.
            </p>

            {data.loginsDeleted.length > 0 && (
              <div>
                <p className="font-medium text-gray-900">Logins deleted (they have no other client)</p>
                <ul className="list-disc pl-5 text-gray-600">{data.loginsDeleted.map((u) => <li key={u.id}>{who(u)}</li>)}</ul>
              </div>
            )}
            {data.loginsMoved.length > 0 && (
              <div>
                <p className="font-medium text-gray-900">Logins kept and moved</p>
                <ul className="list-disc pl-5 text-gray-600">{data.loginsMoved.map((u) => <li key={u.id}>{who(u)} moves to {u.movesTo}</li>)}</ul>
                {stillOff.length > 0 && (
                  <p className="text-amber-700 mt-1">
                    Will not be able to sign in: {stillOff.map((u) => u.email).join(', ')}. Their login, or their access to that client, is switched off. If one of them still needs to sign in, turn both on under Admin &gt; Users.
                  </p>
                )}
              </div>
            )}
            {data.loginsKept.length > 0 && (
              <p>{plural(data.loginsKept.length, 'other person loses', 'other people lose')} access to this client and {data.loginsKept.length === 1 ? 'keeps' : 'keep'} the rest.</p>
            )}

            {data.bankLoginsKept.length > 0 && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-1">
                <p className="font-medium text-blue-900 flex items-center gap-1.5"><Landmark className="h-4 w-4" />Bank logins that stay connected</p>
                <ul className="list-disc pl-5 text-blue-900">
                  {data.bankLoginsKept.map((b) => (
                    <li key={b.id}>
                      {b.institutionName ?? 'Bank'}
                      {b.accounts.length > 0 && `: ${b.accounts.map((a) => `${a.name ?? 'Account'}${a.mask ? ` ··${a.mask}` : ''}`).join(', ')}`}
                      {b.sharedWithAnotherClient && ' (another client uses this login too)'}
                    </li>
                  ))}
                </ul>
                <p className="text-blue-800">
                  Map them to another client under Admin &gt; Plaid Monitor and choose a start date there. Plaid may keep charging for a login until you remove it.
                </p>
              </div>
            )}

            {data.taxEstimatesDeleted > 0 && (
              <p>
                {plural(data.taxEstimatesDeleted, 'saved tax estimate')} in the firm&rsquo;s tax estimator used this client&rsquo;s figures and{' '}
                {data.taxEstimatesDeleted === 1 ? 'is' : 'are'} deleted too. The taxpayers stay.
              </p>
            )}
            <p className="text-gray-500">
              Existing system backups still contain this client until they expire. The audit log keeps one entry with the client&rsquo;s name, who deleted it and when.
            </p>

            {data.blockers.length > 0 ? (
              <div role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-3 space-y-1">
                <p className="font-medium">Fix this first:</p>
                {data.blockers.map((b) => <p key={b.code}>{b.message}</p>)}
              </div>
            ) : (
              <div>
                <label htmlFor="delete-client-name" className="block font-medium mb-1">
                  To confirm, type <span className="font-mono font-bold text-red-700">{data.tenantName}</span> below:
                </label>
                <input id="delete-client-name" type="text" value={typed} autoFocus autoComplete="off" disabled={remove.isPending}
                  onChange={(e) => setTyped(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-red-500 focus:ring-1 focus:ring-red-500 focus:outline-none" />
              </div>
            )}
            {remove.isError && (
              <div role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-3">
                {remove.error instanceof Error ? remove.error.message : 'The client could not be deleted.'}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={remove.isPending}>Cancel</Button>
          <Button variant="danger" onClick={() => remove.mutate()} loading={remove.isPending} disabled={blocked || !nameMatches}>Delete forever</Button>
        </div>
      </div>
    </div>
  );
}
