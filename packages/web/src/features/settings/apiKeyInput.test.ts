// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { buildCreateKeyInput } from './apiKeyInput';

describe('buildCreateKeyInput', () => {
  it('never sends a role, and no scopes for Full Access', () => {
    const input = buildCreateKeyInput('Claude Desktop', ['all']);
    expect(input).toEqual({ name: 'Claude Desktop' });
    expect('role' in input).toBe(false);
  });

  it('sends scopes only when narrowed', () => {
    expect(buildCreateKeyInput('Reports', ['read', 'reports'])).toEqual({ name: 'Reports', scopes: 'read,reports' });
  });

  it('sends the Practice scopes when they are ticked', () => {
    expect(buildCreateKeyInput('Practice', ['practice_read', 'practice'])).toEqual({ name: 'Practice', scopes: 'practice_read,practice' });
  });

  it('passes the expiry through when one is set', () => {
    expect(buildCreateKeyInput('k', ['all'], '2027-01-01T00:00:00.000Z')).toEqual({ name: 'k', expiresAt: '2027-01-01T00:00:00.000Z' });
  });
});
