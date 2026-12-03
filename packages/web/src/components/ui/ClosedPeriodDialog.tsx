// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The closed-period handshake for actions outside the entry forms
// (reconciliation Undo and Complete). The engine answers 423
// TB_PERIOD_LOCKED when an action touches the closed period:
//   - details.closingPasswordRequired: the company has a closing date
//     password; the action is sent again with `closingPassword`;
//   - details.canOverride: no password is set and the user is staff; the
//     action is sent again with `overrideConfirmed: true` (audit-logged);
//   - neither: nothing to ask, the caller shows the message.
// A wrong password comes back as 403 CLOSING_PASSWORD_INVALID and the
// prompt opens again saying so.

import { useCallback, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { isApiError } from '../../api/client';
import { Button } from './Button';
import { Input } from './Input';

/** What is sent again with the action. */
export interface ClosedPeriodAnswer {
  closingPassword?: string;
  overrideConfirmed?: true;
}

export interface ClosedPeriodRequest {
  mode: 'password' | 'confirm';
  message: string;
  wrongPassword: boolean;
}

/** What the engine's refusal asks for, or null when it is not a closed-period question. */
export function closedPeriodRequest(err: unknown): ClosedPeriodRequest | null {
  if (!isApiError(err)) return null;
  if (err.status === 403 && err.code === 'CLOSING_PASSWORD_INVALID') {
    return { mode: 'password', message: 'That closing date password is not correct.', wrongPassword: true };
  }
  if (err.status !== 423 || err.code !== 'TB_PERIOD_LOCKED') return null;
  const d = (err.details && typeof err.details === 'object' ? err.details : {}) as { closingPasswordRequired?: unknown; canOverride?: unknown; lockDate?: unknown };
  const through = typeof d.lockDate === 'string' && d.lockDate ? ` through ${d.lockDate}` : '';
  if (d.closingPasswordRequired === true) {
    return { mode: 'password', message: `The books are closed${through}, and this changes the closed period.`, wrongPassword: false };
  }
  if (d.canOverride === true) {
    return { mode: 'confirm', message: `The books are closed${through}, and this changes the closed period.`, wrongPassword: false };
  }
  return null;
}

interface DialogProps {
  request: ClosedPeriodRequest;
  actionLabel: string;
  onAnswer: (answer: ClosedPeriodAnswer) => void;
  onCancel: () => void;
}

export function ClosedPeriodDialog({ request, actionLabel, onAnswer, onCancel }: DialogProps) {
  const [password, setPassword] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (request.mode === 'password') {
      if (password.length === 0) return;
      onAnswer({ closingPassword: password });
    } else {
      onAnswer({ overrideConfirmed: true });
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true" aria-labelledby="closed-period-title">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 id="closed-period-title" className="text-lg font-semibold">Closed period</h2>
          <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <p className="text-sm text-gray-700">{request.message}</p>
          {request.mode === 'password' ? (
            <Input
              label="Closing date password"
              type="password"
              autoComplete="off"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={request.wrongPassword && password.length === 0 ? 'Enter it again.' : undefined}
            />
          ) : (
            <p className="text-sm text-gray-600">Continuing changes closed-period balances. The override is recorded in the audit log.</p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
            <Button type="submit" variant={request.mode === 'confirm' ? 'danger' : 'primary'} disabled={request.mode === 'password' && password.length === 0}>
              {actionLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Ask-and-retry for one screen. `handle(err, retry)` returns true when the
 * refusal was a closed-period question (the dialog opens and `retry` runs
 * with the answer); false means the caller shows the error itself. Render
 * `dialog` once in the page.
 */
export function useClosedPeriodPrompt(actionLabel: string): {
  handle: (err: unknown, retry: (answer: ClosedPeriodAnswer) => void) => boolean;
  dialog: ReactNode;
} {
  const [ask, setAsk] = useState<{ request: ClosedPeriodRequest; retry: (answer: ClosedPeriodAnswer) => void; key: number } | null>(null);
  // A new key for every question, so a dialog asked again starts empty
  // (a wrong password is not kept in the field).
  const asked = useRef(0);
  const handle = useCallback((err: unknown, retry: (answer: ClosedPeriodAnswer) => void) => {
    const request = closedPeriodRequest(err);
    if (!request) return false;
    asked.current += 1;
    setAsk({ request, retry, key: asked.current });
    return true;
  }, []);
  const dialog = ask ? (
    <ClosedPeriodDialog
      key={ask.key}
      request={ask.request}
      actionLabel={actionLabel}
      onCancel={() => setAsk(null)}
      onAnswer={(answer) => { const { retry } = ask; setAsk(null); retry(answer); }}
    />
  ) : null;
  return { handle, dialog };
}
