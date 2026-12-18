// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Backoff for "poll until the background job finishes" queries.
//
// Several screens poll every few seconds while a job (statement extraction,
// bill capture OCR…) is in flight. A job that never finishes — a dead worker,
// a crashed parse — used to keep that poll going for as long as the page was
// open. These helpers slow the poll down as a job ages and stop it after a
// cap. Normal completion is unchanged: a job that finishes inside the first
// minute is polled at the original rate, and when no job is in flight the
// poll stops exactly as before.
//
// Ages are measured from when THIS tab first saw the job in flight, on the
// client clock. Server timestamps would be skewed against the client clock,
// and a per-query fetch counter never resets, so a page left open would stop
// polling a fresh upload.

export interface PollBackoffOptions {
  /** Interval while the job is young (the original fixed interval). */
  baseMs: number;
  /** The interval never grows past this. */
  maxMs: number;
  /** The interval doubles once per this much job age. Default 60 s. */
  doubleEveryMs?: number;
  /** Stop polling once the youngest in-flight job is this old. Omit to never stop. */
  giveUpAfterMs?: number;
}

/** Default for job polls: original rate for a minute, ≤30 s, stop after 10 min. */
export const JOB_POLL_GIVE_UP_MS = 10 * 60_000;

/** The interval for a job of the given age, or false to stop polling. */
export function backoffInterval(ageMs: number, opts: PollBackoffOptions): number | false {
  const age = Math.max(0, ageMs);
  if (opts.giveUpAfterMs != null && age >= opts.giveUpAfterMs) return false;
  const steps = Math.floor(age / (opts.doubleEveryMs ?? 60_000));
  // Cap the exponent so a huge age cannot overflow to Infinity before min().
  return Math.min(opts.maxMs, opts.baseMs * 2 ** Math.min(steps, 30));
}

/**
 * Remembers when each in-flight job id was first seen. Ids that drop out of
 * the in-flight set are forgotten, so a job that is retried later starts
 * fresh.
 */
export class InFlightTracker {
  private readonly firstSeen = new Map<string, number>();

  /**
   * Record the current in-flight ids and return the age of the YOUNGEST one
   * (a new upload resets the poll to full speed even while an older job is
   * stuck), or null when nothing is in flight.
   */
  youngestAge(inFlightIds: readonly string[], now: number = Date.now()): number | null {
    const live = new Set(inFlightIds);
    for (const id of this.firstSeen.keys()) {
      if (!live.has(id)) this.firstSeen.delete(id);
    }
    if (live.size === 0) return null;
    let newest = -Infinity;
    for (const id of live) {
      let seen = this.firstSeen.get(id);
      if (seen === undefined) {
        seen = now;
        this.firstSeen.set(id, seen);
      }
      if (seen > newest) newest = seen;
    }
    return now - newest;
  }
}

/** refetchInterval value for a query that polls while any of `inFlightIds` runs. */
export function jobPollInterval(
  tracker: InFlightTracker,
  inFlightIds: readonly string[],
  opts: PollBackoffOptions,
  now: number = Date.now(),
): number | false {
  const age = tracker.youngestAge(inFlightIds, now);
  return age == null ? false : backoffInterval(age, opts);
}
