// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
// Firm sidebar: one Help link per firm the user belongs to, with a count of
// clients waiting (and callbacks not yet done). Refreshed every 15 s; a new
// request, and its 3-minute re-alert, raise a browser notification.

import { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { LifeBuoy } from 'lucide-react';
import clsx from 'clsx';
import type { Firm } from '@kis-books/shared';
import { APP_BASE } from '../../api/client';
import { useHelpWaiting } from './api';
import { notify } from './notify';

export function HelpSidebarLinks({ firms, onNavigate }: { firms: Firm[]; onNavigate?: () => void }) {
  return (
    <>
      {firms.map((f) => (
        <HelpLink key={f.id} firm={f} label={firms.length > 1 ? `Help · ${f.name}` : 'Help'} onNavigate={onNavigate} />
      ))}
    </>
  );
}

function HelpLink({ firm, label, onNavigate }: { firm: Firm; label: string; onNavigate?: () => void }) {
  const { data } = useHelpWaiting(firm.id);
  const waiting = data?.enabled ? data.waiting : 0;
  const missed = data?.enabled ? data.missed : 0;
  const realerted = data?.enabled ? data.realerted : 0;
  const last = useRef<{ waiting: number; realerted: number } | null>(null);

  // A rise in the waiting count is a new request; a rise in the re-alerted
  // count is a client still waiting after 3 minutes.
  useEffect(() => {
    if (!data?.enabled) return;
    const prev = last.current;
    const url = `${APP_BASE}/firm/${firm.id}/help`;
    if (prev && waiting > prev.waiting) {
      notify('A client is asking for help', `${waiting} waiting in ${firm.name} · Help`, `mybooks-help-${firm.id}`, url);
    } else if (prev && realerted > prev.realerted) {
      notify('A client is still waiting for help', `Waiting over 3 minutes in ${firm.name} · Help`, `mybooks-help-${firm.id}`, url);
    }
    last.current = { waiting, realerted };
  }, [waiting, realerted, data?.enabled, firm.id, firm.name]);

  if (!data?.enabled) return null;
  const count = waiting + missed;
  return (
    <NavLink
      to={`/firm/${firm.id}/help`}
      onClick={onNavigate}
      data-testid="firm-help-link"
      className={({ isActive }) =>
        clsx('flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors', isActive ? 'sidebar-active' : 'sidebar-item')
      }
      style={({ isActive }) => (isActive ? { backgroundColor: '#1F2937', color: '#FFFFFF' } : { color: '#D1D5DB' })}
    >
      <LifeBuoy className="h-5 w-5" />
      <span className="flex-1 truncate">{label}</span>
      {count > 0 && (
        <span
          className={clsx('min-w-[1.25rem] rounded-full px-1.5 text-center text-xs font-semibold text-white', waiting > 0 ? 'bg-red-600' : 'bg-amber-500')}
          aria-label={`${waiting} waiting, ${missed} to call back`}
        >
          {count}
        </span>
      )}
    </NavLink>
  );
}
