// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Owner decision 2026-12-22 (third Q&A): with no mail service the invite is
// still created and its link is shown ONCE in a copyable box. Nothing says
// it was emailed.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { passthroughMutation } from '../../test-mocks';

const createMutate = vi.fn();
vi.mock('../../api/hooks/useBankConnectInvites', () => ({
  useCreateBankConnectInvite: () => ({ ...passthroughMutation(), mutate: createMutate }),
}));
const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
vi.mock('../../components/ui/Toaster', () => ({ useToast: () => toast }));

import { InviteClientModal } from './InviteClientModal';
import { InviteLinkBox, notSetUpSentence, undeliveredLink } from './InviteLinkBox';

type Opts = { onSuccess?: (r: unknown) => void; onError?: (e: unknown) => void };
const LINK = 'https://books.example.com/connect/0123abcd';

beforeEach(() => {
  createMutate.mockReset();
  toast.success.mockReset(); toast.error.mockReset();
});

const fillAndSend = () => {
  fireEvent.change(screen.getByLabelText(/Client name/), { target: { value: 'Jane Smith' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'jane@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send invite' }));
};

describe('InviteClientModal with no mail service', () => {
  it('shows the link to copy instead of a "sent" message, and closes on Done', async () => {
    createMutate.mockImplementation((_i: unknown, o?: Opts) => o?.onSuccess?.({
      inviteId: 'inv-1', channels: [], delivered: false, notConfigured: ['email'], link: LINK,
    }));
    const onClose = vi.fn();
    render(<InviteClientModal onClose={onClose} />);
    fillAndSend();
    const field = await screen.findByLabelText('Link for the client') as HTMLInputElement;
    expect(field.value).toBe(LINK);
    expect(screen.getByText('Invite created. It was not sent.')).toBeTruthy();
    expect(screen.getByText(/Email is not set up\. Copy this link and send it to Jane Smith yourself\./)).toBeTruthy();
    expect(screen.getByText(/shown only once/)).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a delivered invite says how it was sent and shows no link', () => {
    createMutate.mockImplementation((_i: unknown, o?: Opts) => o?.onSuccess?.({ inviteId: 'inv-1', channels: ['email'], delivered: true }));
    const onClose = vi.fn();
    render(<InviteClientModal onClose={onClose} />);
    fillAndSend();
    expect(toast.success).toHaveBeenCalledWith('Invite sent via email.');
    expect(screen.queryByLabelText('Link for the client')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a link is ignored when something was delivered, and nothing-sent without a link is an error', () => {
    expect(undeliveredLink({ channels: ['sms'], link: LINK })).toBeNull();
    expect(undeliveredLink({ channels: [], link: LINK })).toBe(LINK);
    expect(undeliveredLink({ channels: [] })).toBeNull();
    createMutate.mockImplementation((_i: unknown, o?: Opts) => o?.onSuccess?.({ inviteId: 'inv-1', channels: [] }));
    const onClose = vi.fn();
    render(<InviteClientModal onClose={onClose} />);
    fillAndSend();
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/was not sent/));
    expect(toast.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('InviteLinkBox', () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  afterEach(() => {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else delete (navigator as { clipboard?: unknown }).clipboard;
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });
  });

  it('names what is not set up', () => {
    expect(notSetUpSentence(['email'])).toBe('Email is not set up.');
    expect(notSetUpSentence(['sms'])).toBe('Text messaging is not set up.');
    expect(notSetUpSentence(['email', 'sms'])).toBe('Email and text messaging are not set up.');
    expect(notSetUpSentence(undefined)).toBe('Email is not set up.');
  });

  it('copies the link to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
    render(<InviteLinkBox invite={{ link: LINK, recipientName: 'Jane Smith', notConfigured: ['email'] }} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(LINK));
    expect(await screen.findByText('Link copied.')).toBeTruthy();
  });

  it('on plain HTTP (no clipboard) it selects the link and says how to copy it', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });
    (document as { execCommand?: unknown }).execCommand = vi.fn(() => false);
    render(<InviteLinkBox invite={{ link: LINK, recipientName: 'Jane Smith' }} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByText(/Could not copy\. The link is selected/)).toBeTruthy();
    const field = screen.getByLabelText('Link for the client') as HTMLInputElement;
    expect(field.selectionEnd).toBe(LINK.length);
  });
});
