// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { backoffInterval, InFlightTracker, jobPollInterval, JOB_POLL_GIVE_UP_MS } from './pollBackoff';

const OPTS = { baseMs: 4000, maxMs: 30_000, giveUpAfterMs: JOB_POLL_GIVE_UP_MS };

describe('backoffInterval', () => {
  it('keeps the original rate for the first minute, then doubles up to the cap', () => {
    expect(backoffInterval(0, OPTS)).toBe(4000);
    expect(backoffInterval(59_999, OPTS)).toBe(4000);
    expect(backoffInterval(60_000, OPTS)).toBe(8000);
    expect(backoffInterval(120_000, OPTS)).toBe(16_000);
    expect(backoffInterval(180_000, OPTS)).toBe(30_000);
    expect(backoffInterval(540_000, OPTS)).toBe(30_000);
  });

  it('stops at the give-up age, and never without one', () => {
    expect(backoffInterval(JOB_POLL_GIVE_UP_MS, OPTS)).toBe(false);
    expect(backoffInterval(10 * JOB_POLL_GIVE_UP_MS, { baseMs: 2000, maxMs: 8000 })).toBe(8000);
  });
});

describe('jobPollInterval', () => {
  it('returns false when nothing is in flight', () => {
    expect(jobPollInterval(new InFlightTracker(), [], OPTS, 0)).toBe(false);
  });

  it('ages a job from when it was first seen and gives up on a stuck one', () => {
    const t = new InFlightTracker();
    expect(jobPollInterval(t, ['a'], OPTS, 1_000)).toBe(4000);
    expect(jobPollInterval(t, ['a'], OPTS, 1_000 + 61_000)).toBe(8000);
    expect(jobPollInterval(t, ['a'], OPTS, 1_000 + JOB_POLL_GIVE_UP_MS)).toBe(false);
  });

  it('a fresh job resets to full speed even while an older one is stuck', () => {
    const t = new InFlightTracker();
    jobPollInterval(t, ['old'], OPTS, 0);
    expect(jobPollInterval(t, ['old'], OPTS, JOB_POLL_GIVE_UP_MS)).toBe(false);
    expect(jobPollInterval(t, ['old', 'new'], OPTS, JOB_POLL_GIVE_UP_MS + 5)).toBe(4000);
  });

  it('forgets jobs that finished, so a retry starts fresh', () => {
    const t = new InFlightTracker();
    jobPollInterval(t, ['a'], OPTS, 0);
    jobPollInterval(t, [], OPTS, 300_000);
    expect(jobPollInterval(t, ['a'], OPTS, 300_001)).toBe(4000);
  });
});
