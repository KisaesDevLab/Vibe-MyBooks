// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
// Firm -> Help session: the client's MyBooks page live, view-only, with the
// staff pointer, Invite colleague and End. As in Vibe Portal 0.5.43: Hide
// details gives the page the side panel's room (remembered in this browser),
// and Full screen uses the browser's own (Esc leaves it). The page is fitted
// to the height below the bar; in full screen a small page may be enlarged up
// to twice its size.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Maximize2, Minimize2, PanelRightClose, PanelRightOpen, UserPlus } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useToast } from '../../components/ui/Toaster';
import { connectShareSocket, type ShareEnvelope, type ShareSocket } from '../share/shareSocket';
import {
  durationText,
  endStaffSession,
  fetchStaffTicket,
  useColleagues,
  useHelpQueue,
  useInviteColleague,
} from './api';
import { useMe } from '../../api/hooks/useAuth';

const DETAILS_KEY = 'mybooks.live-help.details';
const POINTER_MIN_INTERVAL_MS = 150;
const MAX_FULL_SCREEN_ZOOM = 2;

type ReplayerLike = {
  startLive: (baselineTime?: number) => void;
  addEvent: (ev: unknown) => void;
  destroy?: () => void;
};

type Live = 'connecting' | 'live' | 'reconnecting' | 'ended';

