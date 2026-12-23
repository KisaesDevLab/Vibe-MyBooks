// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Account, PlaidAccount } from '@kis-books/shared';
import { apiClient } from '../../api/client';
import { useAssignPlaidAccount } from '../../api/hooks/usePlaid';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { CheckCircle } from 'lucide-react';
import { isFeedableAccount } from './feedableAccounts';

import { formatMoney } from '../../utils/money';
interface Props {
  accounts: PlaidAccount[];
  hiddenAccountCount?: number;
  onClose: () => void;
  onComplete: () => void;
}

const QUICK_DATES = [
  { label: 'Jan 1', value: () => `${new Date().getFullYear()}-01-01` },
  { label: 'This month', value: () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; } },
  { label: 'All history', value: () => '' },
];

export function PlaidMappingWizard({ accounts, hiddenAccountCount = 0, onClose, onComplete }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [mappings, setMappings] = useState<Record<string, { coaAccountId: string; syncStartDate: string; skip: boolean }>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Accounts already mapped by this window (a later one may be refused), and
  // why each refused account was refused.
  const [done, setDone] = useState<Set<string>>(new Set());
  const [failures, setFailures] = useState<Record<string, string>>({});
  const assignAccount = useAssignPlaidAccount();

  // The server maps into the client the user is signed in to, never another
  // one, so this window names that client instead of offering a choice.
  const { data: authData } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiClient<{
      user?: { tenantId?: string };
      activeTenantId?: string;
      accessibleTenants?: Array<{ tenantId: string; tenantName: string }>;
    }>('/auth/me'),
  });
  const accessibleTenants = authData?.accessibleTenants || [];
  const hasMultipleCompanies = accessibleTenants.length > 1;
  const activeTenantId = authData?.activeTenantId ?? authData?.user?.tenantId;
  const currentClientName = accessibleTenants.find((t) => t.tenantId === activeTenantId)?.tenantName ?? '';

  // COA accounts for the current tenant
  const { data: coaData } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiClient<{ data: Account[] }>('/accounts?limit=500'),
  });
  const coaAccounts = (coaData?.data || []).filter((a) =>
    isFeedableAccount(a),
  );

  const unassigned = accounts.filter((a) => !a.mapping && !done.has(a.id));
  const assigned = accounts.filter((a) => a.mapping || done.has(a.id));

  const getMapping = (id: string) => mappings[id] || { coaAccountId: '', syncStartDate: QUICK_DATES[1]!.value(), skip: false };
  const setField = (id: string, field: keyof ReturnType<typeof getMapping>, value: string | boolean) => {
    setMappings((m) => ({ ...m, [id]: { ...getMapping(id), [field]: value } }));
  };

  // Each account is saved on its own: one refusal (wrong account type, an
  // account already linked) no longer leaves the button spinning forever with
  // the earlier accounts mapped. Refused accounts stay in the window with the
  // server's reason so they can be fixed and saved again.
  const handleSave = async () => {
    setSaving(true);
    const nextDone = new Set(done);
    const nextFailures: Record<string, string> = {};
    try {
      for (const acct of unassigned) {
        const m = getMapping(acct.id);
        if (m.skip || !m.coaAccountId) continue;
        try {
          await assignAccount.mutateAsync({
            accountId: acct.id,
            coaAccountId: m.coaAccountId,
            syncStartDate: m.syncStartDate || null,
          });
          nextDone.add(acct.id);
        } catch (err) {
          nextFailures[acct.id] = err instanceof Error && err.message ? err.message : 'This account could not be mapped.';
        }
      }
    } finally {
      setSaving(false);
    }
    setDone(nextDone);
    setFailures(nextFailures);
    if (Object.keys(nextFailures).length > 0) return;
    setSaved(true);
    setTimeout(onComplete, 1000);
  };
  const failedCount = Object.keys(failures).length;
  // Closing after a partial save still refreshes the page behind.
  const handleClose = () => (done.size > 0 ? onComplete() : onClose());

  const mappedCount = unassigned.filter((a) => !getMapping(a.id).skip && getMapping(a.id).coaAccountId).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-2xl max-h-[85vh] overflow-y-auto">
        {saved ? (
          <div className="text-center py-8">
            <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-gray-900">Accounts Mapped</h3>
            <p className="text-sm text-gray-500 mt-1">Sync will begin shortly.</p>
          </div>
        ) : (
          <>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">
              {step === 1 ? 'Step 1: Select Accounts' : 'Step 2: Map to Chart of Accounts'}
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              {step === 1 ? 'Choose which accounts to import.' : 'Assign each account to a COA entry and set a sync start date.'}
            </p>

            <p className="text-xs text-gray-600 mb-4">
              Accounts are mapped to {currentClientName || 'the client you are working in'}.
              {hasMultipleCompanies && ' Switch client to map the others.'}
            </p>

            {failedCount > 0 && (
              <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {failedCount} account{failedCount !== 1 ? 's were' : ' was'} not mapped. Fix {failedCount !== 1 ? 'them' : 'it'} below and save again.
                {done.size > 0 && ` ${done.size} other account${done.size !== 1 ? 's were' : ' was'} mapped.`}
              </p>
            )}

            {hiddenAccountCount > 0 && (
              <p className="text-xs text-gray-400 mb-4">{hiddenAccountCount} other account{hiddenAccountCount > 1 ? 's' : ''} assigned to other companies</p>
            )}

            {/* Already assigned */}
            {assigned.length > 0 && (
              <div className="mb-4">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Already Mapped</p>
                {assigned.map((a) => (
                  <div key={a.id} className="flex items-center justify-between py-1.5 text-sm text-gray-600">
                    <span>{a.name} {a.mask && `(****${a.mask})`}</span>
                    <span className="text-green-600 text-xs">Mapped</span>
                  </div>
                ))}
              </div>
            )}

            {/* Unassigned accounts */}
            {unassigned.length > 0 && (
              <div className="space-y-4">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Available Accounts</p>
                {unassigned.map((acct) => {
                  const m = getMapping(acct.id);
                  return (
                    <div key={acct.id} className="border border-gray-200 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="text-sm font-medium text-gray-900">{acct.name} {acct.mask && `(****${acct.mask})`}</p>
                          <p className="text-xs text-gray-500">{acct.accountType} · {acct.accountSubtype}
                            {acct.currentBalance && ` · Balance: ${formatMoney(parseFloat(acct.currentBalance))}`}
                          </p>
                        </div>
                        <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer">
                          <input type="checkbox" checked={m.skip} onChange={(e) => setField(acct.id, 'skip', e.target.checked)} className="rounded border-gray-300" />
                          Skip
                        </label>
                      </div>

                      {failures[acct.id] && (
                        <p role="alert" className="mb-2 text-xs text-red-700">Not mapped. {failures[acct.id]}</p>
                      )}

                      {!m.skip && (
                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Chart of Accounts</label>
                            <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                              value={m.coaAccountId} onChange={(e) => setField(acct.id, 'coaAccountId', e.target.value)}>
                              <option value="">Select account...</option>
                              {coaAccounts.map((a) => (
                                <option key={a.id} value={a.id}>{a.accountNumber ? `${a.accountNumber} - ` : ''}{a.name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Import transactions from</label>
                            <div className="flex items-center gap-2">
                              <input type="date" className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm flex-1"
                                value={m.syncStartDate} onChange={(e) => setField(acct.id, 'syncStartDate', e.target.value)} />
                              {QUICK_DATES.map((qd) => (
                                <button key={qd.label} type="button" onClick={() => setField(acct.id, 'syncStartDate', qd.value())}
                                  className="text-xs px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50">{qd.label}</button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {unassigned.length === 0 && assigned.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-8">No accounts available to map.</p>
            )}

            <div className="flex justify-end gap-3 mt-6">
              <Button variant="secondary" onClick={handleClose}>{done.size > 0 ? 'Close' : 'Cancel'}</Button>
              <Button onClick={handleSave} loading={saving} disabled={mappedCount === 0}>
                Save & Start Syncing ({mappedCount} account{mappedCount !== 1 ? 's' : ''})
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
