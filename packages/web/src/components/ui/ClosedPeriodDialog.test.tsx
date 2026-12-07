// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ApiError } from '../../api/client';
import { closedPeriodRequest, useClosedPeriodPrompt, type ClosedPeriodAnswer } from './ClosedPeriodDialog';

const locked = (details: Record<string, unknown>) => new ApiError('This period was closed.', 'TB_PERIOD_LOCKED', details, 423);

describe('closedPeriodRequest', () => {
  it('asks for the password when the company has one', () => {
    expect(closedPeriodRequest(locked({ lockDate: '2026-06-30', closingPasswordRequired: true, canOverride: false })))
      .toMatchObject({ mode: 'password', wrongPassword: false, message: expect.stringContaining('through 2026-06-30') });
  });
  it('asks staff to confirm when no password is set', () => {
    expect(closedPeriodRequest(locked({ lockDate: '2026-06-30', closingPasswordRequired: false, canOverride: true })))
      .toMatchObject({ mode: 'confirm' });
  });
  it('asks nothing when the user can do neither (a client user), or for another error', () => {
    expect(closedPeriodRequest(locked({ closingPasswordRequired: false, canOverride: false }))).toBeNull();
    expect(closedPeriodRequest(new ApiError('no', 'RECONCILIATION_NOT_LATEST', undefined, 409))).toBeNull();
    expect(closedPeriodRequest(new Error('network'))).toBeNull();
  });
  it('asks again after a wrong password', () => {
    expect(closedPeriodRequest(new ApiError('wrong', 'CLOSING_PASSWORD_INVALID', undefined, 403)))
      .toMatchObject({ mode: 'password', wrongPassword: true });
  });
});

function Harness({ send }: { send: (answer: ClosedPeriodAnswer) => unknown }) {
  const prompt = useClosedPeriodPrompt('Undo reconciliation');
  const run = (answer: ClosedPeriodAnswer = {}) => {
    const err = send(answer);
    if (err && !prompt.handle(err, run)) throw err;
  };
  return <div><button onClick={() => run()}>go</button>{prompt.dialog}</div>;
}

describe('useClosedPeriodPrompt', () => {
  it('sends the action again with the password, and asks again when it is wrong', () => {
    const send = vi.fn<(a: ClosedPeriodAnswer) => unknown>()
      .mockReturnValueOnce(locked({ closingPasswordRequired: true }))
      .mockReturnValueOnce(new ApiError('wrong', 'CLOSING_PASSWORD_INVALID', undefined, 403))
      .mockReturnValueOnce(null);
    render(<Harness send={send} />);
    fireEvent.click(screen.getByText('go'));
    const submit = () => screen.getByRole('button', { name: 'Undo reconciliation' });
    expect(submit()).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Closing date password'), { target: { value: 'not-it' } });
    act(() => { fireEvent.click(submit()); });
    expect(send).toHaveBeenLastCalledWith({ closingPassword: 'not-it' });
    expect(screen.getByText('That closing date password is not correct.')).toBeInTheDocument();
    // The field is empty again: the wrong password is not kept.
    expect((screen.getByLabelText('Closing date password') as HTMLInputElement).value).toBe('');
    fireEvent.change(screen.getByLabelText('Closing date password'), { target: { value: 'the-right-one' } });
    act(() => { fireEvent.click(submit()); });
    expect(send).toHaveBeenLastCalledWith({ closingPassword: 'the-right-one' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a staff confirmation sends overrideConfirmed; Cancel sends nothing', () => {
    const send = vi.fn<(a: ClosedPeriodAnswer) => unknown>()
      .mockReturnValueOnce(locked({ canOverride: true }))
      .mockReturnValueOnce(null)
      .mockReturnValueOnce(locked({ canOverride: true }));
    render(<Harness send={send} />);
    fireEvent.click(screen.getByText('go'));
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Undo reconciliation' })); });
    expect(send).toHaveBeenLastCalledWith({ overrideConfirmed: true });
    fireEvent.click(screen.getByText('go'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(send).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
