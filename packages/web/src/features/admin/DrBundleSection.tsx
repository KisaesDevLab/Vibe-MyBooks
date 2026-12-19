// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Disaster-recovery bundle, built in the background. Building every tenant
// and attachment takes minutes, longer than a proxy holds one request open,
// so the page starts a job, polls it, and offers each finished file for
// download. The job id is kept for this browser tab, so leaving the page or
// reloading picks the job back up.

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle, Download } from 'lucide-react';
import { apiClient, getAccessToken, isApiError } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export const DR_JOB_STORAGE_KEY = 'vibe:dr-bundle-job';
const POLL_MS = 3000;

export interface DrBundleJob {
  jobId: string;
  status: 'running' | 'success' | 'partial' | 'failed';
  startedAt: string;
  finishedAt: string | null;
  sizeBytes: number | null;
  parts: Array<{ fileName: string; size: number }>;
  error: string | null;
}

function readStoredJob(): string | null {
  try { return sessionStorage.getItem(DR_JOB_STORAGE_KEY); } catch { return null; }
}

function storeJob(jobId: string | null): void {
  try {
    if (jobId) sessionStorage.setItem(DR_JOB_STORAGE_KEY, jobId);
    else sessionStorage.removeItem(DR_JOB_STORAGE_KEY);
  } catch { /* storage unavailable: the job still runs, it just won't resume */ }
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function elapsedText(startedAt: string): string {
  const minutes = Math.floor((Date.now() - new Date(startedAt).getTime()) / 60000);
  if (minutes < 1) return 'Started less than a minute ago';
  return `Started ${minutes} minute${minutes === 1 ? '' : 's'} ago`;
}

async function downloadPart(fileName: string): Promise<void> {
  const res = await fetch(
    `${import.meta.env.BASE_URL}api/v1/backup/system/parts/${encodeURIComponent(fileName)}`,
    { headers: { Authorization: `Bearer ${getAccessToken() || ''}` } },
  );
  if (!res.ok) {
    let msg = `Could not download ${fileName}`;
    try { const j = await res.json(); msg = j?.error?.message || msg; } catch { /* non-JSON error body */ }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName; a.click();
  URL.revokeObjectURL(url);
}

export function DrBundleSection() {
  const [pass, setPass] = useState('');
  const [jobId, setJobIdState] = useState<string | null>(readStoredJob);
  const [startedElsewhere, setStartedElsewhere] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState<string[]>([]);

  function setJobId(next: string | null) {
    storeJob(next);
    setJobIdState(next);
    setDownloaded([]);
    if (!next) setStartedElsewhere(false);
  }

  const jobQuery = useQuery({
    queryKey: ['admin', 'dr-bundle-job', jobId],
    queryFn: () => apiClient<DrBundleJob>(`/backup/system/bundle-jobs/${jobId}`),
    enabled: !!jobId,
    refetchInterval: (query) => (query.state.data?.status === 'running' || !query.state.data ? POLL_MS : false),
    retry: (count, err) => !(isApiError(err) && err.status === 404) && count < 3,
  });
  const job = jobQuery.data;
  // A job the server no longer knows (its run log was cleared) is forgotten.
  const jobGone = isApiError(jobQuery.error) && jobQuery.error.status === 404;

  async function start() {
    setError(null);
    if (pass.length < 12) { setError('Passphrase must be at least 12 characters.'); return; }
    setStarting(true);
    try {
      const res = await apiClient<{ jobId: string }>('/backup/system/bundle-jobs', {
        method: 'POST',
        body: JSON.stringify({ passphrase: pass }),
      });
      setJobId(res.jobId);
      setPass('');
    } catch (err) {
      const running = isApiError(err) && err.code === 'DR_BUNDLE_RUNNING'
        ? (err.details as { jobId?: unknown } | undefined)?.jobId
        : undefined;
      if (typeof running === 'string') {
        setJobId(running);
        setStartedElsewhere(true);
      } else {
        setError((err as Error).message || 'Could not start the bundle');
      }
    } finally {
      setStarting(false);
    }
  }

  async function download(fileNames: string[]) {
    setError(null);
    try {
      for (const name of fileNames) {
        setDownloading(name);
        await downloadPart(name);
        setDownloaded((prev) => (prev.includes(name) ? prev : [...prev, name]));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDownloading(null);
    }
  }

  const showForm = !jobId || jobGone;
  const done = job && (job.status === 'success' || job.status === 'partial');

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3">
      <h2 className="text-lg font-semibold flex items-center gap-1"><Download className="h-4 w-4" /> Disaster-recovery bundle</h2>
      <p className="text-sm text-gray-600">
        Build an encrypted <code>.vmx</code> bundle (several files when it is large) with everything needed to rebuild this
        installation on a new server: all tenants, users, and config <strong>plus the sentinel and
        recovery files shown above</strong>. Keep a copy off this machine. You&apos;ll need this
        passphrase to restore it, so store it separately.
      </p>

      {showForm && (
        <>
          <p className="text-sm text-gray-600">
            Building takes a few minutes on a large installation. You can leave this page and come back to download it.
          </p>
          <Input
            type="password"
            placeholder="Bundle passphrase (min 12 characters)"
            value={pass}
            onChange={(e) => { setPass(e.target.value); setError(null); }}
          />
          <Button onClick={start} disabled={starting || pass.length < 12} loading={starting}>
            <Download className="h-4 w-4 mr-1" /> Build DR bundle
          </Button>
        </>
      )}

      {!showForm && !job && !jobQuery.error && <p className="text-sm text-gray-600" role="status">Checking the bundle…</p>}
      {!showForm && !job && jobQuery.error && !jobGone && (
        <p className="text-sm text-red-700">Could not check the bundle: {(jobQuery.error as Error).message}</p>
      )}

      {job?.status === 'running' && (
        <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 space-y-1" role="status">
          <p className="font-medium">Building the bundle…</p>
          <p>{elapsedText(job.startedAt)}. You can leave this page; come back here to download it.</p>
          {startedElsewhere && (
            <p>This bundle was started earlier, so it uses the passphrase entered then.</p>
          )}
        </div>
      )}

      {done && (
        <div className="rounded-md border border-green-300 bg-green-50 p-3 space-y-2">
          <p className="text-sm text-green-800 flex items-center gap-2">
            <CheckCircle className="h-4 w-4 flex-shrink-0" />
            Bundle ready: {job.parts.length} file{job.parts.length === 1 ? '' : 's'}
            {job.sizeBytes ? `, ${formatSize(job.sizeBytes)}` : ''}.
            {job.parts.length > 1 && ' Keep every file together; a restore needs all of them.'}
          </p>
          {job.status === 'partial' && (
            <p className="text-xs text-amber-800">
              The bundle is complete here, but its copy to off-site storage or the mirror did not finish. See the backup run log.
            </p>
          )}
          <ul className="text-sm space-y-1">
            {job.parts.map((p) => (
              <li key={p.fileName} className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs break-all">
                  {p.fileName} <span className="text-gray-500">({formatSize(p.size)})</span>
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => download([p.fileName])}
                  disabled={!!downloading}
                  loading={downloading === p.fileName}
                >
                  {downloaded.includes(p.fileName) ? 'Downloaded' : 'Download'}
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            {job.parts.length > 1 && (
              <Button onClick={() => download(job.parts.map((p) => p.fileName))} disabled={!!downloading}>
                <Download className="h-4 w-4 mr-1" /> Download all
              </Button>
            )}
            <Button variant="secondary" onClick={() => setJobId(null)} disabled={!!downloading}>
              Done
            </Button>
          </div>
        </div>
      )}

      {job?.status === 'failed' && (
        <div className="rounded-md border border-red-300 bg-red-50 p-3 space-y-2">
          <p className="text-sm text-red-800">The bundle could not be built: {job.error || 'unknown error'}</p>
          <Button variant="secondary" onClick={() => setJobId(null)}>Try again</Button>
        </div>
      )}

      {error && <p className="text-sm text-red-700">{error}</p>}
      <p className="text-xs text-amber-700 flex items-start gap-1">
        <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
        This bundle contains every secret and all client data — treat it like a master key and store it encrypted at rest.
      </p>
    </section>
  );
}
