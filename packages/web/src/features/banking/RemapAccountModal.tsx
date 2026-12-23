// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Account, PlaidAccount } from '@kis-books/shared';
import { apiClient } from '../../api/client';
import { useMapPlaidAccount, useRemapPlaidAccount, useUnmapPlaidAccount, useUpdateSyncDate, usePlaidAccountSuggestions } from '../../api/hooks/usePlaid';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toaster';
import { AlertTriangle } from 'lucide-react';
import { isFeedableAccount } from './feedableAccounts';

// The list endpoint enriches each account with the current mapping and a
// computed "is mapped" flag. Narrow at the use site.
type RemapAccount = PlaidAccount & { mappedAccountId?: string | null; isMapped?: boolean };

interface Suggestion {
  coaAccountId: string;
  coaAccountNumber?: string | null;
  coaAccountName: string;
  confidence: string;
}

interface Props {
  account: RemapAccount;
  onClose: () => void;
  onSaved: () => void;
}

export function RemapAccountModal({ account, onClose, onSaved }: Props) {
  // The connections list carries the mapping nested under `mapping`; the
  // older flat field is still read for callers that send it.
  const currentCoaId = account.mappedAccountId || account.mapping?.mappedAccountId || '';
  const isMapped = account.isMapped ?? !!currentCoaId;
  const currentStartDate = account.mapping?.syncStartDate || '';
  const [selectedCoaId, setSelectedCoaId] = useState(currentCoaId);
  const [startDate, setStartDate] = useState(currentStartDate);
  const [saveError, setSaveError] = useState<string | null>(null);
  const mapAccount = useMapPlaidAccount();
  const remapAccount = useRemapPlaidAccount();
  const unmapAccount = useUnmapPlaidAccount();
  const updateSyncDate = useUpdateSyncDate();
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const { data: suggestionsData } = usePlaidAccountSuggestions(account.id);

  const { data: coaData } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiClient<{ data: Account[] }>('/accounts?limit=500'),
  });
  const coaAccounts = coaData?.data || [];
  const suggestions = suggestionsData?.suggestions || [];

  const handleSave = async () => {
    setSaveError(null);
    try {
      if (selectedCoaId && currentCoaId && selectedCoaId !== currentCoaId) {
        // Already mapped and pointed somewhere else: the change-account
        // route. (Assign refuses an account that is already mapped, with a
        // message that points back to this window.)
        await remapAccount.mutateAsync({ accountId: account.id, coaAccountId: selectedCoaId });
      } else if (selectedCoaId && !currentCoaId) {
        await mapAccount.mutateAsync({ accountId: account.id, coaAccountId: selectedCoaId, syncStartDate: startDate || null });
      } else if (!selectedCoaId && currentCoaId) {
        // Unmap via the dedicated endpoint (POST .../unmap). This branch
        // previously PUT to a route that doesn't exist, so "Not mapped
        // (stop importing)" 404ed silently and the modal never closed.
        await unmapAccount.mutateAsync(account.id);
      }
      // The start date of a mapping that stays: an earlier date makes the
      // server fetch the older transactions straight away.
      if (selectedCoaId && currentCoaId && startDate && startDate !== currentStartDate) {
        await updateSyncDate.mutateAsync({ accountId: account.id, syncStartDate: startDate });
        toast.success(currentStartDate && startDate < currentStartDate
          ? 'Start date moved earlier. The older transactions are being fetched; nothing is duplicated.'
          : 'Start date saved.');
      }
      // Already unmapped + "Not mapped" selected → nothing to do, just close.
      onSaved();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save mapping');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          Remap: {account.name} {account.mask && `(****${account.mask})`}
        </h3>
        <p className="text-xs text-gray-500 mb-4">{account.accountType} · {account.accountSubtype}</p>

        {isMapped && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 mb-4">
            <AlertTriangle className="h-3.5 w-3.5 inline mr-1" />
            Changing the mapping affects where future transactions are imported. Existing transactions in the bank feed will not be moved.
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Map to Account</label>
            <select
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              value={selectedCoaId}
              onChange={(e) => setSelectedCoaId(e.target.value)}
            >
              <option value="">Not mapped (stop importing)</option>
              {suggestions.length > 0 && (
                <optgroup label="Suggested">
                  {(suggestions as Suggestion[]).map((s) => (
                    <option key={s.coaAccountId} value={s.coaAccountId}>
                      {s.coaAccountNumber ? `${s.coaAccountNumber} - ` : ''}{s.coaAccountName} ({s.confidence})
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="All Accounts">
                {coaAccounts
                  .filter(isFeedableAccount)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.accountNumber ? `${a.accountNumber} - ` : ''}{a.name}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>
          {selectedCoaId && (
            <div>
              <label htmlFor="remap-sync-from" className="block text-sm font-medium text-gray-700 mb-1">Import transactions from</label>
              <input
                id="remap-sync-from"
                type="date"
                max={today}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <p className="mt-1 text-xs text-gray-500">
                {currentStartDate
                  ? 'Transactions dated before this are skipped. Moving the date earlier fetches the older transactions now; nothing is duplicated.'
                  : 'No start date is set: all available history is imported.'}
              </p>
            </div>
          )}
        </div>

        {saveError && <p className="text-sm text-red-600 mt-2">{saveError}</p>}

        <div className="flex justify-end gap-3 mt-6">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} loading={mapAccount.isPending || remapAccount.isPending || unmapAccount.isPending || updateSyncDate.isPending}>Save Mapping</Button>
        </div>
      </div>
    </div>
  );
}
