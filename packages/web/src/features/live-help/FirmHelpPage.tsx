// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
// Firm -> Help (docs/build-plans/live-help-plan.md): the queue of clients
// asking for help, the 1-year log, and the firm's help hours. Any firm member
// reads; firm admins and staff join; firm admins change the settings.

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Bell, BellOff, Clock, Download, LifeBuoy, PhoneCall, Plus, Trash2, Users } from 'lucide-react';
import {
  LIVE_HELP_DAYS,
  LIVE_HELP_DEFAULTS,
  liveHelpSettingsSchema,
  type HelpRequestStatus,
  type LiveHelpDay,
  type LiveHelpSettings,
} from '@kis-books/shared';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { Pagination } from '../../components/ui/Pagination';
import { useToast } from '../../components/ui/Toaster';
import { API_BASE } from '../../api/client';
import { useFirm, useFirmTenants, useFirmUsers } from '../../api/hooks/useFirms';
import { FirmTabs } from '../firm/FirmTabs';
import {
  END_REASONS,
  durationText,
  logQueryString,
  minutesSince,
  useCallbackDone,
  useFirmHelpSettings,
  useHelpLog,
  useHelpQueue,
  useJoinHelp,
  useSaveFirmHelpSettings,
  type QueueItem,
} from './api';
import { notificationsAllowed, askForNotifications } from './notify';

type Tab = 'queue' | 'log' | 'settings';

export function FirmHelpPage() {
  const { firmId = '' } = useParams<{ firmId: string }>();
  const [params, setParams] = useSearchParams();
  const tab = (['queue', 'log', 'settings'].includes(params.get('tab') ?? '') ? params.get('tab') : 'queue') as Tab;
  const firm = useFirm(firmId);
  const settings = useFirmHelpSettings(firmId);

  return (
    <div className="max-w-6xl">
      <div className="flex items-center gap-2">
        <LifeBuoy className="h-6 w-6 text-gray-500" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-gray-900">{firm.data?.name ?? 'Firm'} · Help</h1>
        {settings.data && <OpenBadge enabled={settings.data.settings.enabled} openNow={settings.data.openNow} serverAllows={settings.data.serverAllowsHelp} />}
      </div>
      <FirmTabs firmId={firmId} active="help" />
      <nav className="flex gap-2 mt-4 mb-4" aria-label="Help sections">
        {(['queue', 'log', 'settings'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setParams(t === 'queue' ? {} : { tab: t })}
            className={`px-3 py-1.5 rounded-full text-sm font-medium ${tab === t ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50'}`}
            aria-current={tab === t ? 'page' : undefined}
          >
            {t === 'queue' ? 'Queue' : t === 'log' ? 'Log' : 'Settings'}
          </button>
        ))}
      </nav>
      {tab === 'queue' && <QueueTab firmId={firmId} canJoin={firm.data?.myRole === 'firm_admin' || firm.data?.myRole === 'firm_staff'} />}
      {tab === 'log' && <LogTab firmId={firmId} />}
      {tab === 'settings' && <SettingsTab firmId={firmId} />}
    </div>
  );
}

