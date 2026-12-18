// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState, useRef, useEffect, type FormEvent, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { BUSINESS_TEMPLATES } from '@kis-books/shared';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { CheckCircle, Eye, EyeOff, RefreshCw, Download, ChevronRight, Upload, AlertTriangle, ShieldCheck, Sparkles } from 'lucide-react';
import { useCoaTemplateOptions } from '../../api/hooks/useCoaTemplateOptions';
import {
  scorePassword,
  saveSetupProgress,
  loadSetupProgress,
  clearSetupProgress,
  friendlyErrorMessage as friendlyError,
  coaPreviewForBusinessType,
  type PersistedSetupProgress,
} from './setupHelpers';
import {
  BundleKind, RecoveryKeyField, RestoreWarnings, SettingsToPutBack, sortBundles,
  type BackupContains, type SettingToPutBack,
} from './RestoreParts';

// Subpath-aware setup API base. Vite injects import.meta.env.BASE_URL from
// the runtime sentinel `/__VIBE_BASE_PATH__/` (substituted by the web
// container's docker-entrypoint.d/40-base-path.sh hook before nginx
// starts). Single-app boots BASE_URL=`/`, multi-app boots BASE_URL=
// `/mybooks/`, so SETUP_API becomes `/api/setup` or `/mybooks/api/setup`
// without a rebuild. Without this, the wizard fetches an absolute
// /api/setup that the multi-app Caddy ingress doesn't route — operators
// installing MyBooks as the second app would never see the wizard.
const SETUP_API = `${import.meta.env.BASE_URL}api/setup`;

