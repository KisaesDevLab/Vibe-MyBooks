// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useId, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, BadgeCheck, ExternalLink, Upload } from 'lucide-react';
import {
  useAdminLicense, useRemoveLicenseKey, useSaveLicenseKey, useSetProSeat, type LicenseAdmin, type LicensePerson,
} from '../../api/hooks/useLicense';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

/** The longest text the server takes; a key is far shorter. */
const MAX_KEY_TEXT = 8192;
/** The date a key carries when every later version is free. */
const ALWAYS = '9999-12-31';

export function LicensePage() {
  const { data, isLoading, error } = useAdminLicense();
  if (isLoading) return <LoadingSpinner className="py-12" />;
  if (error || !data) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">The license could not be loaded. {error?.message}</div>
      </div>
    );
  }
  return (
    <div className="space-y-6 p-2 sm:p-6">
      <div className="flex items-center gap-3">
        <BadgeCheck className="h-6 w-6 text-gray-700" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-gray-900">License</h1>
      </div>
      {data.asks ? <Asking data={data} /> : (
        <p className="text-sm text-gray-700">This version of Vibe MyBooks doesn&rsquo;t need a license key. Everything in it is on.</p>
      )}
    </div>
  );
}

function Asking({ data }: { data: LicenseAdmin }) {
  return (
    <>
      {data.problems.map((p) => <Banner key={p} tone="error">{p}</Banner>)}
      {data.notice && <Banner tone={data.notice.tone}>{data.notice.text}</Banner>}
      <Summary data={data} />
      <KeyForm data={data} />
      <Seats data={data} />
      <p className="max-w-2xl text-xs text-gray-500">
        A license covers creating and managing Client Portal logins, the Report Builder and the Tax Estimator.
        Bookkeeping, bank feeds, reports, imports, exports and backups are always free, and clients always keep what you
        shared with them. MyBooks checks the key on this server and sends nothing to anyone.
      </p>
    </>
  );
}

function Banner({ tone, children }: { tone: 'warning' | 'error'; children: ReactNode }) {
  const color = tone === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800';
  return (
    <div role="status" className={`flex max-w-3xl items-start gap-3 rounded-lg border p-4 text-sm ${color}`}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0">{children}</p>
    </div>
  );
}

function Card({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  return (
    <section className="max-w-3xl rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-4 sm:px-6">
        <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
        {side}
      </div>
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  );
}

/** A calendar date from the key ("2027-01-05") in words, whatever the browser's time zone. */
function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
}
const daysLeft = (n: number) => (n === 1 ? '1 day left' : `${n} days left`);

