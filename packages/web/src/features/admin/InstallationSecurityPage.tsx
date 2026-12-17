// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, getAccessToken } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { RecoveryReadinessPanel, printRecoverySheet, useRecoveryReadiness } from './RecoveryReadinessPanel';
import { ShieldCheck, AlertTriangle, CheckCircle, KeyRound, RefreshCw, Trash2, Download } from 'lucide-react';

interface SecurityStatus {
  sentinelExists: boolean;
  sentinelHeader: {
    installationId: string;
    hostId: string;
    createdAt: string;
    adminEmail: string;
    appVersion: string;
  } | null;
  recoveryFileExists: boolean;
  recoveryFileStale: boolean;
  staleFields: string[];
  dbInstallationId: string | null;
  // Cross-host restores park the SOURCE install's recovery file so the
  // operator can recover credential encryption with their original key.
  sourceRecoveryFileExists: boolean;
}

interface CredentialRecoveryReport {
  perTable: Record<string, { reencrypted: number; alreadyCurrent: number; unreadable: number }>;
  totals: { reencrypted: number; alreadyCurrent: number; unreadable: number };
  sourceKeyOrigin: string;
}

interface RegenerateResponse {
  success: boolean;
  recoveryKey: string;
  message: string;
}

/**
 * Super-admin page for inspecting and rotating installation integrity state.
 * Lives at /admin/security and is mounted alongside the other admin pages.
 * Every destructive action requires the caller's current password — stale
 * session tokens must not be sufficient to rotate the installation ID.
 */
