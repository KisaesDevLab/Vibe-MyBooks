// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
// Get help (docs/build-plans/live-help-plan.md), the client side. Shown in
// the header to users of a company whose firm has Help on, during its hours.
// Asking is the consent: the firm's staff join from Firm -> Help without a
// per-viewer Approve. The page is captured only while a staff member is in
// the session, and masked in this browser before anything is sent.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LifeBuoy, Phone, Mail, ShieldCheck } from 'lucide-react';
import { LIVE_HELP_NOTE_MAX } from '@kis-books/shared';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toaster';
import { connectShareSocket, type ShareEnvelope, type ShareSocket } from '../share/shareSocket';
import { startRecorder, type RecorderHandle } from '../share/recorder';
import { SHARE_MASKING_SUMMARY } from '../share/masking';
import {
  fetchClientTicket,
  routePattern,
  useAskForHelp,
  useClientHelpState,
  useLeaveCallback,
  useStopHelp,
  type ClientRequestView,
} from './api';

const IDLE_TIMEOUT_MS = 90_000; // the server's idle limit
const IDLE_WARNING_MS = IDLE_TIMEOUT_MS - 30_000;
const DISMISSED_KEY = 'mybooks.live-help.dismissed';

function dismissed(id: string): boolean {
  try {
    return (sessionStorage.getItem(DISMISSED_KEY) ?? '').split(',').includes(id);
  } catch {
    return false;
  }
}
function dismiss(id: string): void {
  try {
    const list = (sessionStorage.getItem(DISMISSED_KEY) ?? '').split(',').filter(Boolean);
    sessionStorage.setItem(DISMISSED_KEY, [...list.slice(-20), id].join(','));
  } catch {
    // Not kept: the dialog may show again after a reload.
  }
}