function OpenBadge({ enabled, openNow, serverAllows }: { enabled: boolean; openNow: boolean; serverAllows: boolean }) {
  const [text, cls] = !serverAllows
    ? ['Off on this server', 'bg-gray-100 text-gray-600']
    : !enabled
      ? ['Help is off', 'bg-gray-100 text-gray-600']
      : openNow
        ? ['Open now', 'bg-green-100 text-green-700']
        : ['Closed now', 'bg-amber-100 text-amber-800'];
  return <span className={`ml-2 rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{text}</span>;
}

// ── Queue ──────────────────────────────────────────────────────────────────

function QueueTab({ firmId, canJoin }: { firmId: string; canJoin: boolean }) {
  const { data, isLoading, isError, refetch } = useHelpQueue(firmId);
  const settings = useFirmHelpSettings(firmId);
  const join = useJoinHelp(firmId);
  const done = useCallbackDone(firmId);
  const navigate = useNavigate();
  const toast = useToast();
  const [now, setNow] = useState(() => Date.now());
  const [showEnded, setShowEnded] = useState(false);
  const [notify, setNotify] = useState(notificationsAllowed());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  if (isLoading) return <div className="bg-white rounded-lg border p-12 flex justify-center"><LoadingSpinner /></div>;
  if (isError || !data) return <ErrorMessage message="Could not load the help queue." onRetry={() => void refetch()} />;

  const off = settings.data && (!settings.data.settings.enabled || !settings.data.serverAllowsHelp);
  const empty = data.waiting.length + data.active.length + data.missed.length === 0;

  const onJoin = (item: QueueItem) =>
    join.mutate(item.id, {
      onSuccess: () => navigate(`/firm/${firmId}/help/session/${item.id}`),
      onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not join.'),
    });

  return (
    <div className="space-y-6">
      {off && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {settings.data?.serverAllowsHelp === false
            ? 'Screen sharing is turned off on this server, so clients cannot ask for help.'
            : <>Help is off. Clients see no Get help button until a firm admin turns it on in <Link className="underline" to="?tab=settings">Settings</Link>.</>}
        </div>
      )}
      {canJoin && notify !== 'granted' && notify !== 'unsupported' && (
        <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-700">
          <BellOff className="h-4 w-4 text-gray-400" aria-hidden="true" />
          <span className="flex-1">Allow notifications to hear about new requests while MyBooks is open in another tab.</span>
          <Button size="sm" variant="secondary" onClick={() => void askForNotifications().then(setNotify)}>
            <Bell className="h-4 w-4 mr-1" aria-hidden="true" />Allow notifications
          </Button>
        </div>
      )}

      <Section title="Waiting" count={data.waiting.length}>
        {data.waiting.length === 0 ? (
          <Empty text="No one is waiting." />
        ) : (
          data.waiting.map((w) => {
            const mins = minutesSince(w.createdAt, now);
            return (
              <Card key={w.id} accent={w.realerted ? 'border-l-red-500' : 'border-l-indigo-500'}>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-gray-900">{w.companyName}</div>
                  <div className="text-sm text-gray-600">{w.requesterName}{w.requesterRole ? ` · ${w.requesterRole}` : ''}</div>
                  <div className="text-xs text-gray-500 mt-1 flex flex-wrap gap-x-3">
                    {w.pagePath && <span>On {w.pagePath}</span>}
                    <span className={w.realerted ? 'text-red-600 font-medium' : ''}>
                      <Clock className="inline h-3 w-3 mr-0.5" aria-hidden="true" />Waiting {mins < 1 ? 'under a minute' : `${mins} min`}
                    </span>
                    <span>Expires {new Date(w.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                  </div>
                </div>
                {canJoin ? (
                  <Button onClick={() => onJoin(w)} loading={join.isPending && join.variables === w.id}>Join</Button>
                ) : (
                  <span className="text-xs text-gray-500">Read-only members cannot join</span>
                )}
              </Card>
            );
          })
        )}
      </Section>

      <Section title="In session" count={data.active.length}>
        {data.active.length === 0 ? (
          <Empty text="No sessions right now." />
        ) : (
          data.active.map((a) => (
            <Card key={a.id} accent="border-l-green-500">
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-gray-900">{a.companyName}</div>
                <div className="text-sm text-gray-600">{a.requesterName}</div>
                <div className="text-xs text-gray-500 mt-1">
                  {a.helperName} helping for {durationText(a.answeredAt, null)}
                  {a.colleagueName ? ` · with ${a.colleagueName}` : ''}
                </div>
              </div>
              <Link to={`/firm/${firmId}/help/session/${a.id}`} className="text-sm text-indigo-700 hover:underline">Open</Link>
            </Card>
          ))
        )}
      </Section>

      <Section title="Missed — call back" count={data.missed.length}>
        {data.missed.length === 0 ? (
          <Empty text="No callbacks waiting." />
        ) : (
          data.missed.map((m) => (
            <Card key={m.id} accent="border-l-amber-500">
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-gray-900">{m.companyName}</div>
                <div className="text-sm text-gray-600">
                  {m.requesterName}
                  {m.requesterEmail && <> · <a className="text-indigo-700 hover:underline" href={`mailto:${m.requesterEmail}`}>{m.requesterEmail}</a></>}
                </div>
                <p className="text-sm text-gray-800 mt-1 whitespace-pre-wrap break-words">“{m.callbackNote}”</p>
                <div className="text-xs text-gray-500 mt-1">Asked {new Date(m.createdAt).toLocaleString()}</div>
              </div>
              {canJoin && (
                <Button size="sm" variant="secondary" onClick={() => done.mutate(m.id)} loading={done.isPending && done.variables === m.id}>
                  <PhoneCall className="h-4 w-4 mr-1" aria-hidden="true" />Mark done
                </Button>
              )}
            </Card>
          ))
        )}
      </Section>

      <div>
        <button type="button" className="text-sm text-gray-600 hover:text-gray-900" onClick={() => setShowEnded((v) => !v)} aria-expanded={showEnded}>
          {showEnded ? '▾' : '▸'} Ended in the last day ({data.endedToday.length})
        </button>
        {showEnded && (
          <div className="mt-2">
            <LogTable items={data.endedToday} />
          </div>
        )}
      </div>
      {empty && !off && <p className="text-sm text-gray-500">Clients see Get help during your help hours. New requests appear here and in the sidebar badge.</p>}
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-2">
        {title} <span className="text-gray-400 font-normal">({count})</span>
      </h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function Card({ accent, children }: { accent: string; children: React.ReactNode }) {
  return <div className={`flex items-center gap-4 rounded-lg border border-gray-200 border-l-4 ${accent} bg-white p-4`}>{children}</div>;
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-500">{text}</div>;
}

// ── Log ────────────────────────────────────────────────────────────────────

const OUTCOMES: { value: '' | HelpRequestStatus; label: string }[] = [
  { value: '', label: 'Any outcome' },
  { value: 'ended', label: 'Helped' },
  { value: 'expired', label: 'Missed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'active', label: 'In session' },
  { value: 'waiting', label: 'Waiting' },
];

function outcomeText(i: QueueItem): string {
  if (i.status === 'ended') return i.answeredAt ? 'Helped' : 'Ended';
  if (i.status === 'expired') return i.callbackDoneAt ? 'Missed · called back' : i.callbackAt ? 'Missed · callback asked' : 'Missed';
  if (i.status === 'cancelled') return 'Cancelled';
  return i.status === 'active' ? 'In session' : 'Waiting';
}

function LogTab({ firmId }: { firmId: string }) {
  const [filters, setFilters] = useState({ from: '', to: '', tenantId: '', staffUserId: '', outcome: '' as '' | HelpRequestStatus });
  const [page, setPage] = useState({ limit: 50, offset: 0 });
  const query = useMemo(() => ({
    from: filters.from || undefined,
    to: filters.to || undefined,
    tenantId: filters.tenantId || undefined,
    staffUserId: filters.staffUserId || undefined,
    outcome: filters.outcome || undefined,
    ...page,
  }), [filters, page]);
  const { data, isLoading, isError, refetch } = useHelpLog(firmId, query);
  const tenants = useFirmTenants(firmId);
  const staff = useFirmUsers(firmId);
  const toast = useToast();
  const set = (k: keyof typeof filters, v: string) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage((p) => ({ ...p, offset: 0 }));
  };

  const downloadCsv = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`${API_BASE}/firms/${firmId}/help/log.csv?${logQueryString({ ...query, limit: undefined, offset: undefined })}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Could not export the log.');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = 'help-log.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not export the log.');
    }
  };

  const field = 'border border-gray-300 rounded-md px-2 py-1.5 text-sm';
  return (
    <div>
      <div className="flex flex-wrap items-end gap-2 mb-3">
        <label className="text-xs text-gray-600">From<br /><input type="date" className={field} value={filters.from} onChange={(e) => set('from', e.target.value)} /></label>
        <label className="text-xs text-gray-600">To<br /><input type="date" className={field} value={filters.to} onChange={(e) => set('to', e.target.value)} /></label>
        <label className="text-xs text-gray-600">Client<br />
          <select className={field} value={filters.tenantId} onChange={(e) => set('tenantId', e.target.value)}>
            <option value="">All clients</option>
            {(tenants.data?.assignments ?? []).map((t) => <option key={t.tenantId} value={t.tenantId}>{t.tenantName}</option>)}
          </select>
        </label>
        <label className="text-xs text-gray-600">Staff<br />
          <select className={field} value={filters.staffUserId} onChange={(e) => set('staffUserId', e.target.value)}>
            <option value="">All staff</option>
            {(staff.data?.users ?? []).map((u) => <option key={u.userId} value={u.userId}>{u.displayName || u.email}</option>)}
          </select>
        </label>
        <label className="text-xs text-gray-600">Outcome<br />
          <select className={field} value={filters.outcome} onChange={(e) => set('outcome', e.target.value)}>
            {OUTCOMES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <span className="flex-1" />
        <Button size="sm" variant="secondary" onClick={() => void downloadCsv()}>
          <Download className="h-4 w-4 mr-1" aria-hidden="true" />Export CSV
        </Button>
      </div>
      {isLoading ? (
        <div className="bg-white rounded-lg border p-12 flex justify-center"><LoadingSpinner /></div>
      ) : isError || !data ? (
        <ErrorMessage message="Could not load the log." onRetry={() => void refetch()} />
      ) : data.items.length === 0 ? (
        <Empty text="No help requests match. The log keeps one year." />
      ) : (
        <>
          <LogTable items={data.items} />
          <Pagination total={data.total} limit={page.limit} offset={page.offset} onChange={(offset) => setPage((p) => ({ ...p, offset }))} unit="requests" />
        </>
      )}
      <p className="text-xs text-gray-400 mt-2">Requests are kept for one year. Nothing shown on a client's screen is ever stored.</p>
    </div>
  );
}