async function setupFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  const res = await fetch(`${SETUP_API}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: { message: 'Request failed' } }));
    throw new Error(err.error?.message || 'Request failed');
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// Restore execution is asynchronous server-side: POST /restore/execute-staged
// answers 202 with a runId immediately and the wizard polls
// GET /restore/runs/:runId until the run settles. The runId is parked in
// sessionStorage so a page reload mid-restore resumes polling instead of
// showing the upload form again (the proxy-timeout failure mode of the old
// synchronous endpoint).
const RESTORE_RUN_STORAGE_KEY = 'vmb-restore-run';
// F22: claim token proving THIS browser performed the install/restore.
// The server requires it to re-read (or acknowledge) the pending recovery
// key — the installationId alone is public and must not unlock the key.
const RECOVERY_CLAIM_STORAGE_KEY = 'vmb-recovery-claim';
const RESTORE_POLL_INTERVAL_MS = 2500;
// A large backup is downloaded, decrypted, restored and read back in one run.
const RESTORE_POLL_MAX_MS = 24 * 60 * 60 * 1000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface RestoreRunView {
  runId: string;
  status: 'running' | 'complete' | 'failed';
  startedAt: string;
  finishedAt: string | null;
  result: Record<string, unknown> | null;
  error: string | null;
}

// Alternative restore sources (besides uploading files). All three funnel
// into the same async-run polling (pollRestoreRun) once the server answers
// 202 with a runId.
type RestoreSource = 'upload' | 'local' | 'remote';

interface LocalRestoreRoot {
  key: string; // 'backups' | 'drive'
  dir: string;
  present: boolean;
}

interface LocalRestoreBundle {
  id: string;
  root: string; // 'backups' | 'drive'
  label: string;
  kind: 'single' | 'multipart';
  partCount: number;
  size: number;
  modifiedAt: string;
  contains?: BackupContains;
  missing?: number[];
}

interface RemoteRestoreBundle {
  id: string;
  label: string;
  keys: string[];
  partCount: number;
  size: number;
  modifiedAt: string;
  contains?: BackupContains;
  missing?: number[];
}

// Human-readable byte size. The existing upload UI hard-codes a MB divisor;
// this handles the wider range a full backup bundle can span.
function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatModified(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

// Four-step happy path. Database, Network, and Security are no longer
// dedicated steps — they auto-populate from the install script (DB creds
// minted by install.sh and fetched via /api/setup/db-defaults, secrets
// generated server-side on mount) and sit behind a collapsible "Advanced"
// section on the Review step for technical operators who need to tune them.
// The hidden "Finalizing" phase runs after the user clicks "Complete Setup"
// on Review and is never exposed as a step label in the progress bar.
const stepLabels = [
  'Welcome',
  'Admin & Company',
  'Email',
  'Review',
];
const FINALIZING_STEP = 4; // rendered after Review but not shown in the progress bar

const smtpPresets: Record<string, { host: string; port: string }> = {
  gmail: { host: 'smtp.gmail.com', port: '587' },
  outlook: { host: 'smtp-mail.outlook.com', port: '587' },
  sendgrid: { host: 'smtp.sendgrid.net', port: '587' },
  custom: { host: '', port: '587' },
};

interface FormState {
  // Database
  dbHost: string;
  dbPort: string;
  dbName: string;
  dbUser: string;
  dbPassword: string;
  // Ports
  apiPort: string;
  frontendPort: string;
  redisHost: string;
  redisPort: string;
  // Security
  jwtSecret: string;
  backupKey: string;
  encryptionKey: string;
  // plaidEncryptionKey is intentionally absent from FormState. The server
  // still requires it (env.ts validates it on boot), but the wizard lets
  // the setup-service generate it automatically during /initialize — the
  // user never sees it and never needs to save it. The recovery-key flow
  // protects it via /data/.env.recovery.
  // Email
  skipEmail: boolean;
  smtpPreset: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  // Admin
  adminEmail: string;
  adminDisplayName: string;
  adminPassword: string;
  adminPasswordConfirm: string;
  // Company
  businessName: string;
  entityType: string;
  businessType: string;
  // Optional demo data
  createDemoCompany: boolean;
}

function generateRandomPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';
  let result = '';
  const array = new Uint32Array(16);
  crypto.getRandomValues(array);
  for (let i = 0; i < 16; i++) {
    result += chars[(array[i] as number) % chars.length];
  }
  return result;
}

function RestoreChecklist({ items }: { items: Record<string, { status: string; message: string }> }) {
  return (
    <div className="space-y-2 mt-4">
      <h3 className="text-sm font-semibold text-gray-700">Post-Restore Checklist</h3>
      {Object.entries(items).map(([key, item]) => (
        <div key={key} className="flex items-start gap-2 text-sm">
          {item.status === 'ok' ? (
            <CheckCircle className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle className={`h-4 w-4 mt-0.5 shrink-0 ${item.status === 'error' ? 'text-red-600' : 'text-amber-500'}`} />
          )}
          <span className={item.status === 'ok' ? 'text-green-700' : item.status === 'error' ? 'text-red-700 font-medium' : 'text-amber-700'}>
            {item.message}
          </span>
        </div>
      ))}
    </div>
  );
}

export function FirstRunSetupWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const businessTypeOptions = useCoaTemplateOptions();

  // Bootstrap state: poll /api/setup/status on mount so we can (a) refuse
  // to render the wizard at all on an already-initialized system and
  // (b) explicitly surface a "waiting for database" state instead of
  // letting the operator click through a form that will then fail.
  const [bootstrapState, setBootstrapState] = useState<
    'checking' | 'ready' | 'already-complete' | 'db-unavailable' | 'error' | 'pending-recovery-key'
  >('checking');
  const [bootstrapError, setBootstrapError] = useState('');
  const [pendingInstallationId, setPendingInstallationId] = useState<string | null>(null);
  // Adopt mode: the database already holds restored company data but no user
  // account (a tenant-scoped restore, or a system bundle without users). The
  // wizard skips the company section and /initialize links the new admin to
  // the restored companies instead of creating a fresh tenant.
  const [adoptMode, setAdoptMode] = useState(false);
  const [adoptTenantCount, setAdoptTenantCount] = useState(0);
  // /data/config/.initialized was found but the database is empty — the
  // server re-opened setup; tell the operator why they are seeing the wizard.
  const [staleMarker, setStaleMarker] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const res = await fetch(`${SETUP_API}/status`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const status = await res.json();
        if (cancelled) return;
        // F22: setup is done but the recovery key was never acknowledged —
        // re-fetch it from the server-side pending map and render the
        // recovery-key screen.
        const storedClaimToken = localStorage.getItem(RECOVERY_CLAIM_STORAGE_KEY);
        if (status.setupComplete && status.pendingRecoveryKey && status.installationId && storedClaimToken) {
          try {
            const pendingRes = await fetch(
              `${SETUP_API}/pending-recovery-key?installationId=${encodeURIComponent(status.installationId)}` +
                `&claimToken=${encodeURIComponent(storedClaimToken)}`,
            );
            if (pendingRes.ok) {
              const body = await pendingRes.json();
              if (!cancelled && body?.recoveryKey) {
                setRecoveryKey(body.recoveryKey);
                setPendingInstallationId(status.installationId);
                setBootstrapState('pending-recovery-key');
                return;
              }
            }
          } catch {
            // Fall through to already-complete handling if pending lookup fails.
          }
        }
        if (status.setupComplete && sessionStorage.getItem(RESTORE_RUN_STORAGE_KEY)) {
          // A restore kicked off in this browser session finished (that's
          // what flipped setupComplete) but the operator hasn't seen its
          // result yet — the run's one-time recovery key would be lost if we
          // bounced to login here. Stay on the wizard and let the resume
          // effect below poll the run and render the restore-complete card.
          setBootstrapState('ready');
          return;
        }
        if (status.setupComplete && !status.statusCheckFailed) {
          // The system is already set up and running — never show the
          // first-run wizard. Bounce straight to login instead of rendering
          // an intermediate "already complete" card the operator has to
          // dismiss. (The pending-recovery-key case above is handled first,
          // so we don't skip an unacknowledged recovery key.)
          setBootstrapState('already-complete');
          navigate('/login', { replace: true });
          return;
        }
        if (status.statusCheckFailed) {
          setBootstrapState('db-unavailable');
          return;
        }
        setStaleMarker(status.staleMarker === true);
        if (status.needsAdminUser === true && !sessionStorage.getItem(RESTORE_RUN_STORAGE_KEY)) {
          // Restored data is waiting for its admin account — go straight to
          // the admin step in adopt mode. (If a restore from THIS browser is
          // still being polled, the result card leads here instead.)
          setAdoptMode(true);
          setAdoptTenantCount(typeof status.tenantCount === 'number' ? status.tenantCount : 0);
          setStep(1);
        }
        setBootstrapState('ready');
      } catch (err) {
        if (cancelled) return;
        setBootstrapError(err instanceof Error ? err.message : 'Unable to contact the server');
        setBootstrapState('error');
      }
    };
    check();
    return () => {
      cancelled = true;
    };
    // `setRecoveryKey` / `setPendingInstallationId` are stable setters so an
    // empty deps array still matches React's exhaustive-deps expectations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restore from backup state. A disaster-recovery backup may arrive as one
  // classic file (.vmb / .vmx) or as SEVERAL .vmx part files (multi-part —
  // see vmx-package.ts). Every file goes through /restore/stage, which
  // validates it against the passphrase and parks it server-side; once the
  // series is complete, /restore/execute-staged assembles and restores it.
  const [restoreMode, setRestoreMode] = useState(false);
  const [restoreFiles, setRestoreFiles] = useState<File[]>([]);
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [showRestorePassphrase, setShowRestorePassphrase] = useState(false);
  // Optional: the operator's original recovery key. On a cross-host restore
  // (a backup from a different server), entering it here re-encrypts the
  // restored credentials (API keys, SMTP, SMS, …) under THIS box's key
  // automatically — no separate Admin trip, no hunting the dead server's key.
  const [restoreRecoveryKey, setRestoreRecoveryKey] = useState('');
  const [restoreFileStatus, setRestoreFileStatus] = useState<
    Array<{ name: string; size: number; status: 'pending' | 'uploading' | 'staged' | 'error'; error?: string }>
  >([]);
  const [restoreStaged, setRestoreStaged] = useState<{
    backupId: string;
    partCount: number | null;
    received: number[];
    complete: boolean;
  } | null>(null);
  const [restoreStaging, setRestoreStaging] = useState(false);
  const [restoreExecuting, setRestoreExecuting] = useState(false);
  const [restoreResult, setRestoreResult] = useState<Record<string, unknown> | null>(null);
  const [restoreError, setRestoreError] = useState('');
  const restoreFileRef = useRef<HTMLInputElement>(null);
  // The completed run's id doubles as the bearer credential for
  // POST /restore/runs/:runId/recover-credentials — the only pre-login way to
  // re-encrypt restored credentials and authenticator (TOTP) secrets.
  const [restoreRunId, setRestoreRunId] = useState<string | null>(null);
  const [postRestoreKey, setPostRestoreKey] = useState('');
  const [postRestoreRecovering, setPostRestoreRecovering] = useState(false);
  const [postRestoreError, setPostRestoreError] = useState('');

  // Restore source selector. "upload" is the original flow and stays the
  // default; the two alternatives (a backup already sitting on the server /
  // a mounted drive, or a remote B2 bucket) reuse the SAME pollRestoreRun
  // machinery once their execute endpoint answers 202.
  const [restoreSource, setRestoreSource] = useState<RestoreSource>('upload');

  // Local / mounted-drive source.
  const [localRoots, setLocalRoots] = useState<LocalRestoreRoot[]>([]);
  const [localBundles, setLocalBundles] = useState<LocalRestoreBundle[]>([]);
  const [localListLoading, setLocalListLoading] = useState(false);
  const [localListError, setLocalListError] = useState('');
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const [localPassphrase, setLocalPassphrase] = useState('');
  const [showLocalPassphrase, setShowLocalPassphrase] = useState(false);

  // Remote Backblaze B2 source. Credentials are entered now and reused for
  // both the list and the execute call — never persisted.
  const [remoteForm, setRemoteForm] = useState({
    bucket: '',
    endpoint: '',
    keyId: '',
    applicationKey: '',
    region: '',
    prefix: 'backups/',
  });
  const [remoteBundles, setRemoteBundles] = useState<RemoteRestoreBundle[]>([]);
  const [remoteListLoading, setRemoteListLoading] = useState(false);
  const [remoteListError, setRemoteListError] = useState('');
  const [remoteSelectedId, setRemoteSelectedId] = useState<string | null>(null);
  const [remotePassphrase, setRemotePassphrase] = useState('');
  const [showRemotePassphrase, setShowRemotePassphrase] = useState(false);
  const [showRemoteAppKey, setShowRemoteAppKey] = useState(false);

  const setRemote = (field: keyof typeof remoteForm) => (e: ChangeEvent<HTMLInputElement>) =>
    setRemoteForm((r) => ({ ...r, [field]: e.target.value }));

  // Common B2 payload for both list + execute — trimmed, with optional
  // fields omitted when blank.
  const remotePayload = () => ({
    provider: 'b2' as const,
    bucket: remoteForm.bucket.trim(),
    endpoint: remoteForm.endpoint.trim(),
    keyId: remoteForm.keyId.trim(),
    applicationKey: remoteForm.applicationKey,
    ...(remoteForm.region.trim() ? { region: remoteForm.region.trim() } : {}),
    ...(remoteForm.prefix.trim() ? { prefix: remoteForm.prefix.trim() } : {}),
  });

  const handleRestoreFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    setRestoreFiles(files);
    setRestoreFileStatus(files.map((f) => ({ name: f.name, size: f.size, status: 'pending' })));
    setRestoreStaged(null);
    setRestoreResult(null);
    setRestoreError('');
  };

  // Upload every selected file to /restore/stage sequentially. Each part is
  // fully validated server-side (passphrase + authenticated inventory), so a
  // bad file fails its own upload with a precise message instead of poisoning
  // the final restore.
  const handleRestoreStage = async () => {
    if (restoreFiles.length === 0 || !restorePassphrase) return;
    setRestoreStaging(true);
    setRestoreError('');
    let lastSummary: typeof restoreStaged = null;
    try {
      for (let i = 0; i < restoreFiles.length; i++) {
        const file = restoreFiles[i]!;
        setRestoreFileStatus((s) => s.map((x, j) => (j === i ? { ...x, status: 'uploading' } : x)));
        const formData = new FormData();
        formData.append('file', file);
        formData.append('passphrase', restorePassphrase);
        const res = await fetch(`${SETUP_API}/restore/stage`, { method: 'POST', body: formData });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: { message: 'Upload failed' } }));
          const message = err.error?.message || 'Upload failed';
          setRestoreFileStatus((s) => s.map((x, j) => (j === i ? { ...x, status: 'error', error: message } : x)));
          throw new Error(`${file.name}: ${message}`);
        }
        const summary = await res.json();
        setRestoreFileStatus((s) => s.map((x, j) => (j === i ? { ...x, status: 'staged' } : x)));
        lastSummary = summary;
        setRestoreStaged(summary);
        // Mixing files from different backups is a hard error server-side per
        // series, but a classic file among parts would silently start a
        // SECOND session — catch that here.
        if (i > 0 && restoreFiles.length > 1 && summary.classic) {
          throw new Error(`${file.name}: not part of a multi-part backup — restore it on its own.`);
        }
      }
      if (lastSummary && !lastSummary.complete) {
        const have = lastSummary.received.length;
        setRestoreError(
          lastSummary.partCount === null
            ? `Uploaded ${have} part(s), but the final part of this backup is missing. Select ALL of the backup's files and try again.`
            : `Uploaded ${have} of ${lastSummary.partCount} parts. Add the missing part file(s) and stage again.`,
        );
      }
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setRestoreStaging(false);
    }
  };

  // Guards the polling loop against a component unmount so a stale loop
  // never writes state into a dead component.
  const restorePollAbortRef = useRef(false);
  useEffect(() => {
    restorePollAbortRef.current = false;
    return () => {
      restorePollAbortRef.current = true;
    };
  }, []);

  // Poll an async restore run until it settles. Owns the executing/spinner
  // state for its whole lifetime: callers set nothing after handing over.
  // On 'complete' the run's `result` is exactly the old synchronous restore
  // response, so the existing recovery-key + checklist rendering consumes it
  // unchanged. Transient fetch/5xx errors keep polling — the restore itself
  // is still running server-side and only a definitive terminal status (or
  // a 404, meaning the api restarted and lost the run) should stop us.
  const pollRestoreRun = async (runId: string) => {
    sessionStorage.setItem(RESTORE_RUN_STORAGE_KEY, runId);
    setRestoreExecuting(true);
    setRestoreError('');
    const startedAt = Date.now();
    while (!restorePollAbortRef.current) {
      if (Date.now() - startedAt > RESTORE_POLL_MAX_MS) {
        // Keep the sessionStorage runId — a reload resumes waiting.
        setRestoreExecuting(false);
        setRestoreError(
          'The restore is still running after 24 hours. Reload this page to keep waiting, or check the server logs.',
        );
        return;
      }
      let run: RestoreRunView;
      try {
        const res = await fetch(`${SETUP_API}/restore/runs/${encodeURIComponent(runId)}`);
        if (res.status === 404) {
          sessionStorage.removeItem(RESTORE_RUN_STORAGE_KEY);
          setRestoreExecuting(false);
          setRestoreError('The server restarted during the restore — please retry.');
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        run = (await res.json()) as RestoreRunView;
      } catch {
        // Network blip / proxy hiccup / api mid-restart — retry on the next tick.
        await sleep(RESTORE_POLL_INTERVAL_MS);
        continue;
      }
      if (run.status === 'complete') {
        sessionStorage.removeItem(RESTORE_RUN_STORAGE_KEY);
        setRestoreExecuting(false);
        setRestoreRunId(runId);
        const result = run.result ?? {};
        // F22: keep the claim token so a reload can re-fetch/acknowledge the
        // pending recovery key surfaced by this restore.
        if (typeof result['recoveryKeyClaimToken'] === 'string' && result['recoveryKeyClaimToken']) {
          try { localStorage.setItem(RECOVERY_CLAIM_STORAGE_KEY, String(result['recoveryKeyClaimToken'])); } catch { /* ignore */ }
        }
        setRestoreResult(result);
        return;
      }
      if (run.status === 'failed') {
        sessionStorage.removeItem(RESTORE_RUN_STORAGE_KEY);
        setRestoreExecuting(false);
        setRestoreError(run.error || 'Restore failed');
        return;
      }
      await sleep(RESTORE_POLL_INTERVAL_MS);
    }
  };

  const handleRestoreExecute = async () => {
    if (!restoreStaged?.complete || !restorePassphrase) return;
    setRestoreExecuting(true);
    setRestoreError('');
    try {
      const res = await fetch(`${SETUP_API}/restore/execute-staged`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupId: restoreStaged.backupId, passphrase: restorePassphrase, recoveryKey: restoreRecoveryKey.trim() || undefined }),
      });
      // 409 — a restore is already in progress (e.g. this page reloaded
      // mid-request so no runId was stored and the operator clicked Start
      // again). The body still carries that in-flight run's id; adopt and
      // poll it rather than dead-ending on an error.
      if (res.status === 409) {
        const body = await res.json().catch(() => ({}));
        if (body && typeof body.runId === 'string') {
          await pollRestoreRun(body.runId);
          return;
        }
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: { message: 'Restore failed' } }));
        throw new Error(err.error?.message || 'Restore failed');
      }
      // 202 — the restore now runs server-side. Poll until it settles so a
      // proxy timeout can no longer masquerade as a "tenants already exist"
      // failure on retry. pollRestoreRun owns restoreExecuting from here.
      const run = (await res.json()) as RestoreRunView;
      await pollRestoreRun(run.runId);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Restore failed');
      setRestoreExecuting(false);
    }
  };

  // --- Local / mounted-drive source ------------------------------------
  const handleLocalList = async () => {
    setLocalListLoading(true);
    setLocalListError('');
    try {
      const res = await fetch(`${SETUP_API}/restore/local/list`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: { message: 'Failed to list backups' } }));
        throw new Error(err.error?.message || 'Failed to list backups');
      }
      const data = (await res.json()) as { roots?: LocalRestoreRoot[]; bundles?: LocalRestoreBundle[] };
      setLocalRoots(data.roots ?? []);
      setLocalBundles(sortBundles(data.bundles ?? []));
      // Drop a stale selection if the refreshed list no longer contains it.
      setLocalSelectedId((id) => (id && (data.bundles ?? []).some((b) => b.id === id) ? id : null));
    } catch (err) {
      setLocalListError(err instanceof Error ? err.message : 'Failed to list backups');
    } finally {
      setLocalListLoading(false);
    }
  };

  const handleLocalExecute = async () => {
    if (!localSelectedId || !localPassphrase) return;
    setRestoreExecuting(true);
    setRestoreError('');
    try {
      const res = await fetch(`${SETUP_API}/restore/local/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: localSelectedId, passphrase: localPassphrase, recoveryKey: restoreRecoveryKey.trim() || undefined }),
      });
      // 409 — a restore is already in progress; the body carries that
      // in-flight run's id. Adopt and poll it rather than erroring out.
      if (res.status === 409) {
        const body = await res.json().catch(() => ({}));
        if (body && typeof body.runId === 'string') {
          await pollRestoreRun(body.runId);
          return;
        }
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: { message: 'Restore failed' } }));
        throw new Error(err.error?.message || 'Restore failed');
      }
      // 202 — identical async-run body as the upload flow. Hand off to the
      // shared poller, which owns restoreExecuting / restoreResult from here.
      const run = (await res.json()) as RestoreRunView;
      await pollRestoreRun(run.runId);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Restore failed');
      setRestoreExecuting(false);
    }
  };

  // --- Remote Backblaze B2 source --------------------------------------
  const handleRemoteList = async () => {
    setRemoteListLoading(true);
    setRemoteListError('');
    setRemoteBundles([]);
    setRemoteSelectedId(null);
    try {
      const res = await fetch(`${SETUP_API}/restore/remote/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(remotePayload()),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: { message: 'Failed to list backups' } }));
        throw new Error(err.error?.message || 'Failed to list backups');
      }
      const data = (await res.json()) as { bundles?: RemoteRestoreBundle[] };
      setRemoteBundles(sortBundles(data.bundles ?? []));
    } catch (err) {
      setRemoteListError(err instanceof Error ? err.message : 'Failed to list backups');
    } finally {
      setRemoteListLoading(false);
    }
  };

  const handleRemoteExecute = async (bundle: RemoteRestoreBundle) => {
    if (!remotePassphrase) return;
    setRestoreExecuting(true);
    setRestoreError('');
    try {
      const res = await fetch(`${SETUP_API}/restore/remote/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...remotePayload(), keys: bundle.keys, passphrase: remotePassphrase, recoveryKey: restoreRecoveryKey.trim() || undefined }),
      });
      // 409 — a restore is already in progress; the body carries that
      // in-flight run's id. Adopt and poll it rather than erroring out.
      if (res.status === 409) {
        const body = await res.json().catch(() => ({}));
        if (body && typeof body.runId === 'string') {
          await pollRestoreRun(body.runId);
          return;
        }
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: { message: 'Restore failed' } }));
        throw new Error(err.error?.message || 'Restore failed');
      }
      const run = (await res.json()) as RestoreRunView;
      await pollRestoreRun(run.runId);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Restore failed');
      setRestoreExecuting(false);
    }
  };

  // Auto-list local backups whenever the operator opens that tab. The
  // Refresh button re-runs the same handler.
  useEffect(() => {
    if (restoreMode && restoreSource === 'local') {
      void handleLocalList();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreMode, restoreSource]);

  // Resume a restore that was in flight when the page reloaded: the runId
  // survives in sessionStorage, so poll it instead of showing the upload
  // form. If the stored id 404s (api restart pruned it) but /runs/latest
  // reports a run that is still running — or completed while we were away —
  // adopt that run instead; a completed run still carries the one-time
  // recovery key the operator must see.
  useEffect(() => {
    const storedRunId = sessionStorage.getItem(RESTORE_RUN_STORAGE_KEY);
    if (!storedRunId) return;
    setRestoreMode(true);
    (async () => {
      let runId: string | null = storedRunId;
      try {
        const res = await fetch(`${SETUP_API}/restore/runs/${encodeURIComponent(storedRunId)}`);
        if (res.status === 404) {
          runId = null;
          const latestRes = await fetch(`${SETUP_API}/restore/runs/latest`);
          if (latestRes.ok) {
            const latest = (await latestRes.json()) as RestoreRunView;
            if (latest.status === 'running' || latest.status === 'complete') runId = latest.runId;
          }
        }
      } catch {
        // Can't reach the api right now — still try polling the stored id;
        // pollRestoreRun retries through transient failures.
      }
      if (restorePollAbortRef.current) return;
      if (!runId) {
        sessionStorage.removeItem(RESTORE_RUN_STORAGE_KEY);
        setRestoreError('The server restarted during the restore — please retry.');
        return;
      }
      void pollRestoreRun(runId);
    })();
    // Run exactly once on mount; pollRestoreRun/setters are stable for the
    // component's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [form, setForm] = useState<FormState>({
    // Defaults match the Docker Compose install (the `db` and `redis`
    // service names in docker-compose.yml, and the default POSTGRES_USER
    // / POSTGRES_DB values). These get overwritten on mount by the
    // /api/setup/db-defaults call below so they reflect whatever
    // DATABASE_URL the API container actually received from compose —
    // including the auto-generated POSTGRES_PASSWORD that install.sh /
    // install.ps1 minted and wrote to the host .env. End users never see
    // that password and can't be expected to type it back; auto-fill
    // here lets them click straight through the Database step.
    dbHost: 'db',
    dbPort: '5432',
    dbName: 'kisbooks',
    dbUser: 'kisbooks',
    dbPassword: '',
    apiPort: '3001',
    frontendPort: '5173',
    redisHost: 'redis',
    redisPort: '6379',
    jwtSecret: '',
    backupKey: '',
    encryptionKey: '',
    skipEmail: true,
    smtpPreset: 'custom',
    smtpHost: '',
    smtpPort: '587',
    smtpUser: '',
    smtpPass: '',
    smtpFrom: 'noreply@example.com',
    adminEmail: '',
    adminDisplayName: '',
    adminPassword: '',
    adminPasswordConfirm: '',
    businessName: '',
    entityType: 'sole_prop',
    businessType: 'general_business',
    createDemoCompany: false,
  });

  // On mount, pull the real DATABASE_URL components (including the
  // auto-generated POSTGRES_PASSWORD) from the API so the Advanced /
  // Database panel is fully pre-filled and most users never even need to
  // open it. This is the entire point of the setup UX for non-technical
  // users: they run install.sh, it mints a random DB password, and the
  // wizard fills it in for them so they never have to open .env. Also
  // immediately fetches fresh security keys so the Review step can show
  // "✓ Security keys generated" without the user ever seeing raw secrets.
  //
  // Best-effort — if an endpoint isn't available we fall back to useState
  // defaults + client-side secret generation.
  const [dbDefaultsSource, setDbDefaultsSource] = useState<'env' | 'fallback' | 'unknown'>('unknown');
  const [dbPasswordAutoDetected, setDbPasswordAutoDetected] = useState(false);

  // Restore previously-saved wizard progress on mount. Only non-secret
  // fields survive the round-trip (saveSetupProgress whitelists them), so
  // the user sees their email / business name / SMTP host etc. already
  // filled in but has to re-enter their password — which is what we want:
  // passwords in localStorage would be a real credential-leak risk.
  const [resumedFromStorage, setResumedFromStorage] = useState(false);
  useEffect(() => {
    const saved = loadSetupProgress();
    if (saved && typeof saved === 'object') {
      setForm((f) => ({
        ...f,
        ...(saved.adminEmail ? { adminEmail: saved.adminEmail } : {}),
        ...(saved.adminDisplayName ? { adminDisplayName: saved.adminDisplayName } : {}),
        ...(saved.businessName ? { businessName: saved.businessName } : {}),
        ...(saved.entityType ? { entityType: saved.entityType } : {}),
        ...(saved.businessType ? { businessType: saved.businessType } : {}),
        ...(saved.smtpPreset ? { smtpPreset: saved.smtpPreset } : {}),
        ...(saved.smtpHost ? { smtpHost: saved.smtpHost } : {}),
        ...(saved.smtpPort ? { smtpPort: saved.smtpPort } : {}),
        ...(saved.smtpUser ? { smtpUser: saved.smtpUser } : {}),
        ...(saved.smtpFrom ? { smtpFrom: saved.smtpFrom } : {}),
        ...(typeof saved.skipEmail === 'boolean' ? { skipEmail: saved.skipEmail } : {}),
        ...(typeof saved.createDemoCompany === 'boolean' ? { createDemoCompany: saved.createDemoCompany } : {}),
        ...(saved.apiPort ? { apiPort: saved.apiPort } : {}),
        ...(saved.frontendPort ? { frontendPort: saved.frontendPort } : {}),
        ...(saved.redisHost ? { redisHost: saved.redisHost } : {}),
        ...(saved.redisPort ? { redisPort: saved.redisPort } : {}),
        ...(saved.dbHost ? { dbHost: saved.dbHost } : {}),
        ...(saved.dbPort ? { dbPort: saved.dbPort } : {}),
        ...(saved.dbName ? { dbName: saved.dbName } : {}),
        ...(saved.dbUser ? { dbUser: saved.dbUser } : {}),
      }));
      if (typeof saved.step === 'number' && saved.step >= 0 && saved.step < FINALIZING_STEP) {
        // Keep the user on the step they were on so they don't have to
        // click through again — but don't jump them into the Finalizing
        // phase, which expects live state we never persist.
        setStep(saved.step);
      }
      setResumedFromStorage(true);
    }
  }, []);

  // Auto-save progress on every form / step change. The helper itself is
  // a best-effort localStorage write; failures (quota, private browsing)
  // are silent. We skip saving once the user has reached the Finalizing
  // phase — at that point the wizard is done and any future session
  // should start clean.
  useEffect(() => {
    if (step >= FINALIZING_STEP) return;
    const payload: PersistedSetupProgress = {
      step,
      adminEmail: form.adminEmail,
      adminDisplayName: form.adminDisplayName,
      businessName: form.businessName,
      entityType: form.entityType,
      businessType: form.businessType,
      smtpPreset: form.smtpPreset,
      smtpHost: form.smtpHost,
      smtpPort: form.smtpPort,
      smtpUser: form.smtpUser,
      smtpFrom: form.smtpFrom,
      skipEmail: form.skipEmail,
      createDemoCompany: form.createDemoCompany,
      apiPort: form.apiPort,
      frontendPort: form.frontendPort,
      redisHost: form.redisHost,
      redisPort: form.redisPort,
      dbHost: form.dbHost,
      dbPort: form.dbPort,
      dbName: form.dbName,
      dbUser: form.dbUser,
    };
    saveSetupProgress(payload);
  }, [step, form.adminEmail, form.adminDisplayName, form.businessName, form.entityType,
      form.businessType, form.smtpPreset, form.smtpHost, form.smtpPort,
      form.smtpUser, form.smtpFrom, form.skipEmail, form.createDemoCompany,
      form.apiPort, form.frontendPort, form.redisHost, form.redisPort,
      form.dbHost, form.dbPort, form.dbName, form.dbUser]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${SETUP_API}/db-defaults`);
        if (!res.ok) {
          // Log so a wizard that can't fetch its DB defaults is debuggable.
          // The user keeps the useState fallback values — they may need to
          // edit them by hand, which is the correct degraded behavior.
          // eslint-disable-next-line no-console
          console.warn(`[FirstRunSetupWizard] /db-defaults returned ${res.status}; using fallback values.`);
          return;
        }
        const data = (await res.json()) as {
          host?: string;
          port?: number;
          database?: string;
          username?: string;
          password?: string;
          passwordAutoDetected?: boolean;
          source?: 'env' | 'fallback';
        };
        if (cancelled) return;
        setForm((f) => ({
          ...f,
          dbHost: data.host || f.dbHost,
          dbPort: data.port ? String(data.port) : f.dbPort,
          dbName: data.database || f.dbName,
          dbUser: data.username || f.dbUser,
          // Only overwrite the password when the server actually has one
          // to hand us — otherwise leave the (blank) user-typed value
          // alone so we don't accidentally clobber input.
          dbPassword: data.password && data.password.length > 0 ? data.password : f.dbPassword,
        }));
        setDbDefaultsSource(data.source || 'unknown');
        setDbPasswordAutoDetected(!!data.passwordAutoDetected);
      } catch (err) {
        // Network/parse failure — defaults already populated from useState
        // initializer, but log so the failure is visible during install
        // troubleshooting.
        // eslint-disable-next-line no-console
        console.warn('[FirstRunSetupWizard] /db-defaults fetch failed; using fallback values:', err);
      }

      // Generate security keys up front so the Review step just shows
      // "✓ Security keys generated" and the user never has to stare at raw
      // secrets unless they expand Advanced. Runs in parallel with the
      // db-defaults fetch above because it's independent.
      // The plaidEncryptionKey is deliberately NOT requested or stored
      // client-side. setup.service generates it on the server during
      // /initialize and writes it straight to .env, so the user never sees
      // the field and doesn't have to save it anywhere — the recovery-key
      // flow covers it via /data/.env.recovery.
      try {
        const secrets = await setupFetch<{
          jwtSecret: string; backupKey: string; encryptionKey: string;
        }>('/generate-secrets', { method: 'POST' });
        if (cancelled) return;
        setForm((f) => ({
          ...f,
          // Only write if the user hasn't manually typed something.
          jwtSecret: f.jwtSecret || secrets.jwtSecret,
          backupKey: f.backupKey || secrets.backupKey,
          encryptionKey: f.encryptionKey || secrets.encryptionKey,
        }));
      } catch {
        // Fallback — client-side crypto.getRandomValues via
        // generateRandomPassword (double-length for ≥32 chars).
        if (cancelled) return;
        setForm((f) => ({
          ...f,
          jwtSecret: f.jwtSecret || (generateRandomPassword() + generateRandomPassword()),
          backupKey: f.backupKey || (generateRandomPassword() + generateRandomPassword()),
          encryptionKey: f.encryptionKey || (generateRandomPassword() + generateRandomPassword()),
        }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Visibility toggles
  const [showDbPassword, setShowDbPassword] = useState(false);
  const [showJwtSecret, setShowJwtSecret] = useState(false);
  const [showBackupKey, setShowBackupKey] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [showSmtpPass, setShowSmtpPass] = useState(false);

  // Connection test states
  const [dbTestStatus, setDbTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [dbTestError, setDbTestError] = useState('');
  const [smtpTestStatus, setSmtpTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [smtpTestError, setSmtpTestError] = useState('');

  // Review step: advanced section collapsed by default (non-technical users
  // never expand it); "I've saved credentials" checkbox; track that the
  // user actually fired at least one credential-save action (print or copy)
  // before allowing them to tick it.
  const [savedCredentials, setSavedCredentials] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [credentialsActionFired, setCredentialsActionFired] = useState(false);
  // Recovery-key screen: require an actual copy or print click, not just a
  // checkbox tick. This closes the "user rushed the checkbox and lost the
  // key" footgun we had before.
  const [recoveryKeyActionFired, setRecoveryKeyActionFired] = useState(false);

  // Finalizing step
  const [finalizeStatus, setFinalizeStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [finalizeError, setFinalizeError] = useState('');
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [recoveryKeySaved, setRecoveryKeySaved] = useState(false);
  const [finalizeSteps, setFinalizeSteps] = useState([
    { label: 'Writing configuration', status: 'pending' as 'pending' | 'active' | 'done' | 'error' },
    { label: 'Connecting to database', status: 'pending' as 'pending' | 'active' | 'done' | 'error' },
    { label: 'Creating admin account', status: 'pending' as 'pending' | 'active' | 'done' | 'error' },
    { label: 'Seeding chart of accounts', status: 'pending' as 'pending' | 'active' | 'done' | 'error' },
    { label: 'Done', status: 'pending' as 'pending' | 'active' | 'done' | 'error' },
  ]);
  useEffect(() => {
    // Adopt mode links the admin to restored companies instead of seeding.
    setFinalizeSteps((prev) =>
      prev.map((s, i) => (i === 3 ? { ...s, label: adoptMode ? 'Linking admin to restored companies' : 'Seeding chart of accounts' } : s)),
    );
  }, [adoptMode]);

  const set = (field: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const setChecked = (field: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.checked }));

  // --- Step handlers ---

  const handleTestDatabase = async () => {
    setDbTestStatus('testing');
    setDbTestError('');
    try {
      await setupFetch('/test-database', {
        method: 'POST',
        body: JSON.stringify({
          host: form.dbHost,
          port: Number(form.dbPort),
          database: form.dbName,
          username: form.dbUser,
          password: form.dbPassword,
        }),
      });
      setDbTestStatus('success');
    } catch (err) {
      setDbTestStatus('error');
      setDbTestError(err instanceof Error ? err.message : 'Connection failed');
    }
  };

  const handleGenerateSecrets = async () => {
    // plaidEncryptionKey is intentionally omitted — see the comment on the
    // initial mount effect. Server-side setup.service still mints it.
    try {
      const data = await setupFetch<{ jwtSecret: string; backupKey: string; encryptionKey: string }>(
        '/generate-secrets',
        { method: 'POST' },
      );
      setForm((f) => ({
        ...f,
        jwtSecret: data.jwtSecret,
        backupKey: data.backupKey,
        encryptionKey: data.encryptionKey,
      }));
    } catch {
      // Fallback to client-side generation
      setForm((f) => ({
        ...f,
        jwtSecret: generateRandomPassword() + generateRandomPassword(),
        backupKey: generateRandomPassword() + generateRandomPassword(),
        encryptionKey: generateRandomPassword() + generateRandomPassword(),
      }));
    }
  };

  const handleSmtpPresetChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const preset = e.target.value;
    const config = smtpPresets[preset];
    setForm((f) => ({
      ...f,
      smtpPreset: preset,
      smtpHost: config?.host || f.smtpHost,
      smtpPort: config?.port || f.smtpPort,
    }));
  };

  const handleTestSmtp = async () => {
    setSmtpTestStatus('testing');
    setSmtpTestError('');
    try {
      // Pass `testEmail` so the backend actually sends a real message to
      // the admin address, not just opens the SMTP connection. Previously
      // the test only verified reachability, so users saw "Email sent ✓"
      // with an auth config that would still silently fail later when real
      // invoices tried to go out. Requires the admin email to be set.
      await setupFetch('/test-smtp', {
        method: 'POST',
        body: JSON.stringify({
          host: form.smtpHost,
          port: Number(form.smtpPort),
          username: form.smtpUser,
          password: form.smtpPass,
          from: form.smtpFrom,
          testEmail: form.adminEmail || undefined,
        }),
      });
      setSmtpTestStatus('success');
    } catch (err) {
      setSmtpTestStatus('error');
      setSmtpTestError(err instanceof Error ? err.message : 'SMTP test failed');
    }
  };

  const handleGenerateAdminPassword = () => {
    const pw = generateRandomPassword();
    setForm((f) => ({ ...f, adminPassword: pw, adminPasswordConfirm: pw }));
    setShowAdminPassword(true);
  };

  // Build the credential summary as an array of labeled lines. Used by the
  // Print and Copy-to-clipboard flows; we deliberately no longer offer a
  // .txt download — plaintext credentials sitting in ~/Downloads indefinitely
  // was the main security footgun of the old wizard. Printing routes
  // through window.print() so the file never hits disk unless the user
  // explicitly saves to PDF.
  const buildCredentialLines = (): string[] => [
    '=== Vibe MyBooks Credentials ===',
    `Generated: ${new Date().toLocaleString()}`,
    '',
    '--- Admin Account ---',
    `Email: ${form.adminEmail}`,
    `Password: ${form.adminPassword}`,
    '',
    '--- Database ---',
    `Host: ${form.dbHost}:${form.dbPort}`,
    `Database: ${form.dbName}`,
    `Username: ${form.dbUser}`,
    `Password: ${form.dbPassword}`,
    '',
    '--- Security ---',
    `JWT Secret: ${form.jwtSecret}`,
    `Backup Encryption Key: ${form.backupKey}`,
    `Installation Encryption Key: ${form.encryptionKey}`,
    '',
    ...(form.skipEmail ? [] : [
      '--- SMTP ---',
      `Host: ${form.smtpHost}:${form.smtpPort}`,
      `Username: ${form.smtpUser}`,
      `Password: ${form.smtpPass}`,
      `From: ${form.smtpFrom}`,
      '',
    ]),
    '--- Company ---',
    `Business Name: ${form.businessName}`,
    `Entity Type: ${form.entityType}`,
    '',
    'IMPORTANT: Store these credentials in a password manager. Losing them',
    'may require restoring from backup to regain access.',
  ];

  const handlePrintCredentials = () => {
    const content = buildCredentialLines().join('\n');
    const win = window.open('', '_blank', 'width=700,height=800');
    if (!win) return;
    // Escape the content for HTML — the user's business name / email /
    // password could all legitimately contain characters that would break
    // rendering if injected raw.
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    win.document.write(
      `<html><head><title>Vibe MyBooks Credentials</title>` +
      `<style>body{font-family:ui-monospace,Menlo,monospace;padding:2em;line-height:1.5;white-space:pre-wrap}</style>` +
      `</head><body>${esc(content)}</body></html>`,
    );
    win.document.close();
    win.focus();
    win.print();
  };

  const copyCredentialsToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(buildCredentialLines().join('\n'));
    } catch {
      // Older browser / missing clipboard permission — fall back to a
      // legacy textarea-select flow so the user isn't stuck. The main
      // flow already covers modern Chrome/Safari/Firefox.
      const ta = document.createElement('textarea');
      ta.value = buildCredentialLines().join('\n');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch { /* give up quietly */ }
      document.body.removeChild(ta);
    }
  };

  // friendlyErrorMessage lives in ./setupHelpers — aliased as `friendlyError`
  // in the import at the top of this file so it can be used directly in
  // JSX without this local shim.

  const handleFinalize = async () => {
    setFinalizeStatus('running');
    setFinalizeError('');

    const updateStep = (index: number, status: 'pending' | 'active' | 'done' | 'error') => {
      setFinalizeSteps((prev) =>
        prev.map((s, i) => (i === index ? { ...s, status } : s)),
      );
    };

    try {
      // Step 0: Writing config
      updateStep(0, 'active');
      await new Promise((r) => setTimeout(r, 500));
      updateStep(0, 'done');

      // Step 1: Connecting to database
      updateStep(1, 'active');
      await new Promise((r) => setTimeout(r, 300));
      updateStep(1, 'done');

      // Step 2: Creating admin
      updateStep(2, 'active');
      await new Promise((r) => setTimeout(r, 300));
      updateStep(2, 'done');

      // Step 3: Seeding COA
      updateStep(3, 'active');

      // The actual API call
      const initResult = await setupFetch<{ recoveryKey?: string; installationId?: string; recoveryKeyClaimToken?: string }>('/initialize', {
        method: 'POST',
        body: JSON.stringify({
          db: {
            host: form.dbHost,
            port: Number(form.dbPort),
            database: form.dbName,
            username: form.dbUser,
            password: form.dbPassword,
          },
          redis: {
            host: form.redisHost,
            port: Number(form.redisPort),
          },
          jwtSecret: form.jwtSecret,
          backupKey: form.backupKey,
          encryptionKey: form.encryptionKey,
          ports: {
            api: Number(form.apiPort),
            frontend: Number(form.frontendPort),
          },
          smtp: form.skipEmail
            ? undefined
            : {
                host: form.smtpHost,
                port: Number(form.smtpPort),
                username: form.smtpUser,
                password: form.smtpPass,
                from: form.smtpFrom,
              },
          admin: {
            email: form.adminEmail,
            displayName: form.adminDisplayName,
            password: form.adminPassword,
          },
          company: {
            name: adoptMode ? '' : form.businessName,
            entityType: form.entityType,
            businessType: form.businessType,
          },
          createDemoCompany: adoptMode ? false : form.createDemoCompany,
          adoptExistingTenants: adoptMode,
        }),
      });

      updateStep(3, 'done');

      // Step 4: Done
      updateStep(4, 'done');
      setFinalizeStatus('done');

      // Capture the recovery key surfaced by /initialize. The server writes
      // /data/.env.recovery before this response lands, so the key is the
      // ONLY way the operator can ever decrypt that file — we must display
      // it before letting them navigate away.
      if (initResult?.recoveryKey) {
        setRecoveryKey(initResult.recoveryKey);
      }
      if ((initResult as { installationId?: string })?.installationId) {
        setPendingInstallationId((initResult as { installationId?: string }).installationId!);
      }
      // Persist the claim token so a reload can re-fetch the pending key
      // (and acknowledge it) — the server refuses both without it.
      if (initResult?.recoveryKeyClaimToken) {
        try { localStorage.setItem(RECOVERY_CLAIM_STORAGE_KEY, initResult.recoveryKeyClaimToken); } catch { /* ignore */ }
      }

      // Setup is committed. Wipe the localStorage progress snapshot so a
      // second install on the same browser (rare but possible — DB
      // reset, reinstall) doesn't auto-fill someone else's answers.
      clearSetupProgress();
    } catch (err) {
      const message: string = err instanceof Error ? err.message : 'Setup failed';
      setFinalizeError(message);
      setFinalizeStatus('error');

      // Attribute the error to the step that actually failed. The API
      // prefixes its error messages with [step:<name>] so we don't have
      // to guess. Fall back to a heuristic on the message body for older
      // server builds that don't include the prefix — in particular, the
      // "password authentication failed" error originates from the
      // database-test step, NOT the seed-COA step we would otherwise
      // have marked as active.
      let failingIndex = -1;
      const tagMatch = /\[step:([a-z]+)\]/i.exec(message);
      const tag = tagMatch?.[1]?.toLowerCase();
      if (tag === 'database' || /password authentication failed|database connection failed|econnrefused/i.test(message)) {
        failingIndex = 1; // Connecting to database
      } else if (tag === 'admin' || /admin|tenant/i.test(message)) {
        failingIndex = 2; // Creating admin account
      } else if (tag === 'seed' || /chart of accounts|seedfromtemplate/i.test(message)) {
        failingIndex = 3; // Seeding chart of accounts
      }

      setFinalizeSteps((prev) =>
        prev.map((s, i) => {
          if (failingIndex >= 0) {
            if (i === failingIndex) return { ...s, status: 'error' };
            // Steps after the failing one have not actually run — reset
            // any prematurely-marked "done" status so the UI doesn't
            // imply they succeeded.
            if (i > failingIndex) return { ...s, status: 'pending' };
            return s;
          }
          // Unknown failure location — fall back to marking whichever
          // step the UI had flagged active.
          return s.status === 'active' ? { ...s, status: 'error' } : s;
        }),
      );
    }
  };

  // Port availability state
  const [portStatus, setPortStatus] = useState<Record<string, 'idle' | 'checking' | 'available' | 'in_use'>>({});

  const checkPort = async (port: string, key: string) => {
    const portNum = parseInt(port);
    if (!portNum || portNum < 1 || portNum > 65535) return;
    setPortStatus((p) => ({ ...p, [key]: 'checking' }));
    try {
      const result = await setupFetch<{ port: number; available: boolean }>('/check-port', {
        method: 'POST', body: JSON.stringify({ port: portNum }),
      });
      setPortStatus((p) => ({ ...p, [key]: result.available ? 'available' : 'in_use' }));
    } catch {
      setPortStatus((p) => ({ ...p, [key]: 'idle' }));
    }
  };

  // New simplified step transitions:
  //   Welcome (0) → Admin & Company (1) → Email (2) → Review (3) → Finalizing (4)
  const handleNext = () => {
    if (step === 3) {
      // Moving from Review to the hidden Finalizing phase.
      setStep(FINALIZING_STEP);
      setTimeout(() => handleFinalize(), 200);
      return;
    }
    setStep((s) => s + 1);
  };

  const handleBack = () => setStep((s) => Math.max(0, s - 1));

  const canProceed = (): boolean => {
    switch (step) {
      case 0: return true;
      case 1:
        // Combined Admin + Company: validate all user-entered fields.
        return !!(
          form.adminEmail &&
          form.adminDisplayName &&
          form.adminPassword &&
          form.adminPassword.length >= 12 &&
          form.adminPassword === form.adminPasswordConfirm &&
          (adoptMode || form.businessName)
        );
      case 2:
        // Email is optional — either skipped or fully configured.
        return form.skipEmail || !!(form.smtpHost && form.smtpPort && form.smtpFrom);
      case 3:
        // Review: confirm the user has saved their credentials. Everything
        // else (DB/network/security) is either auto-detected or available
        // in the Advanced expander on this same step.
        return (
          savedCredentials &&
          !!(form.dbHost && form.dbPort && form.dbName && form.dbUser && form.dbPassword) &&
          !!(form.apiPort && form.frontendPort && form.redisPort) &&
          !!(form.jwtSecret && form.backupKey && form.encryptionKey)
        );
      default: return false;
    }
  };

  // Masked display helper
  const masked = (val: string) => (val ? '\u2022'.repeat(Math.min(val.length, 20)) : '(not set)');

  const entityTypeLabels: Record<string, string> = {
    sole_prop: 'Sole Proprietorship',
    single_member_llc: 'Single Member LLC',
    s_corp: 'S Corporation',
    c_corp: 'C Corporation',
    partnership: 'Partnership',
  };

  // --- Bootstrap gates --------------------------------------------------
  // Render blocking screens before the real wizard whenever we can't be
  // sure the wizard is safe to use. These are the outermost line of
  // defense against the user clicking through a form that would fail or,
  // worse, succeed against an already-initialized system.
  if (bootstrapState === 'checking') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="text-center">
          <LoadingSpinner />
          <p className="mt-3 text-sm text-gray-600">Checking installation state...</p>
        </div>
      </div>
    );
  }

  if (bootstrapState === 'already-complete') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-lg border border-gray-200 shadow-sm p-6 text-center space-y-4">
          <ShieldCheck className="h-10 w-10 text-green-600 mx-auto" />
          <h2 className="text-xl font-bold text-gray-900">Setup already complete</h2>
          <p className="text-sm text-gray-600">
            This Vibe MyBooks instance is already configured. The first-run setup wizard is disabled.
          </p>
          <Button onClick={() => navigate('/login')} className="w-full">
            Go to login
          </Button>
        </div>
      </div>
    );
  }

  // F22: the wizard previously completed but the operator never clicked
  // "I have saved this" on the recovery-key screen. The key is still held
  // server-side in the pending map — re-display it here and gate progress
  // on a successful acknowledgement call.
  if (bootstrapState === 'pending-recovery-key' && recoveryKey) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-white rounded-lg border-2 border-amber-400 shadow-md p-6 space-y-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-8 w-8 text-amber-600 flex-shrink-0 mt-1" />
            <div>
              <h2 className="text-xl font-bold text-amber-900">Save your recovery key before continuing</h2>
              <p className="text-sm text-amber-800 mt-1">
                Setup has finished but the previous session never confirmed the recovery key was
                saved. The key is cached server-side for a few more minutes — this is your last
                chance to save it before it expires.
              </p>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-300 rounded p-4">
            <p className="font-mono text-xl tracking-wider text-center text-gray-900 select-all break-all">
              {recoveryKey}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={async () => {
                try { await navigator.clipboard.writeText(recoveryKey); } catch { /* ignore */ }
                setRecoveryKeyActionFired(true);
              }}
            >
              Copy to clipboard
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const win = window.open('', '_blank', 'width=500,height=400');
                if (!win) return;
                win.document.write(
                  `<html><head><title>Recovery Key</title></head>` +
                    `<body style="font-family:monospace;padding:2em;">` +
                    `<h2>Recovery Key</h2>` +
                    `<p style="font-size:1.5em;letter-spacing:0.1em;background:#fef3c7;padding:1em;border:2px solid #f59e0b;">${recoveryKey}</p>` +
                    `</body></html>`,
                );
                win.document.close();
                win.print();
                setRecoveryKeyActionFired(true);
              }}
            >
              Print
            </Button>
          </div>

          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={recoveryKeySaved}
              onChange={(e) => setRecoveryKeySaved(e.target.checked)}
              disabled={!recoveryKeyActionFired}
              className="mt-1 disabled:opacity-50"
            />
            <span className={`text-sm ${recoveryKeyActionFired ? 'text-amber-900' : 'text-amber-900/60'}`}>
              I have saved this recovery key. I understand it will not be shown again.
              {!recoveryKeyActionFired && ' (Click Copy or Print first.)'}
            </span>
          </label>

          <Button
            className="w-full"
            disabled={!recoveryKeySaved || !recoveryKeyActionFired}
            onClick={async () => {
              const claimToken = localStorage.getItem(RECOVERY_CLAIM_STORAGE_KEY);
              if (pendingInstallationId && claimToken) {
                try {
                  await fetch(`${SETUP_API}/acknowledge-recovery-key`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ installationId: pendingInstallationId, claimToken }),
                  });
                } catch {
                  // Ignore — acknowledgement is best-effort; the TTL will
                  // clear it soon enough either way.
                }
              }
              try { localStorage.removeItem(RECOVERY_CLAIM_STORAGE_KEY); } catch { /* ignore */ }
              navigate('/login');
            }}
          >
            Continue to login
          </Button>
        </div>
      </div>
    );
  }

  if (bootstrapState === 'db-unavailable') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-lg border border-amber-200 shadow-sm p-6 text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-amber-600 mx-auto" />
          <h2 className="text-xl font-bold text-gray-900">Database not yet reachable</h2>
          <p className="text-sm text-gray-600">
            The API couldn't verify the database state. Setup is disabled until the database is reachable — this prevents a transient outage from allowing destructive operations.
          </p>
          <p className="text-xs text-gray-500">
            If Postgres is still starting, wait a few seconds and refresh. If it's down, check the database container logs.
          </p>
          <Button onClick={() => window.location.reload()} className="w-full">
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (bootstrapState === 'error') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-lg border border-red-200 shadow-sm p-6 text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-red-600 mx-auto" />
          <h2 className="text-xl font-bold text-gray-900">Unable to reach the API</h2>
          <p className="text-sm text-gray-600">{bootstrapError}</p>
          <Button onClick={() => window.location.reload()} className="w-full">
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header. During the hidden Finalizing phase we clamp the counter to
          the last real step so the user doesn't see "Step 5 of 4". */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900">Vibe MyBooks Setup</h1>
          <span className="text-sm text-gray-500">
            Step {Math.min(step, stepLabels.length - 1) + 1} of {stepLabels.length}
          </span>
        </div>
      </div>

      {/* Step indicator — only shows the four labeled steps; the hidden
          Finalizing phase (step === FINALIZING_STEP) renders under the last
          label with all prior steps marked complete. */}
      <div className="bg-white border-b border-gray-200 px-6 py-3">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-1 overflow-x-auto">
            {stepLabels.map((label, i) => (
              <div key={i} className="flex items-center">
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium ${
                      i < step
                        ? 'bg-green-500 text-white'
                        : i === step
                          ? 'bg-primary-600 text-white'
                          : 'bg-gray-200 text-gray-500'
                    }`}
                  >
                    {i < step ? <CheckCircle className="h-4 w-4" /> : i + 1}
                  </div>
                  <span
                    className={`text-xs ${
                      i === step ? 'font-semibold text-gray-900' : 'text-gray-500'
                    }`}
                  >
                    {label}
                  </span>
                </div>
                {i < stepLabels.length - 1 && (
                  <ChevronRight className="h-4 w-4 text-gray-300 mx-1 flex-shrink-0" />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Resume banner — shown once when the wizard picks up localStorage
          state from an earlier session. Lets the user know their progress
          wasn't lost but also gives them a one-click reset in case they
          want to start over. */}
      {resumedFromStorage && step > 0 && step < FINALIZING_STEP && (
        <div className="bg-blue-50 border-b border-blue-200 px-6 py-2">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <span className="text-sm text-blue-900">
              Picked up where you left off. Your password wasn&apos;t saved — re-enter it when you get there.
            </span>
            <button
              type="button"
              onClick={() => {
                clearSetupProgress();
                setResumedFromStorage(false);
                window.location.reload();
              }}
              className="text-xs font-medium text-blue-900 underline whitespace-nowrap"
            >
              Start over
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 flex items-start justify-center px-4 py-8">
        <div className="w-full max-w-2xl">
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
            {/* Step 0: Welcome */}
            {step === 0 && adoptMode && !restoreResult && (
              <div className="text-center py-8 space-y-6">
                <ShieldCheck className="h-10 w-10 text-primary-600 mx-auto" />
                <h2 className="text-2xl font-bold text-gray-900">Restored data is waiting for an admin account</h2>
                <p className="text-sm text-gray-600 max-w-lg mx-auto">
                  This server already holds {adoptTenantCount > 0 ? `${adoptTenantCount} restored compan${adoptTenantCount === 1 ? 'y' : 'ies'}` : 'restored company data'} but
                  no user accounts, so nobody can sign in yet. Create the admin account and it will be
                  given owner access to the restored data — nothing is re-created or overwritten.
                </p>
                <Button onClick={() => setStep(1)}>
                  Create the admin account <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            )}

            {step === 0 && !adoptMode && !restoreMode && !restoreResult && (
              <div className="text-center py-8 space-y-6">
                <h2 className="text-3xl font-bold text-gray-900">Welcome to Vibe MyBooks</h2>
                <p className="text-lg text-gray-600 max-w-md mx-auto">
                  Your self-hosted bookkeeping solution. Choose how you&apos;d like to get started.
                </p>
                {staleMarker && (
                  <div className="max-w-xl mx-auto text-left bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                    <p className="text-xs text-amber-900">
                      A setup marker from a previous installation was found on this server&apos;s data volume, but the
                      database is empty. Setup has been re-opened; if you are rebuilding after a disaster, choose{' '}
                      <strong>Restore from backup</strong>.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto pt-2">
                  <button
                    onClick={() => setStep(1)}
                    className="p-5 rounded-lg border-2 border-gray-200 hover:border-primary-400 hover:bg-primary-50 transition-all text-left group"
                  >
                    <ChevronRight className="h-6 w-6 text-primary-600 mb-2" />
                    <h3 className="font-semibold text-gray-900 group-hover:text-primary-700">New installation</h3>
                    <p className="text-xs text-gray-500 mt-1">Set up a fresh instance from scratch — this is what most people want.</p>
                  </button>
                  <button
                    onClick={() => {
                      // Demo mode: fill in sensible placeholders and jump
                      // straight to Review so the user can verify + commit
                      // with one more click. The generated admin password
                      // is surfaced on the Review step's Print/Copy button
                      // so the user gets the same credential-save prompt
                      // as the manual flow. createDemoCompany=true seeds
                      // the tenant with ~200 sample transactions.
                      const demoPassword = generateRandomPassword();
                      setForm((f) => ({
                        ...f,
                        adminEmail: 'demo@example.com',
                        adminDisplayName: 'Demo Admin',
                        adminPassword: demoPassword,
                        adminPasswordConfirm: demoPassword,
                        businessName: 'Demo Bookkeeping Co',
                        entityType: 'single_member_llc',
                        businessType: 'general_business',
                        skipEmail: true,
                        createDemoCompany: true,
                      }));
                      setShowAdminPassword(true);
                      setStep(3);
                    }}
                    className="p-5 rounded-lg border-2 border-emerald-200 bg-emerald-50/40 hover:border-emerald-400 hover:bg-emerald-50 transition-all text-left group"
                  >
                    <Sparkles className="h-6 w-6 text-emerald-600 mb-2" />
                    <h3 className="font-semibold text-gray-900 group-hover:text-emerald-700">Try the demo</h3>
                    <p className="text-xs text-gray-500 mt-1">Skip setup — we&apos;ll create a demo company with sample transactions in one click.</p>
                  </button>
                  <button
                    onClick={() => setRestoreMode(true)}
                    className="p-5 rounded-lg border-2 border-gray-200 hover:border-amber-400 hover:bg-amber-50 transition-all text-left group"
                  >
                    <Upload className="h-6 w-6 text-amber-600 mb-2" />
                    <h3 className="font-semibold text-gray-900 group-hover:text-amber-700">Restore from backup</h3>
                    <p className="text-xs text-gray-500 mt-1">Upload backup files (.vmx / .vmb) from a previous installation — including multi-part disaster-recovery bundles.</p>
                  </button>
                </div>
              </div>
            )}

            {/* Restore in progress — shown while the async run is polled.
                Also what a reload lands on mid-restore (the resume effect
                re-enters this state instead of the upload form). */}
            {step === 0 && restoreMode && restoreExecuting && !restoreResult && (
              <div className="text-center py-10 space-y-4">
                <LoadingSpinner />
                <h2 className="text-lg font-semibold text-gray-800">Restoring your backup…</h2>
                <p className="text-sm text-gray-500 max-w-md mx-auto">
                  This can take several minutes for large backups. You can keep this page open —
                  reloading it is safe; the restore keeps running on the server and this page will
                  pick it back up.
                </p>
              </div>
            )}

            {/* Restore from backup flow */}
            {step === 0 && restoreMode && !restoreExecuting && !restoreResult && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
                  <Upload className="h-5 w-5 text-amber-600" />
                  Restore from Backup
                </h2>

                {/* Restore-source selector. "Upload files" is the original
                    flow and stays the default; the other two reuse the same
                    async-run polling once their execute endpoint answers 202. */}
                <div className="inline-flex flex-wrap gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1">
                  {([
                    ['upload', 'Upload files'],
                    ['local', 'From this server / drive'],
                    ['remote', 'From Backblaze B2'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => { setRestoreSource(key); setRestoreError(''); }}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                        restoreSource === key
                          ? 'bg-white text-gray-900 shadow-sm border border-gray-200'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {restoreError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                    {restoreError}
                  </div>
                )}

                {restoreSource === 'upload' && (
                <>
                <p className="text-sm text-gray-500">
                  Upload your backup and enter its passphrase. A disaster-recovery bundle may be
                  several <code className="bg-gray-100 px-1 rounded">.vmx</code> part files — select{' '}
                  <strong>all of them at once</strong>.
                </p>

                <div className="space-y-3 max-w-md">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Backup File(s) (.vmx, .vmb)</label>
                    <input
                      ref={restoreFileRef}
                      type="file"
                      accept=".vmx,.vmb,.kbk"
                      multiple
                      onChange={handleRestoreFileChange}
                      className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border file:border-gray-300 file:text-sm file:font-medium file:bg-white file:text-gray-700 hover:file:bg-gray-50"
                    />
                  </div>

                  {restoreFileStatus.length > 0 && (
                    <ul className="space-y-1 text-sm">
                      {restoreFileStatus.map((f) => (
                        <li key={f.name} className="flex items-center gap-2">
                          {f.status === 'staged' && <CheckCircle className="h-4 w-4 text-green-600 shrink-0" />}
                          {f.status === 'uploading' && <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />}
                          {f.status === 'error' && <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />}
                          {f.status === 'pending' && <span className="h-4 w-4 shrink-0 rounded-full border-2 border-gray-300" />}
                          <span className="truncate text-gray-700">{f.name}</span>
                          <span className="ml-auto text-xs text-gray-400">{(f.size / (1024 * 1024)).toFixed(1)} MB</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {restoreFiles.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Passphrase</label>
                      <div className="relative">
                        <input
                          type={showRestorePassphrase ? 'text' : 'password'}
                          value={restorePassphrase}
                          onChange={(e) => setRestorePassphrase(e.target.value)}
                          placeholder="Enter backup passphrase"
                          className="block w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                        <button type="button" onClick={() => setShowRestorePassphrase(!showRestorePassphrase)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                          {showRestorePassphrase ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>

                      {/* Recovery key — only needed when restoring a backup from
                          a DIFFERENT server. Entering it re-encrypts the restored
                          credentials (API keys, SMTP, SMS) for this box during the
                          restore, so they work immediately. */}
                      <div className="mt-3">
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Recovery key <span className="font-normal text-gray-400">(optional — for a backup from another server)</span>
                        </label>
                        <input
                          type="text"
                          value={restoreRecoveryKey}
                          onChange={(e) => setRestoreRecoveryKey(e.target.value)}
                          placeholder="RKVMB-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
                          className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                        <p className="mt-1 text-xs text-gray-500">
                          Restoring onto a different server than the one that made the backup? Enter the
                          recovery key you saved at that server&apos;s setup, and your saved credentials
                          (API keys, email, SMS) will be restored automatically. Leave blank for a same-server restore.
                        </p>
                      </div>
                    </div>
                  )}

                  {!restoreStaged?.complete && (
                    <div className="flex gap-3">
                      <Button variant="secondary" onClick={() => { setRestoreMode(false); setRestoreFiles([]); setRestoreFileStatus([]); setRestoreStaged(null); setRestorePassphrase(''); }}>
                        Back
                      </Button>
                      <Button onClick={handleRestoreStage} loading={restoreStaging}
                        disabled={restoreFiles.length === 0 || !restorePassphrase}>
                        Upload &amp; Validate
                      </Button>
                    </div>
                  )}

                  {/* Staged and complete — ready to restore */}
                  {restoreStaged?.complete && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <ShieldCheck className="h-5 w-5 text-green-600" />
                        <span className="font-semibold text-green-800">Backup Validated</span>
                      </div>
                      <p className="text-sm text-gray-700">
                        {restoreStaged.partCount === 1
                          ? 'Backup file uploaded and verified against your passphrase.'
                          : `All ${restoreStaged.partCount} parts uploaded and verified against your passphrase.`}
                        {' '}Restoring will load this data into the empty installation.
                      </p>
                      <div className="mt-4 flex gap-3">
                        <Button variant="secondary" onClick={() => { setRestoreStaged(null); setRestoreFileStatus((s) => s.map((x) => ({ ...x, status: 'pending' }))); }}>
                          Back
                        </Button>
                        <Button onClick={handleRestoreExecute} loading={restoreExecuting}>
                          Restore Now
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
                </>
                )}

                {/* From this server / mounted drive — restore a backup that
                    already lives on the box, no upload required. */}
                {restoreSource === 'local' && (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm text-gray-500">
                        Restore directly from a backup already on this server or a mounted drive —
                        nothing to upload.
                      </p>
                      <Button variant="secondary" size="sm" onClick={handleLocalList} loading={localListLoading}>
                        <RefreshCw className="h-4 w-4 mr-1" /> Refresh
                      </Button>
                    </div>

                    {localListError && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                        {localListError}
                      </div>
                    )}

                    {/* Per-root detection note. */}
                    <div className="space-y-1">
                      {localRoots.map((root) => {
                        const rootLabel = root.key === 'drive' ? 'External drive' : 'Server backups';
                        return (
                          <p key={root.key} className="text-xs text-gray-500">
                            {rootLabel} (<code className="bg-gray-100 px-1 rounded">{root.dir}</code>):{' '}
                            {root.present ? (
                              <span className="text-green-600 font-medium">detected</span>
                            ) : (
                              <span className="text-gray-400">not detected</span>
                            )}
                          </p>
                        );
                      })}
                    </div>

                    {localListLoading && localBundles.length === 0 ? (
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <LoadingSpinner size="sm" /> Scanning for backups…
                      </div>
                    ) : localBundles.length === 0 ? (
                      <p className="text-sm text-gray-500 italic">
                        No backups found on this server or a mounted drive.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {localBundles.map((b) => {
                          const selected = localSelectedId === b.id;
                          return (
                            <li key={b.id}>
                              <button
                                type="button"
                                onClick={() => setLocalSelectedId(selected ? null : b.id)}
                                className={`w-full text-left rounded-lg border p-3 transition-colors ${
                                  selected ? 'border-primary-400 bg-primary-50' : 'border-gray-200 hover:border-gray-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-medium text-gray-800 truncate">{b.label}</span>
                                  <span className="text-xs text-gray-400 whitespace-nowrap">{formatBytes(b.size)}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-gray-500">
                                  <span>{b.root === 'drive' ? 'External drive' : 'Server backups'}</span>
                                  <span>·</span>
                                  <span>{formatModified(b.modifiedAt)}</span>
                                  {b.kind === 'multipart' && (
                                    <>
                                      <span>·</span>
                                      <span>{b.partCount} files</span>
                                    </>
                                  )}
                                </div>
                                <BundleKind contains={b.contains} missing={b.missing} partCount={b.partCount} />
                              </button>

                              {selected && !b.missing?.length && (
                                <div className="mt-2 space-y-3 max-w-md pl-1">
                                  <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Passphrase</label>
                                    <div className="relative">
                                      <input
                                        type={showLocalPassphrase ? 'text' : 'password'}
                                        value={localPassphrase}
                                        onChange={(e) => setLocalPassphrase(e.target.value)}
                                        placeholder="Enter backup passphrase"
                                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                                      />
                                      <button type="button" onClick={() => setShowLocalPassphrase(!showLocalPassphrase)}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                        {showLocalPassphrase ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                      </button>
                                    </div>
                                  </div>
                                  <RecoveryKeyField value={restoreRecoveryKey} onChange={setRestoreRecoveryKey} />
                                  <Button onClick={handleLocalExecute} loading={restoreExecuting} disabled={!localPassphrase}>
                                    Restore this backup
                                  </Button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}

                {/* From Backblaze B2 — enter bucket creds now, list, pick, restore. */}
                {restoreSource === 'remote' && (
                  <div className="space-y-4">
                    <p className="text-sm text-gray-500">
                      Restore from a Backblaze B2 bucket. Enter your bucket credentials to list the
                      backups it holds — the credentials are used for this restore only and never saved.
                    </p>

                    <div className="space-y-3 max-w-md">
                      <Input label="Bucket" value={remoteForm.bucket} onChange={setRemote('bucket')} />
                      <Input
                        label="Endpoint"
                        value={remoteForm.endpoint}
                        onChange={setRemote('endpoint')}
                        placeholder="https://s3.us-west-004.backblazeb2.com"
                      />
                      <Input label="Key ID" value={remoteForm.keyId} onChange={setRemote('keyId')} />
                      <div className="space-y-1">
                        <label className="block text-sm font-medium text-gray-700">Application key</label>
                        <div className="relative">
                          <input
                            type={showRemoteAppKey ? 'text' : 'password'}
                            value={remoteForm.applicationKey}
                            onChange={setRemote('applicationKey')}
                            autoComplete="off"
                            className="block w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                          />
                          <button type="button" onClick={() => setShowRemoteAppKey(!showRemoteAppKey)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                            {showRemoteAppKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <Input label="Region (optional)" value={remoteForm.region} onChange={setRemote('region')} />
                        <Input label="Prefix" value={remoteForm.prefix} onChange={setRemote('prefix')} />
                      </div>
                      <Button
                        variant="secondary"
                        onClick={handleRemoteList}
                        loading={remoteListLoading}
                        disabled={!remoteForm.bucket || !remoteForm.endpoint || !remoteForm.keyId || !remoteForm.applicationKey}
                      >
                        List backups
                      </Button>
                    </div>

                    {remoteListError && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                        {remoteListError}
                      </div>
                    )}

                    {!remoteListLoading && !remoteListError && remoteBundles.length === 0 && (
                      <p className="text-xs text-gray-400">
                        List backups to see what&apos;s available in this bucket.
                      </p>
                    )}

                    {remoteBundles.length > 0 && (
                      <ul className="space-y-2">
                        {remoteBundles.map((b) => {
                          const selected = remoteSelectedId === b.id;
                          return (
                            <li key={b.id}>
                              <button
                                type="button"
                                onClick={() => setRemoteSelectedId(selected ? null : b.id)}
                                className={`w-full text-left rounded-lg border p-3 transition-colors ${
                                  selected ? 'border-primary-400 bg-primary-50' : 'border-gray-200 hover:border-gray-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-medium text-gray-800 truncate">{b.label}</span>
                                  <span className="text-xs text-gray-400 whitespace-nowrap">{formatBytes(b.size)}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-gray-500">
                                  <span>{formatModified(b.modifiedAt)}</span>
                                  {b.partCount > 1 && (
                                    <>
                                      <span>·</span>
                                      <span>{b.partCount} files</span>
                                    </>
                                  )}
                                </div>
                                <BundleKind contains={b.contains} missing={b.missing} partCount={b.partCount} />
                              </button>

                              {selected && !b.missing?.length && (
                                <div className="mt-2 space-y-3 max-w-md pl-1">
                                  <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Passphrase</label>
                                    <div className="relative">
                                      <input
                                        type={showRemotePassphrase ? 'text' : 'password'}
                                        value={remotePassphrase}
                                        onChange={(e) => setRemotePassphrase(e.target.value)}
                                        placeholder="Enter backup passphrase"
                                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                                      />
                                      <button type="button" onClick={() => setShowRemotePassphrase(!showRemotePassphrase)}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                        {showRemotePassphrase ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                      </button>
                                    </div>
                                  </div>
                                  <RecoveryKeyField value={restoreRecoveryKey} onChange={setRestoreRecoveryKey} />
                                  <Button onClick={() => handleRemoteExecute(b)} loading={restoreExecuting} disabled={!remotePassphrase}>
                                    Restore
                                  </Button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}

                {(restoreSource === 'local' || restoreSource === 'remote') && (
                  <div className="pt-2">
                    <Button
                      variant="secondary"
                      onClick={() => { setRestoreMode(false); setRestoreSource('upload'); }}
                    >
                      Back
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Post-restore checklist */}
            {step === 0 && restoreResult && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-2">
                  {restoreResult['partial'] === true
                    ? <AlertTriangle className="h-6 w-6 text-amber-600" />
                    : <CheckCircle className="h-6 w-6 text-green-600" />}
                  <h2 className="text-lg font-semibold text-gray-800">
                    {restoreResult['partial'] === true ? 'Restore Completed With Issues' : 'Restore Complete'}
                  </h2>
                </div>
                <p className={`text-sm ${restoreResult['partial'] === true ? 'text-amber-900' : 'text-gray-600'}`}>
                  {String(restoreResult['message'])}
                </p>

                {/* A partial restore committed what it could but dropped rows/files.
                    It MUST be shown as a non-green, itemized warning — never let a
                    firm believe all their data returned when it did not. */}
                {restoreResult['partial'] === true && (() => {
                  const tables = restoreResult['tables'] as
                    { failures?: Record<string, { failed: number; conflicts?: number; sampleErrors?: string[] }> } | undefined;
                  const rowFailures = Object.entries(tables?.failures ?? {});
                  const files = restoreResult['files'] as { perTable?: Record<string, { failed: number }> } | null | undefined;
                  const fileFailures = Object.entries(files?.perTable ?? {}).filter(([, v]) => (v?.failed ?? 0) > 0);
                  return (
                    <div className="bg-amber-50 border-2 border-amber-300 rounded-lg p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5 text-amber-600" />
                        <span className="font-semibold text-amber-900">Not everything was restored</span>
                      </div>
                      <p className="text-sm text-amber-900/80">
                        The restore saved what it could, but the items below could <strong>not</strong> be
                        restored. Review them before relying on this data — do not assume the restore was complete.
                      </p>
                      <RestoreWarnings warnings={(restoreResult['warnings'] as string[] | undefined) ?? []} />
                      {rowFailures.length > 0 && (
                        <div className="text-sm text-amber-900">
                          <p className="font-medium">Rows not restored:</p>
                          <ul className="list-disc pl-5 space-y-1 mt-1">
                            {rowFailures.map(([t, s]) => (
                              <li key={t}>
                                <span className="font-mono">{t}</span>:{' '}
                                {[
                                  s.failed > 0 ? `${s.failed} row(s) failed` : null,
                                  (s.conflicts ?? 0) > 0 ? `${s.conflicts} row(s) left out because the same key was already there` : null,
                                ].filter(Boolean).join(', ') || `${s.failed} row(s)`}
                                {s.sampleErrors?.[0] ? ` — ${s.sampleErrors[0]}` : ''}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {fileFailures.length > 0 && (
                        <div className="text-sm text-amber-900">
                          <p className="font-medium">Files not restored:</p>
                          <ul className="list-disc pl-5 space-y-1 mt-1">
                            {fileFailures.map(([t, v]) => (
                              <li key={t}><span className="font-mono">{t}</span>: {v.failed} file(s)</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Cross-host restores mint a NEW recovery key for this server.
                    It is shown exactly once — losing it means losing the
                    headless .env-recovery path, so it must never be silently
                    dropped here. */}
                {typeof restoreResult['recoveryKey'] === 'string' && restoreResult['recoveryKey'] && (
                  <div className="bg-amber-50 border-2 border-amber-300 rounded-lg p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5 text-amber-600" />
                      <span className="font-semibold text-amber-900">Save your NEW recovery key</span>
                    </div>
                    <p className="text-sm text-amber-900/80">
                      This server issued a new recovery key during the restore. It is displayed{' '}
                      <strong>only this once</strong> — store it with your other credentials before continuing.
                    </p>
                    <p className="font-mono text-lg tracking-wider bg-white border border-amber-200 rounded p-3 break-all select-all">
                      {String(restoreResult['recoveryKey'])}
                    </p>
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        try { await navigator.clipboard.writeText(String(restoreResult['recoveryKey'])); } catch { /* ignore */ }
                      }}
                    >
                      Copy to clipboard
                    </Button>
                  </div>
                )}

                {/* Same-host restores carry the original .env.recovery back
                    from the bundle — the key the operator already saved
                    keeps working, so there is nothing new to write down. */}
                {restoreResult['recoveryKeyPreserved'] === true && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start gap-2">
                    <ShieldCheck className="h-5 w-5 text-green-600 mt-0.5" />
                    <p className="text-sm text-green-900">
                      Your existing recovery key remains valid — the recovery file was restored from the backup.
                      No new key was issued.
                    </p>
                  </div>
                )}

                {/* Cross-host credential recovery outcome. */}
                {(() => {
                  const cr = restoreResult['credentialRecovery'] as
                    { attempted: boolean; reencrypted: number; error?: string } | null | undefined;
                  const crossHost = restoreResult['crossHostRestore'] === true;
                  if (cr?.attempted && !cr.error) {
                    return (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start gap-2">
                        <ShieldCheck className="h-5 w-5 text-green-600 mt-0.5" />
                        <p className="text-sm text-green-900">
                          Restored credentials re-encrypted for this server ({cr.reencrypted} value{cr.reencrypted === 1 ? '' : 's'}).
                          Your API keys, email, and SMS settings are ready to use.
                        </p>
                      </div>
                    );
                  }
                  if (cr?.attempted && cr.error) {
                    return (
                      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-2">
                        <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5" />
                        <p className="text-sm text-amber-900">
                          Automatic credential recovery didn&apos;t complete ({cr.error}). Your credentials
                          were restored but need re-encrypting — retry in <strong>Admin → Installation Security</strong> with your recovery key.
                        </p>
                      </div>
                    );
                  }
                  if (crossHost && !cr) {
                    return (
                      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-2">
                        <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5" />
                        <p className="text-sm text-amber-900">
                          This backup came from a different server, so your saved credentials (API keys, email, SMS)
                          are encrypted under that server&apos;s key. Re-run with your recovery key, or restore them in{' '}
                          <strong>Admin → Installation Security</strong>.
                        </p>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* The database restore committed but the sentinel/marker could
                    not be written (typically /data not writable). Data is safe;
                    say exactly that instead of implying the restore failed. */}
                {(() => {
                  const fin = restoreResult['finalization'] as { ok: boolean; error: string | null } | undefined;
                  if (!fin || fin.ok) return null;
                  return (
                    <div className="bg-amber-50 border-2 border-amber-300 rounded-lg p-4 flex items-start gap-2">
                      <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                      <div className="text-sm text-amber-900 space-y-1">
                        <p className="font-semibold">Your data is restored, but the installation sentinel could not be written.</p>
                        <p>
                          Fix the permissions on the <code>/data</code> volume (the container runs as UID 1001) and restart the
                          api container — the sentinel is regenerated automatically at boot. No recovery key was issued; create
                          one afterwards in <strong>Admin → Installation Security</strong>.
                        </p>
                        {fin.error && <p className="font-mono text-xs break-all">{fin.error}</p>}
                      </div>
                    </div>
                  );
                })()}

                {restoreResult['keysRotatedSinceBackup'] === true && (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-2">
                    <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                    <p className="text-sm text-amber-900">
                      This is the same server, but its encryption keys differ from the ones the backup was taken under
                      (a key rotation happened after the backup). The old recovery key no longer matches this server; a
                      new one was issued above.
                    </p>
                  </div>
                )}

                {/* Users whose authenticator (TOTP) secrets cannot be decrypted
                    here are locked out at the 2FA step — including, usually, the
                    super admin. Offer the fix NOW, before the login page. */}
                {(() => {
                  const locked = (restoreResult['tfaLockedUsers'] as { email: string; isSuperAdmin: boolean }[] | undefined) ?? [];
                  const unreadable = (restoreResult['checklist'] as Record<string, { status: string }> | undefined)?.['encryption']?.status === 'warning';
                  if (locked.length === 0 && !unreadable) return null;
                  const runId = restoreRunId ?? sessionStorage.getItem(RESTORE_RUN_STORAGE_KEY);
                  return (
                    <div className="bg-red-50 border-2 border-red-300 rounded-lg p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5 text-red-600" />
                        <span className="font-semibold text-red-900">
                          {locked.length === 0
                            ? 'Enter the recovery key of the old server'
                            : `${locked.length} account${locked.length === 1 ? '' : 's'} with authenticator 2FA cannot sign in yet`}
                        </span>
                      </div>
                      {locked.length === 0 ? (
                      <p className="text-sm text-red-900/80">
                        Your books are restored, but the stored bank, e-mail and storage credentials, and the passphrase for
                        scheduled backups, can only be read with the old server&apos;s key. Until you enter it, bank feeds and
                        scheduled backups do not run.
                      </p>
                      ) : (
                      <p className="text-sm text-red-900/80">
                        Their authenticator secrets were encrypted under the backup server&apos;s key and cannot be read on
                        this server. The password step would succeed and every code would then be rejected. Enter the{' '}
                        <strong>recovery key from the original server</strong> to re-encrypt them (and all other restored
                        credentials) before going to the login page.
                      </p>
                      )}
                      <ul className="text-sm text-red-900 list-disc pl-5">
                        {locked.map((u) => (
                          <li key={u.email}>
                            {u.email}{u.isSuperAdmin ? ' (super admin)' : ''}
                          </li>
                        ))}
                      </ul>
                      {runId ? (
                        <div className="space-y-2">
                          <Input
                            label="Original recovery key"
                            value={postRestoreKey}
                            onChange={(e) => setPostRestoreKey(e.target.value)}
                            placeholder="RKVMB-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
                            autoComplete="off"
                            spellCheck={false}
                          />
                          {postRestoreError && <p className="text-sm text-red-700">{postRestoreError}</p>}
                          <Button
                            loading={postRestoreRecovering}
                            disabled={!postRestoreKey.trim()}
                            onClick={async () => {
                              setPostRestoreRecovering(true);
                              setPostRestoreError('');
                              try {
                                const view = await setupFetch<RestoreRunView>(
                                  `/restore/runs/${encodeURIComponent(runId)}/recover-credentials`,
                                  { method: 'POST', body: JSON.stringify({ recoveryKey: postRestoreKey.trim() }) },
                                );
                                if (view.result) setRestoreResult(view.result);
                                setPostRestoreKey('');
                              } catch (err) {
                                setPostRestoreError(err instanceof Error ? err.message : 'Credential recovery failed');
                              } finally {
                                setPostRestoreRecovering(false);
                              }
                            }}
                          >
                            Re-encrypt credentials and 2FA secrets
                          </Button>
                        </div>
                      ) : (
                        <p className="text-sm text-red-900">
                          Fix this from a shell: <code>docker compose exec api npx tsx scripts/disable-2fa.ts</code> for the
                          affected accounts, or run credential recovery in Admin → Installation Security after signing in
                          with an account that has no authenticator 2FA.
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Checklist */}
                {restoreResult['checklist'] != null && (
                  <RestoreChecklist items={restoreResult['checklist'] as Record<string, { status: string; message: string }>} />
                )}

                <SettingsToPutBack settings={(restoreResult['settingsToPutBack'] as SettingToPutBack[] | undefined) ?? []} />

                <div className="pt-4 border-t border-gray-100">
                  {restoreResult['needsAdminUser'] === true ? (
                    <div className="space-y-2">
                      <p className="text-sm text-gray-600">
                        This backup contained no user accounts. Create the admin account next — it will be given owner
                        access to the restored data.
                      </p>
                      <Button
                        onClick={() => {
                          setAdoptMode(true);
                          setAdoptTenantCount(Number(restoreResult['tenants_restored'] ?? 0) || 0);
                          setRestoreResult(null);
                          setRestoreMode(false);
                          setStep(1);
                        }}
                      >
                        Create the admin account <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant={((restoreResult['tfaLockedUsers'] as unknown[] | undefined)?.length ?? 0) > 0 ? 'secondary' : 'primary'}
                      onClick={() => navigate('/login')}
                    >
                      {((restoreResult['tfaLockedUsers'] as unknown[] | undefined)?.length ?? 0) > 0 ? 'Go to Login anyway' : 'Go to Login'}
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* Step 1: Admin & Company (combined). Everything a non-technical
                user needs to type lives here. Database, ports, security keys,
                and Redis all sit behind the Advanced expander on the Review
                step and are pre-populated from install.sh defaults. */}
            {step === 1 && (
              <div className="space-y-6">
                {adoptMode && (
                  <div className="bg-primary-50 border border-primary-200 rounded-lg p-3 flex items-start gap-2">
                    <ShieldCheck className="h-5 w-5 text-primary-600 mt-0.5 shrink-0" />
                    <p className="text-sm text-primary-900">
                      Restored company data was found on this server. This admin account will be given owner
                      access to it; the restored chart of accounts and settings are kept as they are.
                    </p>
                  </div>
                )}
                {/* Admin section */}
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold text-gray-800">Your admin account</h2>
                  <p className="text-sm text-gray-500">
                    This is the account you&apos;ll use to sign in. You can add more users later
                    from Settings → Team.
                  </p>
                  <Input
                    label="Email"
                    type="email"
                    value={form.adminEmail}
                    onChange={set('adminEmail')}
                    required
                    autoComplete="email"
                  />
                  <Input
                    label="Your name"
                    value={form.adminDisplayName}
                    onChange={set('adminDisplayName')}
                    required
                    autoComplete="name"
                  />
                  <div className="space-y-1">
                    <label className="block text-sm font-medium text-gray-700">Password (12+ characters)</label>
                    <div className="relative">
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        value={form.adminPassword}
                        onChange={set('adminPassword')}
                        minLength={12}
                        autoComplete="new-password"
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword(!showAdminPassword)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {form.adminPassword && (() => {
                      // Four-segment strength meter. `level` 0 = empty (not
                      // shown), 1 = weak, 4 = strong. Colors match the
                      // score helper so a Strong password paints all four
                      // segments green. Hints list tells the user exactly
                      // what's still missing.
                      const score = scorePassword(form.adminPassword);
                      if (score.level === 0) return null;
                      const barColor = {
                        gray: 'bg-gray-300',
                        red: 'bg-red-500',
                        orange: 'bg-orange-500',
                        yellow: 'bg-yellow-500',
                        green: 'bg-green-500',
                      }[score.color];
                      const textColor = {
                        gray: 'text-gray-500',
                        red: 'text-red-600',
                        orange: 'text-orange-600',
                        yellow: 'text-yellow-700',
                        green: 'text-green-700',
                      }[score.color];
                      return (
                        <div className="space-y-1 pt-1" role="status" aria-live="polite">
                          <div className="flex gap-1">
                            {[1, 2, 3, 4].map((i) => (
                              <div
                                key={i}
                                className={`h-1.5 flex-1 rounded ${
                                  i <= score.level ? barColor : 'bg-gray-200'
                                }`}
                              />
                            ))}
                          </div>
                          <p className={`text-xs font-medium ${textColor}`}>{score.label}</p>
                          {score.hints.length > 0 && (
                            <ul className="text-xs text-gray-500 list-disc ml-4 space-y-0.5">
                              {score.hints.map((h) => (
                                <li key={h}>{h}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  <Input
                    label="Confirm password"
                    type="password"
                    value={form.adminPasswordConfirm}
                    onChange={set('adminPasswordConfirm')}
                    autoComplete="new-password"
                    error={
                      form.adminPasswordConfirm && form.adminPassword !== form.adminPasswordConfirm
                        ? 'Passwords do not match'
                        : undefined
                    }
                  />
                  <Button variant="secondary" onClick={handleGenerateAdminPassword}>
                    <RefreshCw className="h-4 w-4 mr-1" /> Generate a strong password
                  </Button>
                </div>

                {/* Company section (not shown when adopting restored data —
                    the restored companies already exist) */}
                {!adoptMode && (
                <div className="pt-4 border-t border-gray-200 space-y-4">
                  <h2 className="text-lg font-semibold text-gray-800">Your company</h2>
                  <p className="text-sm text-gray-500">
                    This information appears on invoices and reports. You can update it later
                    from Settings → Company.
                  </p>
                  <Input
                    label="Business name"
                    value={form.businessName}
                    onChange={set('businessName')}
                    required
                    autoComplete="organization"
                  />
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Entity type</label>
                    <select
                      value={form.entityType}
                      onChange={set('entityType')}
                      className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    >
                      <option value="sole_prop">Sole Proprietorship</option>
                      <option value="single_member_llc">Single Member LLC</option>
                      <option value="s_corp">S Corporation</option>
                      <option value="c_corp">C Corporation</option>
                      <option value="partnership">Partnership</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Business type</label>
                    <select value={form.businessType} onChange={set('businessType')}
                      className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                      {businessTypeOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                    <p className="text-xs text-gray-500 mt-1">Determines the chart of accounts we&apos;ll create for you.</p>
                    {/* Preview the accounts this template creates so the
                        user can compare before committing. Account names
                        and category counts come from the same constant the
                        backend seeds from, so what shows here is what they
                        actually get. */}
                    {(() => {
                      const preview = coaPreviewForBusinessType(form.businessType);
                      if (!preview) return null;
                      return (
                        <div className="mt-2 rounded-md border border-gray-200 bg-gray-50 p-3 space-y-2">
                          <p className="text-xs font-medium text-gray-700">
                            We&apos;ll create {preview.total} accounts for you, including:
                          </p>
                          <ul className="flex flex-wrap gap-1">
                            {preview.sample.map((name) => (
                              <li
                                key={name}
                                className="text-xs px-2 py-0.5 rounded-full bg-white border border-gray-200 text-gray-700"
                              >
                                {name}
                              </li>
                            ))}
                          </ul>
                          <p className="text-[11px] text-gray-500">
                            Categories:{' '}
                            {Object.entries(preview.byCategory)
                              .map(([cat, count]) => `${count} ${cat.toLowerCase()}`)
                              .join(' · ')}
                          </p>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="pt-2 border-t border-gray-100">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.createDemoCompany}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, createDemoCompany: e.target.checked }))
                        }
                        className="mt-1 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <div>
                        <div className="text-sm font-medium text-gray-700">
                          Also create a demo company with sample data
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          Spins up a second company called <strong>Demo Bookkeeping Co</strong> with
                          ~200 realistic transactions so you can explore the app without touching
                          your real books. You can delete it any time from Settings → Team.
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
                )}
              </div>
            )}

            {/* Step 2: Email (optional — unchanged behavior, renumbered) */}
            {step === 2 && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-gray-800">Email (optional)</h2>
                <p className="text-sm text-gray-500">
                  Connect an email account so Vibe MyBooks can send invoices and payment
                  reminders. You can skip this and configure it later from Settings → Email.
                </p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.skipEmail}
                    onChange={setChecked('skipEmail')}
                    className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                  <span className="text-sm text-gray-700">Skip email for now</span>
                </label>

                {!form.skipEmail && (
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Provider preset</label>
                      <select
                        value={form.smtpPreset}
                        onChange={handleSmtpPresetChange}
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                      >
                        <option value="gmail">Gmail (smtp.gmail.com:587)</option>
                        <option value="outlook">Outlook (smtp-mail.outlook.com:587)</option>
                        <option value="sendgrid">SendGrid (smtp.sendgrid.net:587)</option>
                        <option value="custom">Custom</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="col-span-2">
                        <Input label="SMTP host" value={form.smtpHost} onChange={set('smtpHost')} />
                      </div>
                      <Input label="Port" value={form.smtpPort} onChange={set('smtpPort')} type="number" />
                    </div>
                    <Input label="Username" value={form.smtpUser} onChange={set('smtpUser')} />
                    <div className="space-y-1">
                      <label className="block text-sm font-medium text-gray-700">Password</label>
                      <div className="relative">
                        <input
                          type={showSmtpPass ? 'text' : 'password'}
                          value={form.smtpPass}
                          onChange={set('smtpPass')}
                          className="block w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSmtpPass(!showSmtpPass)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                        >
                          {showSmtpPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <Input label="From address" value={form.smtpFrom} onChange={set('smtpFrom')} type="email" />
                    <div className="flex items-center gap-3">
                      <Button variant="secondary" onClick={handleTestSmtp} loading={smtpTestStatus === 'testing'} disabled={!form.adminEmail}>
                        Send test email
                      </Button>
                      {smtpTestStatus === 'success' && (
                        <span className="flex items-center gap-1 text-sm text-green-600">
                          <CheckCircle className="h-4 w-4" /> Test email sent to {form.adminEmail}
                        </span>
                      )}
                      {smtpTestStatus === 'error' && (
                        <span className="text-sm text-red-600">{smtpTestError ? friendlyError(smtpTestError) : 'SMTP test failed'}</span>
                      )}
                    </div>
                    {!form.adminEmail && (
                      <p className="text-xs text-gray-500">
                        The test email is sent to your admin address — go back to step 1 and enter
                        your email first.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Review + Advanced expander. The Advanced panel contains
                the three old steps (Database, Network, Security) for operators
                who need to change defaults. Non-technical users never open it. */}
            {step === 3 && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-gray-800">Review and finish</h2>
                <p className="text-sm text-gray-500">
                  Here&apos;s a summary of what we&apos;ll set up. Save your admin credentials
                  before clicking Complete Setup.
                </p>

                {/* Admin */}
                <div className="border border-gray-200 rounded-lg p-4 space-y-1">
                  <h3 className="text-sm font-semibold text-gray-700">Admin account</h3>
                  <p className="text-sm text-gray-600">{form.adminEmail || '(not set)'}</p>
                  <p className="text-sm text-gray-600">{form.adminDisplayName || '(not set)'}</p>
                  <p className="text-sm text-gray-500">Password: {masked(form.adminPassword)}</p>
                </div>

                {/* Company */}
                <div className="border border-gray-200 rounded-lg p-4 space-y-1">
                  <h3 className="text-sm font-semibold text-gray-700">Company</h3>
                  {adoptMode ? (
                    <p className="text-sm text-gray-600">
                      Restored data — the admin account will be linked to the{' '}
                      {adoptTenantCount > 0 ? `${adoptTenantCount} existing compan${adoptTenantCount === 1 ? 'y' : 'ies'}` : 'existing companies'}.
                      No new company or chart of accounts is created.
                    </p>
                  ) : (
                    <>
                      <p className="text-sm text-gray-600">{form.businessName || '(not set)'}</p>
                      <p className="text-sm text-gray-500">
                        {entityTypeLabels[form.entityType] || form.entityType}
                      </p>
                    </>
                  )}
                </div>

                {/* Email */}
                <div className="border border-gray-200 rounded-lg p-4 space-y-1">
                  <h3 className="text-sm font-semibold text-gray-700">Email</h3>
                  {form.skipEmail ? (
                    <p className="text-sm text-gray-500 italic">Skipped — configure later in Settings → Email.</p>
                  ) : (
                    <>
                      <p className="text-sm text-gray-600">{form.smtpHost}:{form.smtpPort}</p>
                      <p className="text-sm text-gray-500">From: {form.smtpFrom}</p>
                    </>
                  )}
                </div>

                {/* Security — summary tile (details live under Advanced) */}
                <div className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <h3 className="text-sm font-semibold text-gray-700">Security keys generated</h3>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Encryption keys for tokens, backups, and Plaid are ready. Print or save them
                    from the button below before you finish.
                  </p>
                </div>

                {/* Print credentials (no .txt download — those linger on disk). */}
                <div className="pt-2 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => {
                      handlePrintCredentials();
                      setCredentialsActionFired(true);
                    }}>
                      <Download className="h-4 w-4 mr-1" /> Print credentials
                    </Button>
                    <Button variant="secondary" onClick={async () => {
                      await copyCredentialsToClipboard();
                      setCredentialsActionFired(true);
                    }}>
                      Copy to clipboard
                    </Button>
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={savedCredentials}
                      onChange={(e) => setSavedCredentials(e.target.checked)}
                      disabled={!credentialsActionFired}
                      className="mt-1 rounded border-gray-300 text-primary-600 focus:ring-primary-500 disabled:opacity-50"
                    />
                    <span className={`text-sm ${credentialsActionFired ? 'text-gray-700' : 'text-gray-400'}`}>
                      I have saved my admin password somewhere safe.
                      {!credentialsActionFired && ' (Click Print or Copy first.)'}
                    </span>
                  </label>
                </div>

                {/* Advanced expander — Database, Network, Security fields. */}
                <div className="pt-4 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((v) => !v)}
                    className="flex items-center gap-2 text-sm font-medium text-gray-700 hover:text-gray-900"
                  >
                    <ChevronRight className={`h-4 w-4 transition-transform ${advancedOpen ? 'rotate-90' : ''}`} />
                    Advanced settings
                    <span className="text-xs text-gray-500 font-normal">
                      (database, ports, encryption keys — auto-configured, most users can skip)
                    </span>
                  </button>

                  {advancedOpen && (
                    <div className="mt-4 space-y-6 border border-gray-200 rounded-lg p-4 bg-gray-50">
                      {/* Database */}
                      <div className="space-y-3">
                        <h4 className="text-sm font-semibold text-gray-700">Database</h4>
                        {dbPasswordAutoDetected && (
                          <p className="text-xs text-green-700 flex items-center gap-1">
                            <CheckCircle className="h-3.5 w-3.5" />
                            Auto-detected from your Docker install.
                          </p>
                        )}
                        <div className="grid grid-cols-2 gap-3">
                          <Input label="Host" value={form.dbHost} onChange={set('dbHost')} />
                          <Input label="Port" value={form.dbPort} onChange={set('dbPort')} type="number" />
                        </div>
                        <Input label="Database name" value={form.dbName} onChange={set('dbName')} />
                        <Input label="Username" value={form.dbUser} onChange={set('dbUser')} />
                        <div className="space-y-1">
                          <label className="block text-sm font-medium text-gray-700">Password</label>
                          <div className="relative">
                            <input
                              type={showDbPassword ? 'text' : 'password'}
                              value={form.dbPassword}
                              onChange={set('dbPassword')}
                              className="block w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => setShowDbPassword(!showDbPassword)}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                              {showDbPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Button variant="secondary" onClick={handleTestDatabase} loading={dbTestStatus === 'testing'}>
                            Test connection
                          </Button>
                          {dbTestStatus === 'success' && (
                            <span className="flex items-center gap-1 text-sm text-green-600">
                              <CheckCircle className="h-4 w-4" /> Connected
                            </span>
                          )}
                          {dbTestStatus === 'error' && (
                            <span className="text-sm text-red-600">{friendlyError(dbTestError)}</span>
                          )}
                        </div>
                      </div>

                      {/* Network / Ports */}
                      <div className="space-y-3 pt-3 border-t border-gray-200">
                        <h4 className="text-sm font-semibold text-gray-700">Ports</h4>
                        <div className="grid grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">API</label>
                            <input type="number" value={form.apiPort}
                              onChange={(e) => { set('apiPort')(e); setPortStatus((p) => ({ ...p, api: 'idle' })); }}
                              onBlur={() => checkPort(form.apiPort, 'api')}
                              className="block w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
                            {portStatus['api'] === 'in_use' && <span className="text-xs text-red-600">In use</span>}
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Frontend</label>
                            <input type="number" value={form.frontendPort}
                              onChange={(e) => { set('frontendPort')(e); setPortStatus((p) => ({ ...p, frontend: 'idle' })); }}
                              onBlur={() => checkPort(form.frontendPort, 'frontend')}
                              className="block w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
                            {portStatus['frontend'] === 'in_use' && <span className="text-xs text-red-600">In use</span>}
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Redis</label>
                            <input type="number" value={form.redisPort}
                              onChange={(e) => { set('redisPort')(e); setPortStatus((p) => ({ ...p, redis: 'idle' })); }}
                              onBlur={() => checkPort(form.redisPort, 'redis')}
                              className="block w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
                            {portStatus['redis'] === 'in_use' && <span className="text-xs text-red-600">In use</span>}
                          </div>
                        </div>
                      </div>

                      {/* Security keys */}
                      <div className="space-y-3 pt-3 border-t border-gray-200">
                        <h4 className="text-sm font-semibold text-gray-700">Security keys</h4>
                        <p className="text-xs text-gray-500">
                          Generated for you. Keep them safe — they&apos;re in the Print/Copy output above.
                        </p>
                        <div className="space-y-1">
                          <label className="block text-xs font-medium text-gray-700">JWT secret</label>
                          <div className="relative">
                            <input
                              type={showJwtSecret ? 'text' : 'password'}
                              value={form.jwtSecret}
                              onChange={set('jwtSecret')}
                              className="block w-full rounded-lg border border-gray-300 px-3 py-1.5 pr-10 text-xs font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => setShowJwtSecret(!showJwtSecret)}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                              {showJwtSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="block text-xs font-medium text-gray-700">Backup encryption key</label>
                          <div className="relative">
                            <input
                              type={showBackupKey ? 'text' : 'password'}
                              value={form.backupKey}
                              onChange={set('backupKey')}
                              className="block w-full rounded-lg border border-gray-300 px-3 py-1.5 pr-10 text-xs font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => setShowBackupKey(!showBackupKey)}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                              {showBackupKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>
                        <Button variant="secondary" size="sm" onClick={handleGenerateSecrets}>
                          <RefreshCw className="h-4 w-4 mr-1" /> Regenerate all keys
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Finalizing step (hidden from the progress bar) */}
            {step === FINALIZING_STEP && (
              <div className="space-y-6 py-4">
                <h2 className="text-lg font-semibold text-gray-800 text-center">
                  {finalizeStatus === 'done' ? 'Setup Complete!' : 'Setting up Vibe MyBooks...'}
                </h2>

                <div className="space-y-3">
                  {finalizeSteps.map((s, i) => (
                    <div key={i} className="flex items-center gap-3">
                      {s.status === 'done' && (
                        <CheckCircle className="h-5 w-5 text-green-500 flex-shrink-0" />
                      )}
                      {s.status === 'active' && (
                        <LoadingSpinner size="sm" />
                      )}
                      {s.status === 'pending' && (
                        <div className="h-5 w-5 rounded-full border-2 border-gray-300 flex-shrink-0" />
                      )}
                      {s.status === 'error' && (
                        <div className="h-5 w-5 rounded-full bg-red-500 flex items-center justify-center flex-shrink-0">
                          <span className="text-white text-xs font-bold">!</span>
                        </div>
                      )}
                      <span
                        className={`text-sm ${
                          s.status === 'done'
                            ? 'text-green-700'
                            : s.status === 'active'
                              ? 'text-gray-900 font-medium'
                              : s.status === 'error'
                                ? 'text-red-600'
                                : 'text-gray-400'
                        }`}
                      >
                        {s.label}
                      </span>
                    </div>
                  ))}
                </div>

                {finalizeError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                    {friendlyError(finalizeError)}
                  </div>
                )}

                {finalizeStatus === 'done' && (
                  <div className="pt-4 space-y-5">
                    {recoveryKey && (
                      <div className="rounded-lg border-2 border-amber-400 bg-amber-50 p-5 space-y-4">
                        <div className="flex items-start gap-3">
                          <ShieldCheck className="h-6 w-6 text-amber-600 flex-shrink-0 mt-0.5" />
                          <div>
                            <h3 className="font-bold text-amber-900">Recovery Key — save this now</h3>
                            <p className="text-sm text-amber-800 mt-1">
                              This key is the only way to recover your installation if you lose the
                              contents of <code className="bg-amber-100 px-1 rounded">/data/config/.env</code>.
                              It will be shown exactly once and never stored in plaintext on the server.
                            </p>
                          </div>
                        </div>

                        <div className="bg-white border border-amber-300 rounded p-4">
                          <p className="font-mono text-xl tracking-wider text-center text-gray-900 select-all break-all">
                            {recoveryKey}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="secondary"
                            onClick={async () => {
                              try { await navigator.clipboard.writeText(recoveryKey); } catch { /* ignore */ }
                              setRecoveryKeyActionFired(true);
                            }}
                          >
                            Copy to Clipboard
                          </Button>
                          <Button
                            variant="secondary"
                            onClick={() => {
                              const win = window.open('', '_blank', 'width=500,height=400');
                              if (!win) return;
                              win.document.write(
                                `<html><head><title>Recovery Key</title></head>` +
                                  `<body style="font-family:monospace;padding:2em;">` +
                                  `<h2>Recovery Key</h2>` +
                                  `<p>Installation date: ${new Date().toLocaleString()}</p>` +
                                  `<p style="font-size:1.5em;letter-spacing:0.1em;background:#fef3c7;padding:1em;border:2px solid #f59e0b;">${recoveryKey}</p>` +
                                  `<p>Keep this in a secure location. It is the only way to recover your .env file if it is lost.</p>` +
                                  `</body></html>`,
                              );
                              win.document.close();
                              win.print();
                              setRecoveryKeyActionFired(true);
                            }}
                          >
                            Print
                          </Button>
                        </div>

                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={recoveryKeySaved}
                            onChange={(e) => setRecoveryKeySaved(e.target.checked)}
                            disabled={!recoveryKeyActionFired}
                            className="mt-1 rounded border-amber-400 text-amber-600 focus:ring-amber-500 disabled:opacity-50"
                          />
                          <span className={`text-sm ${recoveryKeyActionFired ? 'text-amber-900' : 'text-amber-900/60'}`}>
                            I have saved this recovery key in a secure location. I understand it will
                            not be shown again, and that losing it along with my <code>.env</code> file
                            means encrypted data (Plaid tokens, 2FA secrets) becomes unrecoverable.
                            {!recoveryKeyActionFired && ' (Click Copy or Print first.)'}
                          </span>
                        </label>
                      </div>
                    )}

                    <div className="text-center">
                      <p className="text-sm text-gray-600 mb-4">
                        Your Vibe MyBooks installation is ready. You can now log in with your admin
                        credentials.
                      </p>
                      <Button
                        onClick={async () => {
                          // F22: acknowledge the pending key server-side so a
                          // refresh of the wizard URL no longer shows the
                          // recovery screen.
                          const claimToken = localStorage.getItem(RECOVERY_CLAIM_STORAGE_KEY);
                          if (recoveryKey && pendingInstallationId && claimToken) {
                            try {
                              await fetch(`${SETUP_API}/acknowledge-recovery-key`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ installationId: pendingInstallationId, claimToken }),
                              });
                            } catch {
                              // Non-fatal — TTL will clean up.
                            }
                          }
                          try { localStorage.removeItem(RECOVERY_CLAIM_STORAGE_KEY); } catch { /* ignore */ }
                          navigate('/login');
                        }}
                        disabled={!!recoveryKey && (!recoveryKeySaved || !recoveryKeyActionFired)}
                      >
                        {recoveryKey && (!recoveryKeySaved || !recoveryKeyActionFired)
                          ? 'Save and confirm the key first'
                          : 'Go to Login'}
                      </Button>
                    </div>
                  </div>
                )}

                {finalizeStatus === 'error' && (
                  <div className="text-center pt-2">
                    <Button variant="secondary" onClick={handleFinalize}>
                      Retry
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Navigation buttons — hidden on the Welcome step (it has its
                own New Install / Restore buttons) and on the hidden
                Finalizing phase (which has its own "Go to Login" / "Retry"
                controls). Shown on the intermediate steps with Back + Next,
                and on Review with Back + Complete Setup. */}
            {step < FINALIZING_STEP && step > 0 && !restoreMode && !restoreResult && (
              <div className="flex justify-between mt-6 pt-4 border-t border-gray-100">
                <Button variant="secondary" onClick={handleBack}>
                  Back
                </Button>
                <Button onClick={handleNext} disabled={!canProceed()}>
                  {step === 3 ? 'Complete Setup' : 'Next'}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