export function HelpViewerPage() {
  const { firmId = '', requestId = '' } = useParams<{ firmId: string; requestId: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: me } = useMe();
  const queue = useHelpQueue(firmId);
  const item = queue.data?.active.find((a) => a.id === requestId) ?? null;
  const mine = !!item && !!me && (item.helperUserId === me.user.id || item.colleagueUserId === me.user.id);
  const isHelper = !!item && !!me && item.helperUserId === me.user.id;

  const [live, setLive] = useState<Live>('connecting');
  const [endedText, setEndedText] = useState<string | null>(null);
  const [details, setDetails] = useState(() => {
    try {
      return window.localStorage.getItem(DETAILS_KEY) !== 'hidden';
    } catch {
      return true;
    }
  });
  const [full, setFull] = useState(false);
  const [size, setSize] = useState({ w: 1280, h: 800 });
  const [scale, setScale] = useState(1);
  const [taps, setTaps] = useState<{ k: number; x: number; y: number }[]>([]);

  const root = useRef<HTMLDivElement | null>(null);
  const col = useRef<HTMLDivElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const host = useRef<HTMLDivElement | null>(null);
  const socket = useRef<ShareSocket | null>(null);
  const replayer = useRef<ReplayerLike | null>(null);
  const lastPointer = useRef(0);

  // ── Connect once this staff member is in the session ─────────────────────
  const connected = mine && endedText === null;
  useEffect(() => {
    if (!connected) return;
    let started = false;
    let gotMeta = false;
    let gotSnapshot = false;
    let buffer: unknown[] = [];
    let cancelled = false;

    const feed = async (events: unknown[]) => {
      for (const ev of events) {
        const e = ev as { type?: number; data?: { width?: number; height?: number } };
        if (e?.type === 4) {
          gotMeta = true;
          if (e.data?.width && e.data?.height) setSize({ w: e.data.width, h: e.data.height });
        }
        if (e?.type === 2) gotSnapshot = true;
        // A viewport resize on the client's side.
        if (e?.type === 3 && (e.data as { source?: number } | undefined)?.source === 4) {
          const d = e.data as { width?: number; height?: number };
          if (d.width && d.height) setSize({ w: d.width, h: d.height });
        }
        buffer.push(ev);
      }
      if (!started && gotMeta && gotSnapshot && host.current) {
        started = true;
        const [{ Replayer }] = await Promise.all([import('@rrweb/replay'), import('@rrweb/replay/dist/style.css')]);
        if (cancelled || !host.current) return;
        const r = new Replayer([], { root: host.current, liveMode: true, mouseTail: false }) as unknown as ReplayerLike;
        replayer.current = r;
        r.startLive(Date.now() - 300);
        host.current.querySelector('iframe')?.setAttribute('sandbox', 'allow-same-origin');
        const wrapper = host.current.querySelector('.replayer-wrapper') as HTMLElement | null;
        if (wrapper) wrapper.style.pointerEvents = 'none';
        for (const ev of buffer) r.addEvent(ev);
        buffer = [];
        setLive('live');
      } else if (started && replayer.current) {
        for (const ev of buffer) replayer.current.addEvent(ev);
        buffer = [];
      }
    };

    const sock = connectShareSocket({
      getTicket: () => fetchStaffTicket(firmId, requestId).then((t) => t.ticket),
      onMessage: (msg: ShareEnvelope) => {
        if (msg.type === 'events') {
          const p = msg.payload as { events?: unknown[] };
          if (Array.isArray(p?.events)) void feed(p.events);
        }
      },
      onOpen: () => setLive((l) => (l === 'reconnecting' ? 'live' : l)),
      onClosed: ({ code, final }) => {
        if (!final) {
          setLive('reconnecting');
          return;
        }
        setLive('ended');
        setEndedText(code === 4011 ? 'The client removed you from the session.' : code === 4010 ? 'The client ended the session.' : 'The session has ended.');
      },
    });
    socket.current = sock;
    // The client's browser starts sending only once it sees the join, so ask
    // again for the whole page until the first one arrives.
    const ask = window.setInterval(() => {
      if (!started) sock.send({ v: 1, type: 'snapshot-request' });
    }, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(ask);
      sock.close();
      socket.current = null;
      try {
        replayer.current?.destroy?.();
      } catch {
        /* already gone */
      }
      replayer.current = null;
      // Nothing of the client's page stays rendered.
      if (host.current) host.current.innerHTML = '';
    };
  }, [connected, firmId, requestId]);

  // The queue says it ended (the client stopped, idle, kill switch).
  useEffect(() => {
    if (queue.data && !item && endedText === null) setEndedText('The session has ended.');
  }, [queue.data, item, endedText]);

  // ── Fit: the column's width and the window's height below the stage ──────
  const fit = useCallback(() => {
    const box = col.current;
    const st = stage.current;
    if (!box || !st) return;
    const top = st.getBoundingClientRect().top + (full ? (root.current?.scrollTop ?? 0) : window.scrollY);
    const wide = box.clientWidth;
    const tall = Math.max(window.innerHeight / 2, window.innerHeight - top - 12);
    setScale(Math.max(0.05, Math.min(full ? MAX_FULL_SCREEN_ZOOM : 1, wide / size.w, tall / size.h)));
  }, [size, full]);
  useEffect(() => {
    fit();
    window.addEventListener('resize', fit);
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    if (seen && col.current) seen.observe(col.current);
    return () => {
      window.removeEventListener('resize', fit);
      seen?.disconnect();
    };
  }, [fit, mine, details]);

  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === root.current && !!root.current);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  const fullScreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.().catch(() => undefined);
  };
  const showDetails = (on: boolean) => {
    setDetails(on);
    try {
      window.localStorage.setItem(DETAILS_KEY, on ? 'shown' : 'hidden');
    } catch {
      // Not kept (private browsing): it still changes now.
    }
  };

  // ── Pointer: normalised to the client's page, so scale doesn't matter ────
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    if (live !== 'live' || !socket.current) return;
    const now = Date.now();
    if (now - lastPointer.current < POINTER_MIN_INTERVAL_MS) return;
    lastPointer.current = now;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    socket.current.send({ v: 1, type: 'pointer', payload: { x, y } });
    setTaps((t) => [...t, { k: now, x, y }]);
    window.setTimeout(() => setTaps((t) => t.filter((p) => p.k !== now)), 900);
  };

  const [ending, setEnding] = useState(false);
  const end = async () => {
    setEnding(true);
    try {
      await endStaffSession(firmId, requestId);
    } catch (err) {
      if ((err as { status?: number }).status !== 404) {
        toast.error('The session could not be ended just now. It is still running. Try again.');
        setEnding(false);
        return;
      }
    }
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    navigate(`/firm/${firmId}/help`);
  };

  if (queue.isLoading || !me) return <div className="p-12 flex justify-center"><LoadingSpinner /></div>;
  if (endedText !== null || !item) {
    return (
      <div className="bg-white rounded-lg border p-8 max-w-md">
        <p className="text-sm text-gray-800 mb-2">{endedText ?? 'This session has ended.'}</p>
        <p className="text-xs text-gray-500 mb-4">Nothing from the client's screen was kept. The session is in your Help log.</p>
        <Link to={`/firm/${firmId}/help`} className="text-sm text-indigo-700 hover:underline">Back to Help</Link>
      </div>
    );
  }
  if (!mine) {
    return (
      <div className="bg-white rounded-lg border p-8 max-w-md">
        <p className="text-sm text-gray-800 mb-4">{item.helperName ?? 'Someone else'} is helping {item.requesterName}.</p>
        <Link to={`/firm/${firmId}/help`} className="text-sm text-indigo-700 hover:underline">Back to Help</Link>
      </div>
    );
  }

  const status = live === 'live' ? 'Live' : live === 'reconnecting' ? 'Reconnecting…' : 'Waiting for the first frame…';
  const side = details && !full;
  const canFull = typeof document !== 'undefined' && document.fullscreenEnabled === true;

  return (
    <div ref={root} className={`flex gap-4 ${full ? 'bg-gray-900 p-3 overflow-auto h-screen' : ''}`}>
      <div ref={col} className="flex-1 min-w-0">
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 mb-2 text-sm ${full ? 'text-gray-100' : ''}`}>
          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${live === 'live' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`} role="status">
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />{status}
          </span>
          {!side && (
            <>
              <strong>{item.companyName}</strong>
              <span>{item.requesterName}</span>
              {item.pagePath && <span className={full ? 'text-gray-300' : 'text-gray-500'}>{item.pagePath}</span>}
            </>
          )}
          <span className="flex-1" />
          {!full && (
            <Button size="sm" variant="secondary" onClick={() => showDetails(!details)}>
              {details ? <PanelRightClose className="h-4 w-4 mr-1" aria-hidden="true" /> : <PanelRightOpen className="h-4 w-4 mr-1" aria-hidden="true" />}
              {details ? 'Hide details' : 'Show details'}
            </Button>
          )}
          {canFull && (
            <Button size="sm" variant="secondary" onClick={fullScreen}>
              {full ? <Minimize2 className="h-4 w-4 mr-1" aria-hidden="true" /> : <Maximize2 className="h-4 w-4 mr-1" aria-hidden="true" />}
              {full ? 'Exit full screen' : 'Full screen'}
            </Button>
          )}
          {!side && (
            <Button size="sm" variant="danger" onClick={() => void end()} loading={ending}>
              {isHelper ? 'End session' : 'Leave'}
            </Button>
          )}
        </div>
        <div
          ref={stage}
          className="relative overflow-hidden rounded-lg border border-gray-300 bg-gray-900"
          style={{ width: size.w * scale, height: size.h * scale }}
        >
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: size.w, height: size.h, transform: `scale(${scale})` }}>
            <div ref={host} className="lh-host" />
          </div>
          {/* Blocks all interaction with the replay; a click points for the client. */}
          <div className="absolute inset-0 cursor-crosshair" onPointerDown={point} title="Click to point here for the client" />
          {taps.map((t) => (
            <span
              key={t.k}
              className="pointer-events-none absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-indigo-500 animate-ping"
              style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }}
              aria-hidden="true"
            />
          ))}
          {live !== 'live' && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-300">{status}</div>
          )}
        </div>
        {!full && <p className="text-xs text-gray-400 mt-1">Click the page to point at it for the client. You cannot click or type in their MyBooks.</p>}
      </div>
      {side && (
        <aside className="w-72 flex-shrink-0 space-y-4" aria-label="About this session">
          <div className="bg-white rounded-lg border p-4">
            <h2 className="font-semibold text-gray-900">{item.companyName}</h2>
            <p className="text-sm text-gray-600">{item.requesterName}{item.requesterRole ? ` · ${item.requesterRole}` : ''}</p>
            <dl className="mt-3 text-sm space-y-1">
              <dt className="text-xs uppercase text-gray-400">Page</dt>
              <dd>{item.pagePath ?? '—'}</dd>
              <dt className="text-xs uppercase text-gray-400">Helping for</dt>
              <dd>{durationText(item.answeredAt, null)}</dd>
              <dt className="text-xs uppercase text-gray-400">Staff</dt>
              <dd>{item.helperName}{item.colleagueName ? `, ${item.colleagueName}` : ''}</dd>
            </dl>
          </div>
          {isHelper && !item.colleagueUserId && <InviteColleague firmId={firmId} requestId={requestId} />}
          <div className="bg-white rounded-lg border p-4 text-xs text-gray-500 space-y-1">
            <p>Account numbers, tax IDs and typed values are hidden in the client's browser before anything is sent.</p>
            <p>The session ends after 90 seconds with no activity on the client's side.</p>
          </div>
          <Button variant="danger" className="w-full" onClick={() => void end()} loading={ending}>
            {isHelper ? 'End session' : 'Leave session'}
          </Button>
        </aside>
      )}
    </div>
  );
}