export function InstallationSecurityPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<SecurityStatus>({
    queryKey: ['admin', 'security-status'],
    queryFn: () => apiClient<SecurityStatus>('/admin/security/status'),
  });

  const readiness = useRecoveryReadiness();

  // Shared state for each action's password prompt. Only one modal active
  // at a time, so we can reuse one piece of state across all four flows.
  const [actionInFlight, setActionInFlight] = useState<null | 'regen' | 'rotate' | 'delete' | 'refresh'>(null);
  const [password, setPassword] = useState('');
  const [refreshRecoveryKey, setRefreshRecoveryKey] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [newRecoveryKey, setNewRecoveryKey] = useState<string | null>(null);
  const [refreshSuccess, setRefreshSuccess] = useState<string | null>(null);

  // Disaster-recovery bundle state.
  const [drPass, setDrPass] = useState('');
  const [drBusy, setDrBusy] = useState(false);
  const [drError, setDrError] = useState<string | null>(null);

  async function downloadDrBundle() {
    setDrError(null);
    if (drPass.length < 12) { setDrError('Passphrase must be at least 12 characters.'); return; }
    setDrBusy(true);
    try {
      const token = getAccessToken();
      const res = await fetch(`${import.meta.env.BASE_URL}api/v1/backup/system/download`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token || ''}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase: drPass }),
      });
      if (!res.ok) {
        let msg = 'Could not create the DR bundle';
        try { const j = await res.json(); msg = j?.error?.message || msg; } catch { /* non-JSON error body */ }
        throw new Error(msg);
      }
      const contentType = res.headers.get('Content-Type') || '';
      if (contentType.includes('application/json')) {
        // Multi-part bundle: the server answered with the part list instead
        // of a stream. Download each part sequentially — every file must be
        // kept together; restore needs the complete set.
        const info = (await res.json()) as { parts: Array<{ fileName: string; size: number }> };
        for (const part of info.parts) {
          const pRes = await fetch(
            `${import.meta.env.BASE_URL}api/v1/backup/system/parts/${encodeURIComponent(part.fileName)}`,
            { headers: { Authorization: `Bearer ${token || ''}` } },
          );
          if (!pRes.ok) throw new Error(`Failed to download ${part.fileName}`);
          const blob = await pRes.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url; a.download = part.fileName; a.click();
          URL.revokeObjectURL(url);
        }
      } else {
        const disp = res.headers.get('Content-Disposition') || '';
        const fileName = disp.match(/filename="?([^"]+)"?/)?.[1] || 'vibe-mybooks-dr-bundle.vmx';
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = fileName; a.click();
        URL.revokeObjectURL(url);
      }
      setDrPass('');
    } catch (e) {
      setDrError((e as Error).message);
    } finally {
      setDrBusy(false);
    }
  }

  // Credential-encryption recovery state. After a cross-host restore the
  // stored integration credentials are still ciphered under the OLD server's
  // key; this flow re-encrypts them under this server's key. The source key
  // arrives either via the operator's original recovery key (decrypting the
  // parked source recovery file) or as a directly pasted encryption key.
  const [credMode, setCredMode] = useState<'recoveryKey' | 'sourceKey'>('recoveryKey');
  const [credKey, setCredKey] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [credBusy, setCredBusy] = useState(false);
  const [credError, setCredError] = useState<string | null>(null);
  const [credReport, setCredReport] = useState<CredentialRecoveryReport | null>(null);

  async function runCredentialRecovery(mode: 'recoveryKey' | 'sourceKey') {
    setCredError(null);
    setCredReport(null);
    setCredBusy(true);
    try {
      const body: Record<string, string> = { password: credPassword };
      if (mode === 'recoveryKey') body['recoveryKey'] = credKey.trim();
      else body['sourceKey'] = credKey.trim();
      const report = await apiClient<CredentialRecoveryReport>(
        '/admin/security/credential-encryption/recover',
        { method: 'POST', body: JSON.stringify(body) },
      );
      setCredReport(report);
      setCredKey('');
      setCredPassword('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'security-status'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'recovery-readiness'] });
    } catch (err) {
      // 400s carry a user-actionable message (wrong key, no source file,
      // v1 file without a credential key) — show it verbatim.
      setCredError((err as Error).message);
    } finally {
      setCredBusy(false);
    }
  }

  // Test recovery key state
  const [testKey, setTestKey] = useState('');
  const [testResult, setTestResult] = useState<null | { valid: true; createdAt?: string; corrected?: boolean } | { valid: false; message: string }>(null);

  const reset = () => {
    setActionInFlight(null);
    setPassword('');
    setRefreshRecoveryKey('');
    setActionError(null);
  };

  async function runRefresh() {
    setActionError(null);
    try {
      const res = await apiClient<{ success: boolean; message: string }>(
        '/admin/security/recovery-file/refresh',
        {
          method: 'POST',
          body: JSON.stringify({ password, recoveryKey: refreshRecoveryKey }),
        },
      );
      setRefreshSuccess(res.message);
      reset();
      queryClient.invalidateQueries({ queryKey: ['admin', 'security-status'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'recovery-readiness'] });
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function runRegenerate() {
    setActionError(null);
    try {
      const res = await apiClient<RegenerateResponse>('/admin/security/recovery-key/regenerate', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      setNewRecoveryKey(res.recoveryKey);
      reset();
      queryClient.invalidateQueries({ queryKey: ['admin', 'security-status'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'recovery-readiness'] });
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function runRotate() {
    setActionError(null);
    try {
      const res = await apiClient<RegenerateResponse>('/admin/security/installation-id/rotate', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      setNewRecoveryKey(res.recoveryKey);
      reset();
      queryClient.invalidateQueries({ queryKey: ['admin', 'security-status'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'recovery-readiness'] });
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function runDelete() {
    setActionError(null);
    try {
      await apiClient('/admin/security/recovery-key', {
        method: 'DELETE',
        body: JSON.stringify({ password }),
      });
      reset();
      queryClient.invalidateQueries({ queryKey: ['admin', 'security-status'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'recovery-readiness'] });
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  async function runTest() {
    setTestResult(null);
    try {
      const res = await apiClient<{ valid: boolean; createdAt?: string; corrected?: boolean }>(
        '/admin/security/recovery-key/test',
        {
          method: 'POST',
          body: JSON.stringify({ recoveryKey: testKey }),
        },
      );
      if (res.valid) {
        setTestResult({ valid: true, createdAt: res.createdAt, corrected: res.corrected });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'recovery-readiness'] });
      } else {
        setTestResult({ valid: false, message: 'Key rejected' });
      }
    } catch (err) {
      setTestResult({ valid: false, message: (err as Error).message });
    }
  }

  if (isLoading) return <LoadingSpinner />;
  if (!data) return <p>Failed to load security status.</p>;

  // The "Original recovery key" mode only works when the restore parked the
  // source server's recovery file; without it the pasted-key mode is the
  // only option, regardless of which toggle state is remembered.
  const effectiveCredMode = data.sourceRecoveryFileExists ? credMode : 'sourceKey';
  const credReportRows = credReport
    ? Object.entries(credReport.perTable).filter(([, v]) => v.reencrypted > 0 || v.unreadable > 0)
    : [];

  return (
    <div data-share-block className="max-w-3xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-blue-600" /> Installation Security
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Inspect and rotate the sentinel and recovery key for this installation.
        </p>
      </div>

      <RecoveryReadinessPanel />

      {/* Status panel */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3">
        <h2 className="text-lg font-semibold">Current state</h2>
        <dl className="text-sm grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 font-mono">
          <dt className="text-gray-500">Sentinel file:</dt>
          <dd>
            {data.sentinelExists ? (
              <span className="inline-flex items-center gap-1 text-green-700">
                <CheckCircle className="h-4 w-4" /> present
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-red-700">
                <AlertTriangle className="h-4 w-4" /> missing
              </span>
            )}
          </dd>
          <dt className="text-gray-500">Recovery file:</dt>
          <dd>
            {data.recoveryFileExists ? (
              <span className="inline-flex items-center gap-1 text-green-700">
                <CheckCircle className="h-4 w-4" /> present
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700">
                <AlertTriangle className="h-4 w-4" /> missing
              </span>
            )}
          </dd>
          {data.sentinelHeader && (
            <>
              <dt className="text-gray-500">Installation ID:</dt>
              <dd>{data.sentinelHeader.installationId}</dd>
              <dt className="text-gray-500">Host ID:</dt>
              <dd>{data.sentinelHeader.hostId}</dd>
              <dt className="text-gray-500">Set up on:</dt>
              <dd>{new Date(data.sentinelHeader.createdAt).toLocaleString()}</dd>
              <dt className="text-gray-500">Set up by:</dt>
              <dd>{data.sentinelHeader.adminEmail}</dd>
              <dt className="text-gray-500">App version at setup:</dt>
              <dd>{data.sentinelHeader.appVersion}</dd>
            </>
          )}
          <dt className="text-gray-500">DB installation_id:</dt>
          <dd>{data.dbInstallationId ?? '—'}</dd>
        </dl>

        {data.recoveryFileStale && data.staleFields.length > 0 && (
          <div className="rounded-md bg-red-50 border border-red-300 p-3 space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600 flex-shrink-0" />
              <div>
                <p className="font-semibold text-red-900 text-sm">Recovery file is stale</p>
                <p className="text-sm text-red-800">
                  The sentinel's stored hash for {data.staleFields.join(', ')} no longer matches
                  the live environment. Someone rotated these values without updating the
                  recovery file — if you lose <code>/data/config/.env</code> now, the recovery
                  file will reconstruct an outdated copy.
                </p>
              </div>
            </div>
            <Button variant="secondary" onClick={() => setActionInFlight('refresh')}>
              Refresh recovery file
            </Button>
          </div>
        )}

        {refreshSuccess && (
          <div className="rounded-md bg-green-50 border border-green-300 p-3">
            <p className="text-sm text-green-800 flex items-center gap-2">
              <CheckCircle className="h-4 w-4" /> {refreshSuccess}
            </p>
          </div>
        )}
      </section>

      {/* New recovery key display */}
      {newRecoveryKey && (
        <section className="rounded-lg border-2 border-amber-400 bg-amber-50 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <KeyRound className="h-6 w-6 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-amber-900">New recovery key — save this now</h3>
              <p className="text-sm text-amber-800">
                The previous recovery key stopped working the moment this key was generated. This
                is the only copy — it will not be shown again.
              </p>
            </div>
          </div>
          <div className="bg-white border border-amber-300 rounded p-4 font-mono text-xl text-center tracking-wider select-all break-all">
            {newRecoveryKey}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => navigator.clipboard.writeText(newRecoveryKey)}>
              Copy to clipboard
            </Button>
            {readiness.data?.sheet && (
              <Button variant="secondary" onClick={() => printRecoverySheet(readiness.data.sheet, newRecoveryKey)}>
                Print recovery sheet with this key
              </Button>
            )}
            <Button variant="secondary" onClick={() => setNewRecoveryKey(null)}>
              I have saved it
            </Button>
          </div>
        </section>
      )}

      {/* Actions */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-4">
        <h2 className="text-lg font-semibold">Actions</h2>

        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold flex items-center gap-1"><RefreshCw className="h-4 w-4" /> Generate new recovery key</h3>
              <p className="text-sm text-gray-600">
                Rewrites <code>/data/.env.recovery</code>. Old key stops working.
              </p>
            </div>
            <Button onClick={() => setActionInFlight('regen')}>Generate new</Button>
          </div>

          <div className="flex items-start justify-between gap-3 pt-3 border-t border-gray-100">
            <div>
              <h3 className="font-semibold flex items-center gap-1"><KeyRound className="h-4 w-4" /> Rotate installation ID</h3>
              <p className="text-sm text-gray-600">
                Generates a new UUID and regenerates both sentinel and recovery file. Use after a
                suspected compromise or on a compliance schedule.
              </p>
            </div>
            <Button variant="secondary" onClick={() => setActionInFlight('rotate')}>Rotate</Button>
          </div>

          <div className="flex items-start justify-between gap-3 pt-3 border-t border-gray-100">
            <div>
              <h3 className="font-semibold flex items-center gap-1 text-red-700"><Trash2 className="h-4 w-4" /> Delete recovery file</h3>
              <p className="text-sm text-gray-600">
                Removes <code>/data/.env.recovery</code>. Use if you manage your env separately and
                consider the recovery file a liability. Recovery capability is permanently lost
                until you generate a new key.
              </p>
            </div>
            <Button variant="secondary" onClick={() => setActionInFlight('delete')}>Delete</Button>
          </div>
        </div>
      </section>

      {/* Test recovery key */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3">
        <h2 className="text-lg font-semibold">Test a recovery key</h2>
        <p className="text-sm text-gray-600">
          Verify a recovery key is still correct without revealing the decrypted values. Use this
          to confirm the paper copy you're keeping actually works.
        </p>
        <Input
          placeholder="RKVMB-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
          value={testKey}
          onChange={(e) => setTestKey(e.target.value)}
          className="font-mono"
        />
        <Button variant="secondary" onClick={runTest} disabled={!testKey}>
          Test key
        </Button>
        {testResult && 'valid' in testResult && testResult.valid ? (
          <p className="text-sm text-green-700 flex items-center gap-1">
            <CheckCircle className="h-4 w-4" /> Key is valid
            {testResult.createdAt && ` — file created ${new Date(testResult.createdAt).toLocaleString()}`}
            {testResult.corrected && '. The recovery file held outdated or wrong values and has been corrected. Your recovery key stays the same. Make a new full backup now: older backups still contain the wrong file.'}
          </p>
        ) : testResult ? (
          <p className="text-sm text-red-700 flex items-center gap-1">
            <AlertTriangle className="h-4 w-4" /> Key rejected
            {'message' in testResult ? ` — ${testResult.message}` : ''}
          </p>
        ) : null}
      </section>

      {/* Credential encryption recovery */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3">
        <h2 className="text-lg font-semibold flex items-center gap-1">
          <KeyRound className="h-4 w-4" /> Credential encryption
        </h2>
        <p className="text-sm text-gray-600">
          After a restore from another server, stored integration credentials (Plaid, SMS, AI keys,
          storage tokens) may still be encrypted under the old server&apos;s key. Provide that key
          here to re-encrypt them under this server&apos;s key. Nothing is modified unless the key
          checks out.
        </p>

        {data.sourceRecoveryFileExists && (
          <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-sm" role="radiogroup" aria-label="Source key input mode">
            <button
              type="button"
              role="radio"
              aria-checked={effectiveCredMode === 'recoveryKey'}
              onClick={() => { setCredMode('recoveryKey'); setCredKey(''); setCredError(null); }}
              className={`px-3 py-1.5 ${effectiveCredMode === 'recoveryKey' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
            >
              Original recovery key
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={effectiveCredMode === 'sourceKey'}
              onClick={() => { setCredMode('sourceKey'); setCredKey(''); setCredError(null); }}
              className={`px-3 py-1.5 border-l border-gray-300 ${effectiveCredMode === 'sourceKey' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
            >
              Source encryption key
            </button>
          </div>
        )}

        {effectiveCredMode === 'recoveryKey' ? (
          <>
            <p className="text-sm text-gray-600">
              Enter the recovery key from the <strong>original</strong> server. The restore brought
              its recovery file along, so that key can unlock the old credential-encryption key.
            </p>
            <Input
              placeholder="RKVMB-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
              value={credKey}
              onChange={(e) => { setCredKey(e.target.value); setCredError(null); }}
              className="font-mono"
            />
          </>
        ) : (
          <>
            <p className="text-sm text-gray-600">
              Paste the old server&apos;s <code>PLAID_ENCRYPTION_KEY</code> value (from its{' '}
              <code>/data/config/.env</code>).
            </p>
            <Input
              placeholder="Old server's PLAID_ENCRYPTION_KEY"
              value={credKey}
              onChange={(e) => { setCredKey(e.target.value); setCredError(null); }}
              className="font-mono"
            />
          </>
        )}
        <Input
          type="password"
          placeholder="Current password"
          value={credPassword}
          onChange={(e) => { setCredPassword(e.target.value); setCredError(null); }}
        />
        {credError && <p className="text-sm text-red-700">{credError}</p>}
        <Button
          onClick={() => runCredentialRecovery(effectiveCredMode)}
          disabled={credBusy || !credKey.trim() || !credPassword}
          loading={credBusy}
        >
          Recover credentials
        </Button>

        {credReport && (
          <div className="rounded-md bg-green-50 border border-green-300 p-3 space-y-2">
            <p className="text-sm text-green-800 flex items-center gap-2">
              <CheckCircle className="h-4 w-4 flex-shrink-0" />
              Re-encrypted {credReport.totals.reencrypted} credential
              {credReport.totals.reencrypted === 1 ? '' : 's'}
              {credReport.totals.alreadyCurrent > 0 && ` — ${credReport.totals.alreadyCurrent} already current`}
              {credReport.totals.unreadable > 0 && ` — ${credReport.totals.unreadable} unreadable`}
            </p>
            {credReportRows.length > 0 && (
              <ul className="text-xs font-mono text-gray-700 space-y-0.5">
                {credReportRows.map(([table, counts]) => (
                  <li key={table}>
                    {table}: {counts.reencrypted} re-encrypted
                    {counts.unreadable > 0 ? `, ${counts.unreadable} unreadable` : ''}
                  </li>
                ))}
              </ul>
            )}
            {credReport.totals.unreadable > 0 && (
              <p className="text-xs text-amber-700 flex items-start gap-1">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                Unreadable entries could not be decrypted with either key — re-enter those
                credentials in their integration settings.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Disaster-recovery bundle */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3">
        <h2 className="text-lg font-semibold flex items-center gap-1"><Download className="h-4 w-4" /> Disaster-recovery bundle</h2>
        <p className="text-sm text-gray-600">
          Download one encrypted <code>.vmx</code> file (several when it is large) with everything needed to rebuild this
          installation on a new server: all tenants, users, and config <strong>plus the sentinel and
          recovery files shown above</strong>. Keep a copy off this machine. You&apos;ll need this
          passphrase to restore it, so store it separately.
        </p>
        <Input
          type="password"
          placeholder="Bundle passphrase (min 12 characters)"
          value={drPass}
          onChange={(e) => { setDrPass(e.target.value); setDrError(null); }}
        />
        {drError && <p className="text-sm text-red-700">{drError}</p>}
        <Button onClick={downloadDrBundle} disabled={drBusy || drPass.length < 12} loading={drBusy}>
          <Download className="h-4 w-4 mr-1" /> Download DR bundle
        </Button>
        <p className="text-xs text-amber-700 flex items-start gap-1">
          <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          This bundle contains every secret and all client data — treat it like a master key and store it encrypted at rest.
        </p>
      </section>

      {/* Password modal */}
      {actionInFlight && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-semibold">
              {actionInFlight === 'refresh' ? 'Refresh recovery file' : 'Confirm with your password'}
            </h3>
            <p className="text-sm text-gray-600">
              {actionInFlight === 'regen' && 'This will invalidate the current recovery key.'}
              {actionInFlight === 'rotate' && 'This will generate a new installation ID and rewrite the sentinel and recovery file.'}
              {actionInFlight === 'delete' && 'This will delete the recovery file. You will lose recovery capability until a new key is generated.'}
              {actionInFlight === 'refresh' && 'Re-encrypts /data/.env.recovery with the current environment values while keeping your existing recovery key.'}
            </p>
            <Input
              type="password"
              placeholder="Current password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            {actionInFlight === 'refresh' && (
              <Input
                type="text"
                placeholder="Current recovery key (RKVMB-XXXXX-…)"
                value={refreshRecoveryKey}
                onChange={(e) => setRefreshRecoveryKey(e.target.value)}
                className="font-mono"
              />
            )}
            {actionError && <p className="text-sm text-red-700">{actionError}</p>}
            <div className="flex gap-2 justify-end">
              <Button variant="secondary" onClick={reset}>Cancel</Button>
              <Button
                onClick={() => {
                  if (actionInFlight === 'regen') runRegenerate();
                  else if (actionInFlight === 'rotate') runRotate();
                  else if (actionInFlight === 'delete') runDelete();
                  else if (actionInFlight === 'refresh') runRefresh();
                }}
                disabled={!password || (actionInFlight === 'refresh' && !refreshRecoveryKey)}
              >
                Confirm
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
