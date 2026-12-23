// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The closing date password, beside the closing-date control on both
// screens that have one (Settings > Preferences and Trial Balance >
// Settings): set it, change it, or remove it. Who may do that is the
// server's answer (the same people who may change the closing date) plus
// the Company Settings permission; for everyone else the buttons are
// disabled with a short reason. The server checks again on every request.
//
// Forgotten password: the company owner (or a super admin) can reset it here
// without the old one, by typing their own sign-in password; a confirmation
// comes first and the server records the reset in the audit log. Everyone
// else sees one line saying who can. When the server says this session does
// not need a sign-in password (the owner signed in through single sign-on),
// the field is not shown and the confirmation is all there is.
//
// No <form> element: on the Preferences screen this sits inside the page's
// own form, so the buttons are type="button" and Enter is handled here.

import { useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { isApiError } from '../../api/client';
import { useResetClosingPassword, useSetClosingPassword } from '../../api/hooks/useClosingDate';
import { useFirmCapabilities } from '../../api/hooks/useFirmCapabilities';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toaster';
import {
  CLOSING_PASSWORD_MIN_LENGTH,
  CLOSING_PASSWORD_RESET_OWNER_ONLY,
  closingPasswordBlockedReason,
  closingPasswordBody,
  closingPasswordProblem,
  closingPasswordResetBody,
  closingPasswordResetProblem,
  mayResetClosingPassword,
  needsClosingPassword,
  resetAsksAccountPassword,
  type ClosingDateStatus,
  type ClosingPasswordAction,
} from '../../utils/closingDate';
import { useCanEditCompanySettings } from './ViewOnlyNotice';

const TITLES: Record<ClosingPasswordAction, string> = {
  set: 'Set a closing date password',
  change: 'Change the closing date password',
  clear: 'Remove the closing date password',
};

const DONE: Record<ClosingPasswordAction, string> = {
  set: 'Closing date password set',
  change: 'Closing date password changed',
  clear: 'Closing date password removed',
};

interface Props {
  /** What the screen's closing-date status call answered; nothing is shown until it has. */
  status: ClosingDateStatus | undefined;
  /** Used for "may this user?" while the server does not say (an older server). */
  fallbackAllowed?: boolean;
  /** Prefix for the input ids, so both screens can render it without clashing. */
  idPrefix?: string;
  className?: string;
}

export function ClosingPasswordControl({ status, fallbackAllowed = true, idPrefix = 'closing-password', className = '' }: Props) {
  const toast = useToast();
  const canEditSettings = useCanEditCompanySettings();
  const save = useSetClosingPassword();
  const who = useFirmCapabilities();
  const reset = useResetClosingPassword();
  const [action, setAction] = useState<ClosingPasswordAction | null>(null);
  const [typed, setTyped] = useState({ current: '', next: '', confirm: '' });
  const [problem, setProblem] = useState<string | null>(null);
  // The owner's reset of a forgotten password: its own panel and values.
  const [resetOpen, setResetOpen] = useState(false);
  const [resetTyped, setResetTyped] = useState({ accountPassword: '', next: '', confirm: '', remove: false });
  const [resetProblem, setResetProblem] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  // The server asked for the sign-in password after all (its answer changed
  // since the status was read): show the field.
  const [serverAsked, setServerAsked] = useState(false);

  if (!status) return null;
  const isSet = needsClosingPassword(status);
  const blocked = closingPasswordBlockedReason(status, canEditSettings, fallbackAllowed);
  const canReset = mayResetClosingPassword(who, canEditSettings);
  const asksAccountPassword = serverAsked || resetAsksAccountPassword(status);

  const closeReset = () => {
    setResetOpen(false);
    setResetTyped({ accountPassword: '', next: '', confirm: '', remove: false });
    setResetProblem(null);
    setConfirmReset(false);
  };
  const close = () => {
    setAction(null);
    setTyped({ current: '', next: '', confirm: '' });
    setProblem(null);
  };
  const open = (next: ClosingPasswordAction) => {
    close();
    closeReset();
    setAction(next);
  };
  const openReset = () => {
    close();
    closeReset();
    setResetOpen(true);
  };
  // "Reset password" checks the typed values, then asks; the request goes
  // out only from the confirmation.
  const askReset = () => {
    if (!canReset || reset.isPending) return;
    const wrong = closingPasswordResetProblem(resetTyped, asksAccountPassword);
    setResetProblem(wrong);
    if (!wrong) setConfirmReset(true);
  };
  const doReset = () => {
    setConfirmReset(false);
    const removed = resetTyped.remove;
    reset.mutate(closingPasswordResetBody(resetTyped, asksAccountPassword), {
      onSuccess: () => {
        toast.success(removed ? 'Closing date password removed' : 'Closing date password reset');
        closeReset();
      },
      onError: (e) => {
        if (isApiError(e) && e.code === 'ACCOUNT_PASSWORD_REQUIRED') {
          setServerAsked(true);
          setResetProblem('Enter your sign-in password, then choose Reset password again.');
          return;
        }
        setResetProblem(
          isApiError(e) && e.code === 'ACCOUNT_PASSWORD_INVALID'
            ? 'Your sign-in password is not correct.'
            : isApiError(e) ? e.message : 'The closing date password was not reset. Try again.',
        );
      },
    });
  };
  const resetField = (key: 'accountPassword' | 'next' | 'confirm', label: string, autoComplete: string) => (
    <Input
      id={`${idPrefix}-reset-${key}`}
      label={label}
      type="password"
      autoComplete={autoComplete}
      value={resetTyped[key]}
      onChange={(e) => setResetTyped((t) => ({ ...t, [key]: e.target.value }))}
      onKeyDown={(e) => {
        // Enter must not submit a form the control sits in.
        if (e.key !== 'Enter') return;
        e.preventDefault();
        askReset();
      }}
    />
  );

  const submit = () => {
    if (!action || blocked || save.isPending) return;
    const wrong = closingPasswordProblem(action, typed);
    if (wrong) { setProblem(wrong); return; }
    setProblem(null);
    save.mutate(closingPasswordBody(action, status, typed), {
      onSuccess: () => { toast.success(DONE[action]); close(); },
      onError: (e) => {
        setProblem(
          isApiError(e) && e.code === 'CLOSING_PASSWORD_INVALID'
            ? 'The current closing date password is not correct.'
            : isApiError(e) ? e.message : 'The closing date password was not saved. Try again.',
        );
      },
    });
  };
  // Enter saves this panel only; it must not submit a form the control sits in.
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    submit();
  };
  const field = (key: 'current' | 'next' | 'confirm', label: string, autoComplete: string) => (
    <Input
      id={`${idPrefix}-${key}`}
      label={label}
      type="password"
      autoComplete={autoComplete}
      value={typed[key]}
      onChange={(e) => setTyped((t) => ({ ...t, [key]: e.target.value }))}
      onKeyDown={onKeyDown}
    />
  );

  return (
    <div className={`rounded-lg border border-gray-200 p-3 ${className}`} role="group" aria-label="Closing date password">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-gray-700">Closing date password:</span>
        <span className="text-sm text-gray-900">{isSet ? 'Set' : 'Not set'}</span>
        <span className="flex-1" />
        {isSet ? (
          <>
            <Button type="button" variant="secondary" size="sm" disabled={!!blocked} onClick={() => open('change')}>Change password</Button>
            <Button type="button" variant="secondary" size="sm" disabled={!!blocked} onClick={() => open('clear')}>Remove password</Button>
            {canReset && (
              <Button type="button" variant="ghost" size="sm" onClick={openReset}>Forgot password</Button>
            )}
          </>
        ) : (
          <Button type="button" variant="secondary" size="sm" disabled={!!blocked} onClick={() => open('set')}>Set password</Button>
        )}
      </div>
      <p className="text-xs text-gray-500 mt-1">
        With a password set, changing the closing date and saving anything dated on or before it need the password. Adjusting journal entries need it too.
      </p>
      {blocked && <p role="note" className="text-xs text-amber-700 mt-1">{blocked}</p>}
      {isSet && !canReset && <p className="text-xs text-gray-500 mt-1">{CLOSING_PASSWORD_RESET_OWNER_ONLY}</p>}

      {resetOpen && isSet && canReset && (
        <div className="mt-3 space-y-3 border-t border-gray-200 pt-3">
          <p className="text-sm font-medium text-gray-900">Reset a forgotten closing date password</p>
          <p className="text-xs text-gray-500">
            {asksAccountPassword
              ? 'You do not need the old closing date password. Type the password you sign in with to show it is you.'
              : 'You do not need the old closing date password. You signed in through your firm sign-in, so no sign-in password is asked for.'}
          </p>
          {asksAccountPassword && resetField('accountPassword', 'Your sign-in password', 'current-password')}
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              className="rounded"
              checked={resetTyped.remove}
              onChange={(e) => setResetTyped((t) => ({ ...t, remove: e.target.checked }))}
            />
            Remove the password instead of setting a new one
          </label>
          {!resetTyped.remove && (
            <>
              {resetField('next', 'New closing date password', 'new-password')}
              {resetField('confirm', 'New closing date password again', 'new-password')}
              <p className="text-xs text-gray-500">At least {CLOSING_PASSWORD_MIN_LENGTH} characters. Keep it somewhere safe: it is not shown again.</p>
            </>
          )}
          {resetProblem && <p role="alert" className="text-sm text-red-600">{resetProblem}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="danger" size="sm" loading={reset.isPending} onClick={askReset}>Reset password</Button>
            <Button type="button" variant="secondary" size="sm" disabled={reset.isPending} onClick={closeReset}>Cancel</Button>
          </div>
        </div>
      )}
      {/* Outside the page's form (this control sits inside the Preferences
          form, and the dialog's buttons would submit it). */}
      {confirmReset && createPortal(
        <ConfirmDialog
          open
          title="Reset the closing date password?"
          message={resetTyped.remove
            ? 'The closing date password is removed. After this, the closing date works without a password. The reset is recorded in the audit log.'
            : 'The old closing date password stops working. Everyone who used it needs the new one. The reset is recorded in the audit log.'}
          confirmLabel={resetTyped.remove ? 'Remove password' : 'Reset password'}
          variant="danger"
          onCancel={() => setConfirmReset(false)}
          onConfirm={doReset}
        />,
        document.body,
      )}

      {action && !blocked && (
        <div className="mt-3 space-y-3 border-t border-gray-200 pt-3">
          <p className="text-sm font-medium text-gray-900">{TITLES[action]}</p>
          {action !== 'set' && field('current', 'Current password', 'off')}
          {action !== 'clear' && (
            <>
              {field('next', 'New password', 'new-password')}
              {field('confirm', 'New password again', 'new-password')}
              <p className="text-xs text-gray-500">At least {CLOSING_PASSWORD_MIN_LENGTH} characters. Keep it somewhere safe: it is not shown again.</p>
            </>
          )}
          {action === 'clear' && (
            <p className="text-xs text-gray-500">After this, the closing date works without a password again.</p>
          )}
          {problem && <p role="alert" className="text-sm text-red-600">{problem}</p>}
          <div className="flex gap-2">
            <Button type="button" variant={action === 'clear' ? 'danger' : 'primary'} size="sm" loading={save.isPending} onClick={submit}>
              {action === 'set' ? 'Save password' : action === 'change' ? 'Save new password' : 'Remove it'}
            </Button>
            <Button type="button" variant="secondary" size="sm" disabled={save.isPending} onClick={close}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}
