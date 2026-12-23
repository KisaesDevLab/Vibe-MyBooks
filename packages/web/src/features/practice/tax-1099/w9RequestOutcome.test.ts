// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { describeW9Request } from './w9RequestOutcome';

describe('describeW9Request', () => {
  it('says sent only for what a real service took', () => {
    expect(describeW9Request({
      requestId: 'r', channels: ['email'], delivered: ['email'], viaEmailStub: false, viaSmsStub: false,
    })).toEqual({ sent: true, partial: false, message: 'Sent by email.' });
    expect(describeW9Request({
      requestId: 'r', channels: ['email', 'sms'], delivered: ['email', 'sms'],
    })).toEqual({ sent: true, partial: false, message: 'Sent by email and text.' });
  });

  it('does not claim success when no mail service is set up', () => {
    const o = describeW9Request({
      requestId: 'r', channels: ['email'], delivered: [], viaEmailStub: true, viaSmsStub: false,
    });
    expect(o.sent).toBe(false);
    expect(o.message).toContain('nothing was sent');
    expect(o.message).toContain('SMTP is not configured');
    expect(o.message).not.toMatch(/^Sent/);
  });

  it('names both missing services', () => {
    const o = describeW9Request({
      requestId: 'r', channels: ['email', 'sms'], delivered: [], viaEmailStub: true, viaSmsStub: true,
    });
    expect(o.sent).toBe(false);
    expect(o.message).toContain('SMTP is not configured');
    expect(o.message).toContain('No SMS provider is set up');
  });

  it('reports the email as sent and the text as not sent', () => {
    expect(describeW9Request({
      requestId: 'r', channels: ['email', 'sms'], delivered: ['email'], viaEmailStub: false, viaSmsStub: true,
    })).toEqual({
      sent: true,
      partial: true,
      message: 'Sent by email. No SMS provider is set up, so no text was sent (it was only logged on the server).',
    });
  });

  it('shows a failed text next to a sent email', () => {
    expect(describeW9Request({
      requestId: 'r', channels: ['email'], delivered: ['email'], smsError: 'number not reachable',
    }).message).toBe('Sent by email. The text failed: number not reachable');
  });

  it('falls back to the old answer shape from a server without the new fields', () => {
    expect(describeW9Request({ requestId: 'r', channels: ['email'] })).toEqual({ sent: true, partial: false, message: 'Sent by email.' });
  });
});