function LogTable({ items }: { items: QueueItem[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th className="px-3 py-2">Started</th>
            <th className="px-3 py-2">Client</th>
            <th className="px-3 py-2">Asked by</th>
            <th className="px-3 py-2">Helped by</th>
            <th className="px-3 py-2">Length</th>
            <th className="px-3 py-2">Outcome</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map((i) => (
            <tr key={i.id}>
              <td className="px-3 py-2 whitespace-nowrap">{new Date(i.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</td>
              <td className="px-3 py-2">{i.companyName}</td>
              <td className="px-3 py-2">{i.requesterName}</td>
              <td className="px-3 py-2">{i.helperName ?? '—'}{i.colleagueName ? `, ${i.colleagueName}` : ''}</td>
              <td className="px-3 py-2 whitespace-nowrap">{i.answeredAt ? durationText(i.answeredAt, i.endedAt) : '—'}</td>
              <td className="px-3 py-2">
                <div>{outcomeText(i)}</div>
                {i.endReason && <div className="text-xs text-gray-500">{END_REASONS[i.endReason] ?? i.endReason}</div>}
                {i.callbackNote && <div className="text-xs text-gray-500 max-w-xs truncate" title={i.callbackNote}>“{i.callbackNote}”</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Settings ───────────────────────────────────────────────────────────────

const DAY_NAMES: Record<LiveHelpDay, string> = { sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday' };

function timeZones(current: string): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
  const list = intl.supportedValuesOf?.('timeZone') ?? ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'];
  return list.includes(current) ? list : [current, ...list];
}

function SettingsTab({ firmId }: { firmId: string }) {
  const { data, isLoading, isError, refetch } = useFirmHelpSettings(firmId);
  const save = useSaveFirmHelpSettings(firmId);
  const toast = useToast();
  const [form, setForm] = useState<LiveHelpSettings | null>(null);
  const [newDate, setNewDate] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (data && !form) {
      const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setForm(data.saved ? data.settings : { ...LIVE_HELP_DEFAULTS, timeZone: browserZone || 'UTC' });
    }
  }, [data, form]);

  if (isLoading || (data && !form)) return <div className="bg-white rounded-lg border p-12 flex justify-center"><LoadingSpinner /></div>;
  if (isError || !data || !form) return <ErrorMessage message="Could not load the help settings." onRetry={() => void refetch()} />;

  const ro = !data.canEdit;
  const setDay = (d: LiveHelpDay, v: { open: string; close: string } | undefined) =>
    setForm((f) => (f ? { ...f, weeklyHours: { ...f.weeklyHours, [d]: v } } : f));

  const onSave = () => {
    setProblem(null);
    const clean: LiveHelpSettings = {
      ...form,
      contactPhone: form.contactPhone?.trim() || null,
      contactEmail: form.contactEmail?.trim() || null,
      weeklyHours: Object.fromEntries(Object.entries(form.weeklyHours).filter(([, v]) => !!v)) as LiveHelpSettings['weeklyHours'],
    };
    const parsed = liveHelpSettingsSchema.safeParse(clean);
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? 'Check the settings.');
      return;
    }
    save.mutate(parsed.data, {
      onSuccess: () => toast.success('Help settings saved.'),
      onError: (e) => setProblem(e instanceof Error ? e.message : 'Could not save.'),
    });
  };

  const field = 'border border-gray-300 rounded-md px-2 py-1.5 text-sm disabled:bg-gray-50';
  return (
    <div className="bg-white rounded-lg border p-6 max-w-3xl space-y-6">
      {ro && <p className="text-sm text-gray-500">Only a firm admin can change these settings.</p>}
      {!data.serverAllowsHelp && (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Screen sharing is off on this server. Help stays unavailable to clients until the server operator turns it on.
        </p>
      )}
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1" disabled={ro} checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
        <span>
          <span className="font-medium text-gray-900">Offer Get help to our clients</span>
          <span className="block text-sm text-gray-500">During the hours below, users of every company your firm manages see Get help. Clicking it lets your staff view their MyBooks screen, with account numbers and typed values hidden.</span>
        </span>
      </label>

      <div>
        <h3 className="font-medium text-gray-900 mb-2">Help hours</h3>
        <label className="text-sm text-gray-700 flex items-center gap-2 mb-3">
          Time zone
          <select className={field} disabled={ro} value={form.timeZone} onChange={(e) => setForm({ ...form, timeZone: e.target.value })}>
            {timeZones(form.timeZone).map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        </label>
        <table className="text-sm">
          <tbody>
            {LIVE_HELP_DAYS.map((d) => {
              const h = form.weeklyHours[d];
              return (
                <tr key={d}>
                  <td className="pr-4 py-1">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" disabled={ro} checked={!!h} onChange={(e) => setDay(d, e.target.checked ? { open: '09:00', close: '17:00' } : undefined)} />
                      {DAY_NAMES[d]}
                    </label>
                  </td>
                  <td className="py-1">
                    {h ? (
                      <span className="flex items-center gap-2">
                        <input type="time" aria-label={`${DAY_NAMES[d]} opens`} className={field} disabled={ro} value={h.open} onChange={(e) => setDay(d, { ...h, open: e.target.value })} />
                        to
                        <input type="time" aria-label={`${DAY_NAMES[d]} closes`} className={field} disabled={ro} value={h.close} onChange={(e) => setDay(d, { ...h, close: e.target.value })} />
                      </span>
                    ) : (
                      <span className="text-gray-400">Closed</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div>
        <h3 className="font-medium text-gray-900 mb-1">Closed dates</h3>
        <p className="text-sm text-gray-500 mb-2">Holidays and other days with no help, whatever the weekly hours say.</p>
        <div className="flex flex-wrap gap-2 mb-2">
          {form.closedDates.length === 0 && <span className="text-sm text-gray-400">None</span>}
          {[...form.closedDates].sort().map((d) => (
            <span key={d} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-sm">
              {new Date(`${d}T12:00:00`).toLocaleDateString([], { dateStyle: 'medium' })}
              {!ro && (
                <button type="button" aria-label={`Remove ${d}`} className="text-gray-500 hover:text-red-600" onClick={() => setForm({ ...form, closedDates: form.closedDates.filter((x) => x !== d) })}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
        </div>
        {!ro && (
          <span className="flex items-center gap-2">
            <input type="date" className={field} value={newDate} onChange={(e) => setNewDate(e.target.value)} aria-label="Closed date" />
            <Button size="sm" variant="secondary" disabled={!newDate || form.closedDates.includes(newDate)} onClick={() => { setForm({ ...form, closedDates: [...form.closedDates, newDate] }); setNewDate(''); }}>
              <Plus className="h-4 w-4 mr-1" aria-hidden="true" />Add date
            </Button>
          </span>
        )}
      </div>

      <div>
        <h3 className="font-medium text-gray-900 mb-1">When no one is free</h3>
        <p className="text-sm text-gray-500 mb-2">After 10 minutes with no one joining, the client sees these and can leave a note for a callback.</p>
        <div className="flex flex-wrap gap-4">
          <label className="text-sm text-gray-700">Phone<br />
            <input className={field} disabled={ro} value={form.contactPhone ?? ''} maxLength={40} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} placeholder="(555) 010-0100" />
          </label>
          <label className="text-sm text-gray-700">Email<br />
            <input type="email" className={field} disabled={ro} value={form.contactEmail ?? ''} maxLength={255} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} placeholder="help@yourfirm.com" />
          </label>
        </div>
      </div>

      <div className="rounded-md bg-gray-50 p-3 text-sm text-gray-600 flex gap-2">
        <Users className="h-4 w-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
        <span>Firm admins and staff can join a request; read-only members see the queue and the log. The staff member who joins may invite one colleague, and the client is told.</span>
      </div>

      {problem && <p className="text-sm text-red-600" role="alert">{problem}</p>}
      {!ro && (
        <div className="flex justify-end">
          <Button onClick={onSave} loading={save.isPending}>Save settings</Button>
        </div>
      )}
    </div>
  );
}

