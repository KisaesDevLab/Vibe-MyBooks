// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The closing date password control shared by Settings > Preferences and
// Trial Balance settings: set, change, remove; disabled with a reason for
// people the rule refuses; no current password sent when none is set.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, act, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import {
  CLOSING_PASSWORD_EDITORS_ONLY, CLOSING_PASSWORD_NEEDS_SETTINGS, CLOSING_PASSWORD_RESET_OWNER_ONLY,
} from '../../utils/closingDate';

const mutate = vi.fn();
const resetMutate = vi.fn();
vi.mock('../../api/hooks/useClosingDate', () => ({
  useSetClosingPassword: () => ({ mutate, isPending: false }),
  useResetClosingPassword: () => ({ mutate: resetMutate, isPending: false }),
}));
// Who is signed in. Default: an accountant (may change the password with
// the current one, may not reset a forgotten one).
const who = { isOwner: false, isSuperAdmin: false };
vi.mock('../../api/hooks/useFirmCapabilities', () => ({
  useFirmCapabilities: () => who,
}));
let canEdit = true;
vi.mock('./ViewOnlyNotice', () => ({
  useCanEditCompanySettings: () => canEdit,
}));

const { ClosingPasswordControl } = await import('./ClosingPasswordControl');

const notSet = { closingDate: '2026-06-30', closingPasswordSet: false, canChangeClosingDate: true };
const isSet = { closingDate: '2026-06-30', closingPasswordSet: true, canChangeClosingDate: true };
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => { mutate.mockReset(); resetMutate.mockReset(); canEdit = true; who.isOwner = false; who.isSuperAdmin = false; });