function Summary({ data }: { data: LicenseAdmin }) {
  const { key, trial, grace, seats } = data;
  const line = key?.line ?? null;
  const rows: [string, ReactNode][] = [];
  if (key) {
    rows.push(['Licensed to', key.firm_name]);
    rows.push(['Key', (
      <span key="id">
        <span className="font-mono">{key.key_id}</span>, issued {longDate(key.issued)}
        {key.source === 'file' && ' (from the key file on the server)'}
      </span>
    )]);
    rows.push(['Vibe MyBooks', line ? (line.level === 'developer' ? 'Developer' : 'Pro') : 'Not included']);
  } else {
    rows.push(['Key', 'None']);
  }
  if (line) {
    rows.push(['Pro seats', line.level === 'developer' ? 'No limit' : `${seats.used} of ${seats.limit} in use`]);
    rows.push(['Free upgrades', line.free_majors_until === ALWAYS
      ? 'Always'
      : `New versions released by ${longDate(line.free_majors_until)}`]);
  }
  if (trial?.active) rows.push(['Trial', `Ends ${longDate(trial.ends_on)} (${daysLeft(trial.days_left)})`]);
  else if (trial && !line) rows.push(['Trial', `Ended ${longDate(trial.ends_on)}`]);
  if (grace) rows.push(['Time to fix this', `Until ${longDate(grace.ends_on)} (${daysLeft(grace.days_left)})`]);
  return (
    <Card
      title="Your license"
      side={(
        <a href={data.buy_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:underline">
          Buy or change a license <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      )}
    >
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
        {rows.map(([name, value]) => (
          <div key={name} className="sm:contents">
            <dt className="text-gray-500">{name}</dt>
            <dd className="break-words font-medium text-gray-900">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function KeyForm({ data }: { data: LicenseAdmin }) {
  const save = useSaveLicenseKey();
  const remove = useRemoveLicenseKey();
  const [text, setText] = useState('');
  const [fileError, setFileError] = useState('');
  const [asking, setAsking] = useState(false);
  const inputId = useId();
  const { saved } = data;

  const send = (key: string) => {
    remove.reset();
    save.mutate(key, { onSuccess: () => setText('') });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send(text);
  };
  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // the same file can be chosen again
    if (!file) return;
    setFileError('');
    save.reset();
    if (file.size > MAX_KEY_TEXT) {
      setFileError("This file isn't a license key. Choose the .vibekey file from your firm page.");
      return;
    }
    send(await file.text());
  };
  const problem = fileError || save.error?.message || remove.error?.message;

  return (
    <Card title="License key">
      {saved && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-700">
          <p>
            {saved.key_id ? <span className="font-mono">{saved.key_id}</span> : 'A key'} was saved
            {saved.saved_by ? ` by ${saved.saved_by}` : ''} on {new Date(saved.saved_at).toLocaleDateString('en-US', { dateStyle: 'long' })}.
          </p>
          <Button variant="secondary" size="sm" onClick={() => setAsking(true)} loading={remove.isPending}>Remove key</Button>
        </div>
      )}
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor={inputId} className="block text-sm font-medium text-gray-700">
          {saved ? 'Paste a newer key' : 'Paste your key'}
        </label>
        <textarea
          id={inputId}
          value={text}
          onChange={(e) => { setText(e.target.value); setFileError(''); }}
          rows={4}
          maxLength={MAX_KEY_TEXT}
          spellCheck={false}
          autoComplete="off"
          placeholder="VMF1."
          className="block w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={save.isPending} disabled={!text.trim()}>Save key</Button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 focus-within:ring-2 focus-within:ring-primary-500 hover:bg-gray-50">
            <Upload className="h-4 w-4" aria-hidden="true" /> Upload .vibekey file
            <input type="file" accept=".vibekey,.vmf,.txt,text/plain" className="sr-only" onChange={(e) => { void upload(e); }} />
          </label>
        </div>
        {problem && <p role="alert" className="text-sm text-red-600">{problem}</p>}
        {save.isSuccess && !problem && <p role="status" className="text-sm text-green-600">The key was saved.</p>}
      </form>
      <ConfirmDialog
        open={asking}
        title="Remove the license key?"
        message="The Pro features become read-only unless the trial is still running. Nothing is deleted, and Pro seats stay as they are. You can save the key again at any time."
        confirmLabel="Remove key"
        variant="danger"
        onCancel={() => setAsking(false)}
        onConfirm={() => { setAsking(false); save.reset(); remove.mutate(); }}
      />
    </Card>
  );
}

const PAGE = 50;

function Seats({ data }: { data: LicenseAdmin }) {
  const setSeat = useSetProSeat();
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  if (data.key?.line?.level === 'developer') {
    return <Card title="Pro seats"><p className="text-sm text-gray-700">A Developer license has no seat limit. Everyone on staff can use the Pro features.</p></Card>;
  }
  const q = search.trim().toLowerCase();
  const found = data.people.filter((p) => !q || p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q));
  return (
    <Card
      title="Pro seats"
      side={<span className="text-sm text-gray-500">{data.seats.limit === null ? `${data.seats.used} in use` : `${data.seats.used} of ${data.seats.limit} in use`}</span>}
    >
      <p className="mb-4 text-sm text-gray-700">
        Staff with a seat can use the Pro features.{data.trial?.active && ' During the trial everyone can, with or without a seat.'}
      </p>
      {data.people.length > 10 && (
        <div className="mb-4"><Input label="Find a person" value={search} onChange={(e) => { setSearch(e.target.value); setShown(PAGE); }} /></div>
      )}
      <ul className="divide-y divide-gray-100">
        {found.slice(0, shown).map((p) => (
          <SeatRow
            key={p.user_id}
            person={p}
            busy={setSeat.isPending && setSeat.variables.userId === p.user_id}
            disabled={setSeat.isPending}
            onChange={(on) => setSeat.mutate({ userId: p.user_id, on })}
          />
        ))}
      </ul>
      {found.length === 0 && <p className="text-sm text-gray-500">No one matches.</p>}
      {found.length > shown && (
        <Button variant="ghost" size="sm" className="mt-3" onClick={() => setShown(shown + PAGE)}>Show more ({found.length - shown})</Button>
      )}
      {setSeat.error && <p role="alert" className="mt-3 text-sm text-red-600">{setSeat.error.message}</p>}
    </Card>
  );
}

function SeatRow({ person, busy, disabled, onChange }: {
  person: LicensePerson; busy: boolean; disabled: boolean; onChange: (on: boolean) => void;
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-3 text-sm">
      <div className="min-w-0">
        <p className="truncate font-medium text-gray-900">{person.name}</p>
        {person.email !== person.name && <p className="truncate text-gray-500">{person.email}</p>}
        {person.has_seat && (
          <p className={person.read_only ? 'text-red-600' : 'text-green-600'}>{person.read_only ? 'Pro seat (read-only now)' : 'Pro seat'}</p>
        )}
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="shrink-0"
        loading={busy}
        disabled={disabled}
        aria-label={person.has_seat ? `Remove the Pro seat of ${person.name}` : `Give ${person.name} a Pro seat`}
        onClick={() => onChange(!person.has_seat)}
      >
        {person.has_seat ? 'Remove seat' : 'Give seat'}
      </Button>
    </li>
  );
}
