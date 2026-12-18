// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { AlertTriangle, ClipboardList, Eye, EyeOff } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export type BackupContains = 'full' | 'database' | 'company' | 'unknown';

const CONTAINS: Record<BackupContains, { label: string; note: string; tone: string }> = {
  full: { label: 'Full system', note: 'Everything: all companies, users, settings and documents.', tone: 'bg-green-100 text-green-800' },
  database: { label: 'Database only', note: 'All companies, users and settings, but no documents.', tone: 'bg-amber-100 text-amber-800' },
  company: { label: 'One company', note: 'A single company, without the other companies or the users.', tone: 'bg-gray-100 text-gray-700' },
  unknown: { label: 'Backup', note: '', tone: 'bg-gray-100 text-gray-700' },
};

/** Full system backups first, and the newest of each kind on top. */
export function sortBundles<T extends { contains?: BackupContains; missing?: number[]; modifiedAt: string }>(bundles: T[]): T[] {
  const rank = (b: T) => (b.missing?.length ? 10 : 0) + ['full', 'database', 'unknown', 'company'].indexOf(b.contains ?? 'unknown');
  return [...bundles].sort((a, b) => rank(a) - rank(b) || (b.modifiedAt ?? '').localeCompare(a.modifiedAt ?? ''));
}

/** Says what restoring this backup brings back, and which of its files are not there. */
export function BundleKind({ contains, missing, partCount }: { contains?: BackupContains; missing?: number[]; partCount: number }) {
  const c = CONTAINS[contains ?? 'unknown'];
  return (
    <div className="mt-1 text-xs">
      <span className={`inline-block rounded px-1.5 py-0.5 font-medium ${c.tone}`}>{c.label}</span>
      {c.note && <span className="ml-2 text-gray-500">{c.note}</span>}
      {!!missing?.length && (
        <p className="mt-1 text-red-700">
          Cannot be restored: part {missing.join(', ')} of {partCount} is missing.
        </p>
      )}
    </div>
  );
}

/** The recovery key for the "on this server" and "from Backblaze" tabs. */
export function RecoveryKeyField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor="restore-recovery-key" className="block text-sm font-medium text-gray-700 mb-1">Recovery key of the old server</label>
      <input
        id="restore-recovery-key"
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="RKVMB-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
        autoComplete="off"
        spellCheck={false}
        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-500"
      />
      <p className="mt-1 text-xs text-gray-500">
        With it, bank connections, e-mail, storage keys and authenticator sign-in work at once. Without it the books and
        documents still come back, and you can enter it afterwards. Leave it blank if this is the same server.
      </p>
    </div>
  );
}

export interface SettingToPutBack { name: string; value: string; secret: boolean; differs: boolean }

/** Settings of the old server's .env file. Shown to be typed in, never applied by themselves. */
export function SettingsToPutBack({ settings }: { settings: SettingToPutBack[] }) {
  const [shown, setShown] = useState(false);
  if (settings.length === 0) return null;
  const hasSecret = settings.some((s) => s.secret);
  return (
    <section className="rounded-lg border border-gray-200 p-4 space-y-3">
      <h3 className="font-semibold text-gray-800 flex items-center gap-2"><ClipboardList className="h-5 w-5" /> Settings from the old server&apos;s .env file</h3>
      <p className="text-sm text-gray-600">
        These were set on the old server and are missing or different here. Nothing was changed. Add the ones you still
        need to this server&apos;s <code>.env</code> file and restart it. Check addresses and paths first: they may belong to the old server.
      </p>
      <ul className="max-h-72 overflow-auto rounded border border-gray-200 bg-gray-50 p-3 font-mono text-xs space-y-1">
        {settings.map((s) => (
          <li key={s.name} className="break-all">
            {s.name}={s.secret && !shown ? '••••••••' : s.value}
            {s.differs && <span className="ml-2 font-sans text-amber-700">(another value is set here)</span>}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        {hasSecret && (
          <Button variant="secondary" onClick={() => setShown(!shown)}>
            {shown ? <EyeOff className="h-4 w-4 mr-1" /> : <Eye className="h-4 w-4 mr-1" />} {shown ? 'Hide' : 'Show'} passwords and keys
          </Button>
        )}
        <Button variant="secondary" onClick={() => { void navigator.clipboard?.writeText(settings.map((s) => `${s.name}=${s.value}`).join('\n')); }}>
          Copy all
        </Button>
      </div>
      <p className="text-xs text-gray-500">This list is shown only now. It stays in the backup.</p>
    </section>
  );
}

/** Every reason why the restore is not complete, in the server's words. */
export function RestoreWarnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm text-amber-900">
      {warnings.map((w) => (
        <li key={w} className="flex items-start gap-2"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" /> {w}</li>
      ))}
    </ul>
  );
}
