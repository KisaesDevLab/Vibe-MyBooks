// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle, LifeBuoy, Printer, XCircle } from 'lucide-react';
import { apiClient } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

interface ReadinessItem { id: string; status: 'ok' | 'warning' | 'error'; message: string }
export interface RecoveryReadiness {
  ready: boolean;
  items: ReadinessItem[];
  sheet: {
    address: string | null; version: string | null; installationId: string | null;
    storage: { provider: string; endpoint: string | null; bucket: string | null; region: string | null; prefix: string | null; keyId: string | null } | null;
  };
}
interface PracticeResult {
  ok: boolean; source: 'offsite' | 'local'; backup: string; backupAt: string; finishedAt: string;
  rows: number; companies: number; users: number; transactions: number;
  live: { companies: number; users: number; transactions: number };
  documents: { inBackup: number; damaged: number; missing: number };
  recoveryKey: 'works' | 'not_tested' | 'failed'; problems: string[];
}
interface PracticeStatus { running: boolean; step: string | null; error: string | null; last: PracticeResult | null }

export function useRecoveryReadiness() {
  return useQuery({ queryKey: ['admin', 'recovery-readiness'], queryFn: () => apiClient<RecoveryReadiness>('/admin/recovery/readiness') });
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The page to keep outside the office. Secrets are lines to write on, except a key that was just created. */
export function recoverySheetHtml(sheet: RecoveryReadiness['sheet'], recoveryKey: string | null, today: string): string {
  const row = (label: string, value: string | null | undefined) =>
    `<tr><th>${esc(label)}</th><td>${value ? esc(value) : '<span class="line"></span>'}</td></tr>`;
  const s = sheet.storage;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Vibe MyBooks recovery sheet</title><style>
body{font:14px/1.5 system-ui,sans-serif;max-width:44em;margin:2em auto;padding:0 1em;color:#111}h1{font-size:1.5em;margin:0}h2{font-size:1.1em;margin:1.4em 0 .4em}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:.45em .6em;text-align:left;vertical-align:bottom}th{width:38%;font-weight:600}td{font-family:ui-monospace,monospace;word-break:break-all}
.line{display:block;height:1.6em}li{margin:.25em 0}</style></head><body>
<h1>Vibe MyBooks recovery sheet</h1><p>Printed ${esc(today)}. With this sheet and the off-site storage, everything can be rebuilt on a new server. Keep it where a fire or theft at the office cannot reach it, and treat it like cash.</p>
<h2>Write these down by hand</h2><table>
${row('Recovery key', recoveryKey)}${row('Backup passphrase', null)}${s ? row('Storage application key / secret', null) : ''}</table>
<h2>Where the backups are</h2><table>
${s ? row('Storage', s.provider) + row('Endpoint', s.endpoint) + row('Bucket or folder', s.bucket) + (s.region ? row('Region', s.region) : '') + row('Prefix', s.prefix) + row('Key ID', s.keyId) : row('Storage (none is set up)', null)}
</table><h2>This installation</h2><table>${row('Address', sheet.address)}${row('Version', sheet.version)}${row('Installation ID', sheet.installationId)}</table>
<h2>To rebuild on a new server</h2><ol><li>Install Vibe MyBooks, this version or a newer one, and open its address.</li><li>In the setup wizard choose <b>Restore from backup</b>, then the storage named above.</li>
<li>Enter the bucket, endpoint, key ID and application key, and list the backups.</li><li>Pick the newest backup marked <b>Full system</b>.</li><li>Enter the backup passphrase and the recovery key, and start.</li>
<li>Read the report. Put back the .env settings it lists, save the new recovery key, and sign in with your usual password.</li></ol></body></html>`;
}

export function printRecoverySheet(sheet: RecoveryReadiness['sheet'], recoveryKey: string | null): void {
  const win = window.open('', '_blank', 'width=800,height=900');
  if (!win) return;
  win.document.write(recoverySheetHtml(sheet, recoveryKey, new Date().toLocaleDateString()));
  win.document.close();
  win.focus();
  win.print();
}

const ICON = {
  ok: <CheckCircle className="h-4 w-4 mt-0.5 shrink-0 text-green-600" aria-label="OK" />,
  warning: <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" aria-label="Warning" />,
  error: <XCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-label="Problem" />,
};

function PracticeOutcome({ r }: { r: PracticeResult }) {
  const n = (x: number) => x.toLocaleString();
  return (
    <div className={`rounded-md border p-3 text-sm space-y-2 ${r.ok ? 'bg-green-50 border-green-300' : 'bg-red-50 border-red-300'}`}>
      <p className="font-semibold">
        {r.ok ? 'The backup restores completely' : 'The practice restore found problems'} ({new Date(r.finishedAt).toLocaleString()})
      </p>
      <p>
        {r.backup}, made {new Date(r.backupAt).toLocaleString()}, {r.source === 'offsite' ? 'downloaded from the off-site storage' : 'from this server'}.{' '}
        {n(r.rows)} records and {n(r.documents.inBackup)} documents were read back.
      </p>
      <table className="text-left">
        <thead><tr><th className="pr-6 font-medium"></th><th className="pr-6 font-medium">In the backup</th><th className="font-medium">In the books then</th></tr></thead>
        <tbody>
          {(['companies', 'users', 'transactions'] as const).map((k) => (
            <tr key={k}><td className="pr-6 capitalize">{k}</td><td className="pr-6">{n(r[k])}</td><td>{n(r.live[k])}</td></tr>
          ))}
        </tbody>
      </table>
      <p>Recovery key: {{ works: 'works', not_tested: 'not tested (none was entered)', failed: 'does not work' }[r.recoveryKey]}</p>
      {r.problems.length > 0 && <ul className="list-disc pl-5 text-red-900">{r.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
    </div>
  );
}

/** Could everything be rebuilt on a new server today? With the test that proves it, and the sheet to print. */
export function RecoveryReadinessPanel() {
  const queryClient = useQueryClient();
  const readiness = useRecoveryReadiness();
  const practice = useQuery({
    queryKey: ['admin', 'recovery-practice'],
    queryFn: async () => {
      const s = await apiClient<PracticeStatus>('/admin/recovery/practice');
      if (!s.running) void queryClient.invalidateQueries({ queryKey: ['admin', 'recovery-readiness'] });
      return s;
    },
    refetchInterval: (q) => (q.state.data?.running ? 3000 : false),
  });
  const [source, setSource] = useState<'offsite' | 'local'>('offsite');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const start = useMutation({
    mutationFn: () => apiClient('/admin/recovery/practice', {
      method: 'POST',
      body: JSON.stringify({ source, ...(recoveryKey.trim() ? { recoveryKey: recoveryKey.trim() } : {}), ...(passphrase ? { passphrase } : {}) }),
    }),
    onSuccess: () => { setRecoveryKey(''); setPassphrase(''); void queryClient.invalidateQueries({ queryKey: ['admin', 'recovery-practice'] }); },
  });

  const r = readiness.data;
  const p = practice.data;
  const running = p?.running || start.isPending;
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2"><LifeBuoy className="h-5 w-5" /> Could you rebuild this server today?</h2>
          <p className="text-sm text-gray-600">What you need if this machine is lost, stolen or broken.</p>
        </div>
        {r?.sheet && (
          <Button variant="secondary" onClick={() => printRecoverySheet(r.sheet, null)}>
            <Printer className="h-4 w-4 mr-1" /> Print recovery sheet
          </Button>
        )}
      </div>

      {readiness.isLoading ? <LoadingSpinner size="sm" /> : readiness.isError ? (
        <p className="text-sm text-red-700">
          This could not be checked. <button type="button" className="underline" onClick={() => void readiness.refetch()}>Retry</button>
        </p>
      ) : (
        <ul className="space-y-1 text-sm">
          {(r?.items ?? []).map((i) => <li key={i.id} className="flex items-start gap-2">{ICON[i.status]} <span>{i.message}</span></li>)}
        </ul>
      )}

      <div className="border-t border-gray-100 pt-4 space-y-3">
        <h3 className="font-semibold">Practice restore</h3>
        <p className="text-sm text-gray-600">
          Restores the newest full backup into a temporary database, reads every record and document back, and removes it
          again. Your books are not touched. It can take a while and slows the server down, so start it outside office hours.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="practice-source" className="block text-sm font-medium text-gray-700 mb-1">Backup to test</label>
            <select id="practice-source" value={source} onChange={(e) => setSource(e.target.value as 'offsite' | 'local')} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="offsite">The copy in the off-site storage</option>
              <option value="local">The copy on this server</option>
            </select>
          </div>
          <Input label="Your recovery key (tests that too)" value={recoveryKey} onChange={(e) => setRecoveryKey(e.target.value)} placeholder="RKVMB-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" autoComplete="off" />
          <Input label="Backup passphrase (blank: the stored one)" type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoComplete="off" />
        </div>
        <Button onClick={() => start.mutate()} loading={running} disabled={running}>Start practice restore</Button>
        {running && <p className="text-sm text-gray-600" role="status">{p?.step ?? 'Starting'}…</p>}
        {start.isError && <p className="text-sm text-red-700">{start.error.message}</p>}
        {!running && p?.error && <p className="text-sm text-red-700">The practice restore did not finish: {p.error}</p>}
        {!running && p?.last?.documents && <PracticeOutcome r={p.last} />}
      </div>
    </section>
  );
}

/** Shown on the admin start page until everything needed for a rebuild is in place. */
export function RecoveryWarning() {
  const { data } = useRecoveryReadiness();
  const problems = (data?.items ?? []).filter((i) => i.status === 'error');
  if (!data || problems.length === 0) return null;
  return (
    <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900" role="alert">
      <p className="font-semibold flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> If this server were lost today, not everything could be recovered</p>
      <ul className="list-disc pl-8 mt-1">{problems.map((i) => <li key={i.id}>{i.message}</li>)}</ul>
      <Link to="/admin/security" className="inline-block mt-2 underline font-medium">Fix this under Installation Security</Link>
    </div>
  );
}
