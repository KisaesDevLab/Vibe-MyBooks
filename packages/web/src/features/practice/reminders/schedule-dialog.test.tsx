// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// New reminder schedule dialog: it offers only triggers that send, keeps
// question schedules on email (the server sends those by email whatever is
// chosen), and sends the time zone the quiet hours are read in.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderRoute } from '../../../test-utils';

vi.mock('../../../providers/CompanyProvider', () => ({
  useCompanyContext: () => ({ activeCompanyId: 'co1', activeCompanyName: 'Co', companies: [] }),
}));

import { AddScheduleModal, browserTimeZone } from './RemindersPage';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 's1' }) });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const open = () => renderRoute(<AddScheduleModal onClose={() => {}} onCreated={() => {}} />);
const sentBody = () => JSON.parse(String((fetchMock.mock.calls[0]![1] as RequestInit).body)) as Record<string, unknown>;
const select = (current: string) => screen.getByDisplayValue(current) as HTMLSelectElement;

describe('new reminder schedule dialog', () => {
  it('offers only the triggers that send', () => {
    open();
    expect(Array.from(select('Unanswered question').options).map((o) => o.value))
      .toEqual(['unanswered_question', 'doc_request', 'categorize_reminder']);
  });

  it('keeps a question schedule on email and says why', async () => {
    open();
    const channel = select('Email only');
    expect(channel).toBeDisabled();
    expect(Array.from(channel.options).map((o) => o.value)).toEqual(['email_only']);
    expect(screen.getByText('Question reminders are sent by email.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody()).toMatchObject({ triggerType: 'unanswered_question', channelStrategy: 'email_only' });
  });

  it('a channel picked for another trigger does not leak into a question schedule', async () => {
    open();
    fireEvent.change(select('Unanswered question'), { target: { value: 'doc_request' } });
    const channel = select('Email only');
    expect(channel).not.toBeDisabled();
    fireEvent.change(channel, { target: { value: 'both' } });
    fireEvent.change(select('Document request'), { target: { value: 'unanswered_question' } });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody()['channelStrategy']).toBe('email_only');
  });

  it('lets a document-request schedule use text messages', async () => {
    open();
    fireEvent.change(select('Unanswered question'), { target: { value: 'doc_request' } });
    fireEvent.change(select('Email only'), { target: { value: 'escalating' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody()).toMatchObject({ triggerType: 'doc_request', channelStrategy: 'escalating' });
  });

  it('sends the browser time zone unless another is picked', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody()['timezone']).toBe(browserTimeZone());
  });

  it('sends the time zone that was picked', async () => {
    open();
    const zone = screen.getByLabelText('Time zone for quiet hours') as HTMLSelectElement;
    expect(Array.from(zone.options).map((o) => o.value)).toContain('UTC');
    const other = browserTimeZone() === 'UTC' ? zone.options[zone.options.length - 1]!.value : 'UTC';
    fireEvent.change(zone, { target: { value: other } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody()['timezone']).toBe(other);
  });
});