describe('ClosingPasswordControl', () => {
  it('shows nothing until the server has answered', () => {
    const { container } = renderRoute(<ClosingPasswordControl status={undefined} />);
    expect(container.querySelector('[role="group"]')).toBeNull();
  });

  it('none set: sets a first password and sends no current password', () => {
    renderRoute(<ClosingPasswordControl status={notSet} />);
    expect(screen.getByText('Not set')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change password' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Set password' }));
    expect(screen.queryByLabelText('Current password')).toBeNull();

    type('New password', 'short');
    type('New password again', 'short');
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 12 characters/);

    type('New password', 'a-new-password-1');
    type('New password again', 'a-new-password-1');
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0]![0]).toEqual({ newPassword: 'a-new-password-1' });
  });

  it('set: change asks for the current password and sends both', () => {
    renderRoute(<ClosingPasswordControl status={isSet} />);
    expect(screen.getByText('Set')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    type('New password', 'a-new-password-1');
    type('New password again', 'a-new-password-1');
    fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(mutate).not.toHaveBeenCalled(); // the current one is missing
    type('Current password', 'old-password-123');
    fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(mutate.mock.calls[0]![0]).toEqual({ currentPassword: 'old-password-123', newPassword: 'a-new-password-1' });
  });

  it('set: remove sends the current password and newPassword null; a wrong one is said plainly', () => {
    renderRoute(<ClosingPasswordControl status={isSet} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove password' }));
    type('Current password', 'old-password-123');
    fireEvent.click(screen.getByRole('button', { name: 'Remove it' }));
    expect(mutate.mock.calls[0]![0]).toEqual({ currentPassword: 'old-password-123', newPassword: null });
    const { onError } = mutate.mock.calls[0]![1] as { onError: (e: unknown) => void };
    act(() => onError(new Error('boom')));
    expect(screen.getByRole('alert')).toHaveTextContent('The closing date password was not saved. Try again.');
  });

  it('Enter in a field saves the panel and does not submit a form around it', () => {
    const outer = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    renderRoute(<form onSubmit={outer}><ClosingPasswordControl status={isSet} /></form>);
    fireEvent.click(screen.getByRole('button', { name: 'Remove password' }));
    type('Current password', 'old-password-123');
    const notPrevented = fireEvent.keyDown(screen.getByLabelText('Current password'), { key: 'Enter' });
    expect(notPrevented).toBe(false); // default prevented: no implicit form submit
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });

  it('someone the rule refuses sees disabled buttons and the reason', () => {
    renderRoute(<ClosingPasswordControl status={{ ...isSet, canChangeClosingDate: false }} />);
    expect(screen.getByRole('button', { name: 'Change password' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove password' })).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent(CLOSING_PASSWORD_EDITORS_ONLY);
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(screen.queryByLabelText('Current password')).toBeNull();
  });

  it('without the Company Settings permission the buttons are disabled with that reason', () => {
    canEdit = false;
    renderRoute(<ClosingPasswordControl status={notSet} />);
    expect(screen.getByRole('button', { name: 'Set password' })).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent(CLOSING_PASSWORD_NEEDS_SETTINGS);
  });
});

// Owner decision 2026-12-22 (fourth Q&A): a forgotten closing date password
// can be reset in the web app by the company owner or a super admin, with
// their own sign-in password, after a confirmation. Nobody else gets the button.
describe('ClosingPasswordControl: forgotten password reset', () => {
  const openReset = () => {
    renderRoute(<ClosingPasswordControl status={isSet} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password' }));
  };

  it('an accountant has no reset button, only the line saying who can', () => {
    renderRoute(<ClosingPasswordControl status={isSet} />);
    expect(screen.getByRole('button', { name: 'Change password' })).not.toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Forgot password' })).toBeNull();
    expect(screen.getByText(CLOSING_PASSWORD_RESET_OWNER_ONLY)).toBeInTheDocument();
  });

  it('with no password set there is nothing to reset', () => {
    who.isOwner = true;
    renderRoute(<ClosingPasswordControl status={notSet} />);
    expect(screen.queryByRole('button', { name: 'Forgot password' })).toBeNull();
    expect(screen.queryByText(CLOSING_PASSWORD_RESET_OWNER_ONLY)).toBeNull();
  });

  it('an owner without the Company Settings permission has no reset button', () => {
    who.isOwner = true;
    canEdit = false;
    renderRoute(<ClosingPasswordControl status={isSet} />);
    expect(screen.queryByRole('button', { name: 'Forgot password' })).toBeNull();
  });

  it('the owner resets it: sign-in password, new password twice, a confirmation, then one request', () => {
    who.isOwner = true;
    openReset();
    expect(screen.queryByText(CLOSING_PASSWORD_RESET_OWNER_ONLY)).toBeNull();
    // The old closing date password is not asked for.
    expect(screen.queryByLabelText('Current password')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your sign-in password.');
    type('Your sign-in password', 'my-sign-in-pass');
    type('New closing date password', 'a-new-password-1');
    type('New closing date password again', 'a-different-one-1');
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(screen.getByRole('alert')).toHaveTextContent('The two new passwords do not match.');
    expect(screen.queryByRole('dialog')).toBeNull();

    type('New closing date password again', 'a-new-password-1');
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    // Asked first; nothing is sent yet.
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Reset the closing date password?');
    expect(dialog).toHaveTextContent('recorded in the audit log');
    expect(resetMutate).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset password' }));
    expect(resetMutate).toHaveBeenCalledTimes(1);
    expect(resetMutate.mock.calls[0]![0]).toEqual({ accountPassword: 'my-sign-in-pass', newPassword: 'a-new-password-1' });
    // The ordinary route (which needs the old password) is not used.
    expect(mutate).not.toHaveBeenCalled();

    const { onSuccess } = resetMutate.mock.calls[0]![1] as { onSuccess: () => void };
    act(() => onSuccess());
    // The panel closes and the typed passwords are gone.
    expect(screen.queryByLabelText('Your sign-in password')).toBeNull();
  });

  it('cancelling the confirmation sends nothing', () => {
    who.isOwner = true;
    openReset();
    type('Your sign-in password', 'my-sign-in-pass');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remove the password instead of setting a new one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(resetMutate).not.toHaveBeenCalled();
  });

  it('a super admin can remove it; a wrong sign-in password is said plainly', async () => {
    who.isSuperAdmin = true;
    openReset();
    type('Your sign-in password', 'not-it');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remove the password instead of setting a new one' }));
    expect(screen.queryByLabelText('New closing date password')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove password' }));
    expect(resetMutate.mock.calls[0]![0]).toEqual({ accountPassword: 'not-it', newPassword: null });

    const { ApiError } = await import('../../api/client');
    const { onError } = resetMutate.mock.calls[0]![1] as { onError: (e: unknown) => void };
    act(() => onError(new ApiError('Your sign-in password is not correct.', 'ACCOUNT_PASSWORD_INVALID', undefined, 403)));
    expect(screen.getByRole('alert')).toHaveTextContent('Your sign-in password is not correct.');
    // Still open, so it can be typed again.
    expect(screen.getByLabelText('Your sign-in password')).toBeInTheDocument();
  });

  it('the confirmation is outside a form the control sits in, so it does not submit it', () => {
    who.isOwner = true;
    const outer = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    renderRoute(<form onSubmit={outer}><ClosingPasswordControl status={isSet} /></form>);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password' }));
    type('Your sign-in password', 'my-sign-in-pass');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remove the password instead of setting a new one' }));
    const notPrevented = fireEvent.keyDown(screen.getByLabelText('Your sign-in password'), { key: 'Enter' });
    expect(notPrevented).toBe(false);
    const dialog = screen.getByRole('dialog');
    expect(dialog.closest('form')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove password' }));
    expect(resetMutate).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });
});

// Owner decision 2026-12-23 (fifth Q&A): an owner signed in through single
// sign-on has no MyBooks password to type. When the server's status says
// this session needs none, the field is gone and the confirmation is all
// there is. The server decides again on the request.
describe('ClosingPasswordControl: reset from a single sign-on session', () => {
  const ssoStatus = { ...isSet, resetNeedsAccountPassword: false };

  it('no sign-in password field; the confirmation still comes first; no accountPassword is sent', () => {
    who.isOwner = true;
    renderRoute(<ClosingPasswordControl status={ssoStatus} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password' }));
    expect(screen.queryByLabelText('Your sign-in password')).toBeNull();
    expect(screen.getByText(/You signed in through your firm sign-in/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 12 characters/);
    type('New closing date password', 'a-new-password-1');
    type('New closing date password again', 'a-new-password-1');
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    const dialog = screen.getByRole('dialog');
    expect(resetMutate).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset password' }));
    expect(resetMutate).toHaveBeenCalledTimes(1);
    expect(resetMutate.mock.calls[0]![0]).toEqual({ newPassword: 'a-new-password-1' });
  });

  it('the field stays when the server says it is needed, or says nothing (older server)', () => {
    who.isOwner = true;
    const { unmount } = renderRoute(<ClosingPasswordControl status={{ ...isSet, resetNeedsAccountPassword: true }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password' }));
    expect(screen.getByLabelText('Your sign-in password')).toBeInTheDocument();
    unmount();
    renderRoute(<ClosingPasswordControl status={isSet} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password' }));
    expect(screen.getByLabelText('Your sign-in password')).toBeInTheDocument();
  });

  it('someone who may not reset still has no button, whatever the status says', () => {
    renderRoute(<ClosingPasswordControl status={ssoStatus} />);
    expect(screen.queryByRole('button', { name: 'Forgot password' })).toBeNull();
    expect(screen.getByText(CLOSING_PASSWORD_RESET_OWNER_ONLY)).toBeInTheDocument();
  });

  it('if the server asks for the sign-in password after all, the field appears and the next try sends it', async () => {
    who.isOwner = true;
    renderRoute(<ClosingPasswordControl status={ssoStatus} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remove the password instead of setting a new one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove password' }));
    expect(resetMutate.mock.calls[0]![0]).toEqual({ newPassword: null });

    const { ApiError } = await import('../../api/client');
    const { onError } = resetMutate.mock.calls[0]![1] as { onError: (e: unknown) => void };
    act(() => onError(new ApiError('Enter your sign-in password.', 'ACCOUNT_PASSWORD_REQUIRED', undefined, 400)));
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter your sign-in password/);
    type('Your sign-in password', 'my-sign-in-pass');
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove password' }));
    expect(resetMutate.mock.calls[1]![0]).toEqual({ accountPassword: 'my-sign-in-pass', newPassword: null });
  });
});