function elapsed(fromIso: string, now: number): string {
  const s = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const ACTIVITY_CHANNEL = 'mybooks.live-help.activity';

/** One tab shares: the one holding this request's Web Lock (the tab that
 *  asked, as it sees the request first). The others show the banner only,
 *  and take over if that tab closes. Without Web Locks every tab leads. */
function useHelpLeader(requestId: string | null): boolean {
  const [leader, setLeader] = useState(false);
  useEffect(() => {
    setLeader(false);
    if (!requestId) return;
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    if (!locks) {
      setLeader(true);
      return;
    }
    const ac = new AbortController();
    let release: (() => void) | null = null;
    locks
      .request(`mybooks-live-help-${requestId}`, { signal: ac.signal }, () =>
        new Promise<void>((resolve) => {
          release = resolve;
          setLeader(true);
        }),
      )
      .catch(() => undefined);
    return () => {
      ac.abort();
      release?.();
      setLeader(false);
    };
  }, [requestId]);
  return leader;
}

interface Ring {
  x: number;
  y: number;
  at: number;
}

export function GetHelpPanel() {
  const { data: state, refetch } = useClientHelpState();
  const ask = useAskForHelp();
  const stop = useStopHelp();
  const location = useLocation();
  const toast = useToast();
  const [consentOpen, setConsentOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [ring, setRing] = useState<Ring | null>(null);
  const [idleWarning, setIdleWarning] = useState(false);
  const [, force] = useState(0);

  const request = state?.request ?? null;
  const open = request && (request.status === 'waiting' || request.status === 'active') ? request : null;
  const active = open?.status === 'active' ? open : null;
  const sessionId = open?.shareSessionId ?? null;
  const leader = useHelpLeader(open?.id ?? null);

  const socketRef = useRef<ShareSocket | null>(null);
  const recorderRef = useRef<RecorderHandle | null>(null);
  const lastActivity = useRef(Date.now());
  const hiddenSince = useRef<number | null>(null);
  const wasActive = useRef<string | null>(null);
  const stopping = useRef<string | null>(null);

  const stopCapture = useCallback(() => {
    recorderRef.current?.stop();
    recorderRef.current = null;
  }, []);

  // ── The sharer socket: in the leading tab, once a staff member is in ─────
  // (While waiting nothing is open, so a reload or a dropped connection
  // cannot cancel the request; the state poll shows the join.)
  useEffect(() => {
    if (!active || !leader || !sessionId) return;
    const id = active.id;
    const sock = connectShareSocket({
      getTicket: () => fetchClientTicket(id),
      onMessage: (msg: ShareEnvelope) => {
        if (msg.type === 'participant-update') void refetch();
        else if (msg.type === 'snapshot-request') recorderRef.current?.takeFullSnapshot();
        else if (msg.type === 'pointer') {
          const p = msg.payload as { x?: number; y?: number } | undefined;
          if (typeof p?.x === 'number' && typeof p?.y === 'number') setRing({ x: p.x, y: p.y, at: Date.now() });
        }
      },
      // The staff viewer is already waiting: send the whole page each time
      // the socket (re)opens, since events sent while it was closed are lost.
      onOpen: () => recorderRef.current?.takeFullSnapshot(),
      onClosed: ({ final }) => {
        if (final) {
          stopCapture();
          void refetch();
        }
      },
    });
    socketRef.current = sock;
    return () => {
      sock.close();
      socketRef.current = null;
      stopCapture();
    };
    // Reconnect only when the request or the leading tab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, leader, sessionId]);

  // ── Capture only while a staff member is in the session ──────────────────
  useEffect(() => {
    if (!active || !leader) {
      stopCapture();
      return;
    }
    if (recorderRef.current) return;
    let cancelled = false;
    void startRecorder({
      onBatch: (events) => socketRef.current?.send({ v: 1, type: 'events', payload: { events } }),
      bufferedAmount: () => socketRef.current?.bufferedAmount() ?? 0,
    }).then((h) => {
      if (cancelled) h.stop();
      else {
        recorderRef.current = h;
        // The first snapshot may have gone out before the socket opened.
        if (socketRef.current?.isOpen()) h.takeFullSnapshot();
      }
    });
    return () => {
      cancelled = true;
    };
    // Each state poll returns a new object: restart only for another request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, leader, stopCapture]);

  // Say when the session ends, once.
  useEffect(() => {
    if (active) wasActive.current = active.id;
    else if (wasActive.current && request?.id === wasActive.current && request.status === 'ended') {
      wasActive.current = null;
      toast.info('Help session ended. Nothing from your screen was kept.');
    }
  }, [active, request, toast]);

  // ── Clock, idle and leaving the page ─────────────────────────────────────
  // Every tab reports activity on a channel; only the leading tab ends an
  // idle session, so working in another tab keeps it going.
  useEffect(() => {
    if (!open) return;
    lastActivity.current = Date.now();
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(ACTIVITY_CHANNEL) : null;
    let lastPosted = 0;
    const seen = () => {
      lastActivity.current = Date.now();
      setIdleWarning(false);
    };
    if (channel) channel.onmessage = seen;
    const mark = () => {
      seen();
      if (channel && Date.now() - lastPosted > 5000) {
        lastPosted = Date.now();
        channel.postMessage(open.id);
      }
    };
    const events: Array<keyof WindowEventMap> = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    for (const e of events) window.addEventListener(e, mark, { passive: true });
    const onVisibility = () => {
      hiddenSince.current = document.hidden ? Date.now() : null;
    };
    document.addEventListener('visibilitychange', onVisibility);
    const onPageHide = () => {
      recorderRef.current?.stop();
      socketRef.current?.close();
    };
    window.addEventListener('pagehide', onPageHide);
    const tick = setInterval(() => {
      setNow(Date.now());
      setRing((r) => (r && Date.now() - r.at > 3000 ? null : r));
      if (open.status !== 'active' || !leader || stopping.current === open.id) return;
      const idle = Date.now() - lastActivity.current;
      const hidden = hiddenSince.current ? Date.now() - hiddenSince.current : 0;
      if (idle > IDLE_TIMEOUT_MS || hidden > IDLE_TIMEOUT_MS) {
        stopping.current = open.id;
        stopCapture();
        stop.mutate(open.id);
      } else if (idle > IDLE_WARNING_MS) {
        setIdleWarning(true);
      }
    }, 1000);
    return () => {
      for (const e of events) window.removeEventListener(e, mark);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      clearInterval(tick);
      channel?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open?.id, open?.status, leader]);

  const onAsk = () =>
    ask.mutate(routePattern(location.pathname), {
      onSuccess: () => setConsentOpen(false),
      onError: (e) => {
        setConsentOpen(false);
        toast.error(e instanceof Error ? e.message : 'Could not ask for help.');
      },
    });

  const onStop = () => {
    if (!open || stopping.current === open.id) return;
    stopping.current = open.id;
    stopCapture();
    stop.mutate(open.id, {
      onError: () => {
        stopping.current = null;
        toast.error('Could not stop just now. Try again.');
      },
    });
  };

  if (!state) return null;
  const firm = state.firmName ?? 'your firm';
  const expired = request?.status === 'expired' && !dismissed(request.id) ? request : null;

  return (
    <>
      {state.available && !open && (
        <button
          type="button"
          onClick={() => setConsentOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
          title={`Ask ${firm} to look at your screen`}
        >
          <LifeBuoy className="h-4 w-4" aria-hidden="true" />
          Get help
        </button>
      )}

      {consentOpen && !open && (
        <Dialog label="Get help">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Ask {firm} for help?</h2>
          <ul className="text-sm text-gray-700 space-y-2 mb-4 list-disc pl-5">
            <li>The first person free at {firm} will see this MyBooks tab, live. They cannot click or type in it.</li>
            <li>{SHARE_MASKING_SUMMARY}</li>
            <li>They may invite one colleague; you will see each name.</li>
            <li>Nothing is recorded. You can stop at any time.</li>
          </ul>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConsentOpen(false)}>Cancel</Button>
            <Button onClick={onAsk} loading={ask.isPending}>Ask for help</Button>
          </div>
        </Dialog>
      )}

      {open?.status === 'waiting' && <Waiting firm={firm} request={open} now={now} onCancel={onStop} busy={stop.isPending} />}

      {active && (
        <div className="fixed top-0 inset-x-0 z-[80] bg-indigo-700 text-white px-4 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 shadow-lg" role="status" aria-live="polite">
          <span className="inline-flex items-center gap-2 font-semibold text-sm">
            <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
            {active.helperName ?? 'Someone'} from {firm} is viewing your screen
            {active.colleagueName ? `, with ${active.colleagueName}` : ''}
          </span>
          <span className="text-sm text-indigo-200">{elapsed(active.createdAt, now)}</span>
          <span className="flex-1" />
          <Button size="sm" variant="secondary" onClick={onStop} loading={stop.isPending}>Stop</Button>
        </div>
      )}

      {active && idleWarning && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[80] bg-amber-50 border border-amber-300 text-amber-900 rounded-lg px-4 py-2 text-sm shadow-lg">
          Still there? Help ends in 30 seconds without activity.
        </div>
      )}

      {active && ring && (
        <div className="fixed inset-0 z-[75] pointer-events-none" aria-hidden="true">
          <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${ring.x * 100}%`, top: `${ring.y * 100}%` }}>
            <div className="h-8 w-8 rounded-full border-4 border-indigo-500 animate-ping absolute -left-4 -top-4" />
            <span className="relative mt-4 inline-block rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {(active.helperName ?? 'Staff').split(' ')[0]} is pointing here
            </span>
          </div>
        </div>
      )}

      {expired && (
        <NoOneFree
          firm={firm}
          phone={state.contactPhone}
          email={state.contactEmail}
          request={expired}
          onClose={() => {
            dismiss(expired.id);
            force((n) => n + 1);
          }}
        />
      )}
    </>
  );
}

function Dialog({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={label}>
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6">{children}</div>
    </div>
  );
}

function Waiting({ firm, request, now, onCancel, busy }: { firm: string; request: ClientRequestView; now: number; onCancel: () => void; busy: boolean }) {
  return (
    <div className="fixed bottom-4 right-4 z-[70] w-80 rounded-lg border border-gray-200 bg-white p-4 shadow-xl" role="status" aria-live="polite">
      <div className="flex items-center gap-2 font-semibold text-gray-900">
        <span className="h-2.5 w-2.5 rounded-full bg-indigo-500 animate-pulse" aria-hidden="true" />
        Asking {firm}…
      </div>
      <p className="mt-1 text-sm text-gray-600">Waiting {elapsed(request.createdAt, now)}. Keep working; this tab is shared only once someone joins.</p>
      <div className="mt-3 flex justify-end">
        <Button size="sm" variant="secondary" onClick={onCancel} loading={busy}>Cancel</Button>
      </div>
    </div>
  );
}

function NoOneFree(props: { firm: string; phone: string | null; email: string | null; request: ClientRequestView; onClose: () => void }) {
  const [note, setNote] = useState('');
  const send = useLeaveCallback();
  const sent = props.request.callbackSent || send.isSuccess;
  return (
    <Dialog label="No one is free">
      <h2 className="text-lg font-semibold text-gray-900 mb-2">No one at {props.firm} is free right now</h2>
      {(props.phone || props.email) && (
        <div className="mb-4 space-y-1 text-sm">
          {props.phone && (
            <a className="flex items-center gap-2 text-indigo-700 hover:underline" href={`tel:${props.phone.replace(/[^\d+]/g, '')}`}>
              <Phone className="h-4 w-4" aria-hidden="true" />{props.phone}
            </a>
          )}
          {props.email && (
            <a className="flex items-center gap-2 text-indigo-700 hover:underline" href={`mailto:${props.email}`}>
              <Mail className="h-4 w-4" aria-hidden="true" />{props.email}
            </a>
          )}
        </div>
      )}
      {sent ? (
        <p className="mb-4 flex items-center gap-2 text-sm text-green-700">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />Your note was sent. {props.firm} will get back to you.
        </p>
      ) : (
        <>
          <label htmlFor="lh-note" className="block text-sm font-medium text-gray-700 mb-1">Leave a note and they will call you back</label>
          <textarea
            id="lh-note"
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            rows={4}
            maxLength={LIVE_HELP_NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What do you need help with?"
          />
          <p className="mt-1 text-xs text-gray-500">Don't include account numbers or tax IDs. {LIVE_HELP_NOTE_MAX - note.length} characters left.</p>
          {send.isError && <p className="mt-1 text-sm text-red-600" role="alert">{send.error instanceof Error ? send.error.message : 'Could not send.'}</p>}
        </>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={props.onClose}>Close</Button>
        {!sent && (
          <Button disabled={note.trim().length === 0} loading={send.isPending} onClick={() => send.mutate({ id: props.request.id, note: note.trim() })}>
            Send note
          </Button>
        )}
      </div>
    </Dialog>
  );
}