function InviteColleague({ firmId, requestId }: { firmId: string; requestId: string }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState('');
  const colleagues = useColleagues(firmId, open);
  const invite = useInviteColleague(firmId, requestId);
  const toast = useToast();
  if (!open) {
    return (
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
        <UserPlus className="h-4 w-4 mr-1" aria-hidden="true" />Invite a colleague
      </Button>
    );
  }
  return (
    <div className="bg-white rounded-lg border p-4 space-y-2">
      <label className="text-sm font-medium text-gray-900" htmlFor="lh-colleague">Invite a colleague</label>
      <p className="text-xs text-gray-500">One colleague may join. The client sees their name.</p>
      <select id="lh-colleague" className="w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm" value={pick} onChange={(e) => setPick(e.target.value)}>
        <option value="">Choose…</option>
        {(colleagues.data?.colleagues ?? []).map((c) => <option key={c.userId} value={c.userId}>{c.name}</option>)}
      </select>
      <div className="flex gap-2 justify-end">
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        <Button
          size="sm"
          disabled={!pick}
          loading={invite.isPending}
          onClick={() =>
            invite.mutate(pick, {
              onSuccess: (r) => {
                toast.success(`${r.colleagueName ?? 'Your colleague'} can now open this session from Firm → Help.`);
                setOpen(false);
              },
              onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not invite.'),
            })
          }
        >
          Invite
        </Button>
      </div>
    </div>
  );
}
