// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * Pure rules over a verified key and dates.
 */
import { z } from 'zod/v4';
import { addDays, parseDate } from './date.js';
import {
  dateSchema,
  intSchema,
  type Build,
  type KeyPayload,
  type Line,
  type Product,
} from './model.js';

/** Days of grace when more staff hold a Pro seat than the line has. */
export const GRACE_DAYS = 30;
/** Days of the no-key trial. */
export const TRIAL_DAYS = 90;

/** The line for `product`, or null. Each app reads only its own line. */
export function lineFor(payload: KeyPayload, product: Product): Line | null {
  return payload.entitlements.find((l) => l.product === product) ?? null;
}

const buildSchema = z.object({ major: intSchema(1), major_released_on: dateSchema });

function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown, what: string): T {
  const r = schema.safeParse(value);
  if (!r.success) {
    const where = r.error.issues.map((i) => i.path.join('.') || '(root)').join(', ');
    throw new TypeError(`${what}: invalid input at ${where}`);
  }
  return r.data;
}

/**
 * The major-version rule: `build.major <= line.major ||
 * build.major_released_on <= line.free_majors_until`. Applies to `developer` lines too.
 * When false, treat the product as having zero seats (`seatState` with `seats: 0`).
 * Throws a `TypeError` for a malformed `build`.
 */
export function proAllowed(line: Line, build: Build): boolean {
  const b = parseOrThrow(buildSchema, build, 'proAllowed build');
  return b.major <= line.major || b.major_released_on <= line.free_majors_until;
}

/** The display string, `"Licensed to <firm name>"`. */
export function licensedTo(payload: KeyPayload): string {
  return `Licensed to ${payload.firm.name}`;
}

/** Orders keys by `issued`, then `seq`: negative, zero or positive. */
export function compareKeys(a: KeyPayload, b: KeyPayload): number {
  if (a.issued !== b.issued) return a.issued < b.issued ? -1 : 1;
  return Math.sign(a.seq - b.seq);
}

/**
 * Whether `a` is strictly newer than `b`. Replace the held key `k` with a
 * candidate `c` only if `newerKey(c, k)`; an equal key is not a replacement.
 */
export function newerKey(a: KeyPayload, b: KeyPayload): boolean {
  return compareKeys(a, b) > 0;
}

/** A staff member holding a Pro seat. */
export interface SeatAssignment {
  /** The app's staff ID (opaque). */
  id: string;
  /** When the seat was assigned, Unix time in milliseconds. */
  assigned_at: number;
}

/** Input to `seatState`. */
export interface SeatInput {
  /** The line's `seats`, or 0 when `proAllowed` is false (or there is no line). */
  seats: number;
  /** Staff holding a Pro seat. Apps without per-user seats pass `[{ id: 'install', assigned_at: 0 }]`. */
  assigned: readonly SeatAssignment[];
  /** The stored grace start for this (`firm.id`, product), or null. */
  grace_started_on: string | null;
  /** Today, `YYYY-MM-DD` (the app's local UTC date). */
  today: string;
}

export type SeatStatus = 'ok' | 'grace' | 'over';

/** Result of `seatState`. */
export interface SeatState {
  status: SeatStatus;
  /**
   * Store this per (`firm.id`, product) after every call: a date keeps it, null clears it.
   * Installing a new key does not reset it; only status `ok` does.
   */
  grace_started_on: string | null;
  /** The last day of grace (start + 29 days), or null when there is no grace. */
  grace_ends_on: string | null;
  /** The most recently assigned extra seats, read-only, oldest first. Empty unless `over`. */
  read_only_ids: string[];
}

const seatInputSchema = z.object({
  seats: intSchema(0),
  assigned: z.array(z.object({ id: z.string(), assigned_at: intSchema(0) })),
  grace_started_on: dateSchema.nullable(),
  today: dateSchema,
});

/**
 * Seat and grace state. Grace is 30 days counting the start day; from
 * day 31 the most recently assigned extra seats are read-only. Throws a `TypeError` for
 * malformed input.
 */
export function seatState(input: SeatInput): SeatState {
  const {
    seats,
    assigned,
    grace_started_on: stored,
    today,
  } = parseOrThrow(seatInputSchema, input, 'seatState input');
  if (assigned.length <= seats) {
    return { status: 'ok', grace_started_on: null, grace_ends_on: null, read_only_ids: [] };
  }
  const started = stored ?? today;
  const endsOn = addDays(started, GRACE_DAYS - 1);
  if (parseDate(today)! <= parseDate(endsOn)!) {
    return { status: 'grace', grace_started_on: started, grace_ends_on: endsOn, read_only_ids: [] };
  }
  // Stable sort: ties keep input order (never compare IDs).
  const sorted = [...assigned].sort((x, y) => x.assigned_at - y.assigned_at);
  return {
    status: 'over',
    grace_started_on: started,
    grace_ends_on: endsOn,
    read_only_ids: sorted.slice(seats).map((a) => a.id),
  };
}

/** Input to `trialState`. */
export interface TrialInput {
  /** First sign-in (or first run), `YYYY-MM-DD`, the app's local clock. */
  first_use_on: string;
  /** Today, `YYYY-MM-DD`. */
  today: string;
}

/** Result of `trialState`. */
export interface TrialState {
  /** Days 1–90. From day 91 Pro tools are read-only until a key is installed. */
  active: boolean;
  /** Trial day, at least 1 (a clock set back gives day 1). */
  day: number;
  /** The last trial day (first use + 89 days). */
  ends_on: string;
}

const trialInputSchema = z.object({ first_use_on: dateSchema, today: dateSchema });

/** The 90-day no-key trial. Throws a `TypeError` for malformed input. */
export function trialState(input: TrialInput): TrialState {
  const { first_use_on, today } = parseOrThrow(trialInputSchema, input, 'trialState input');
  const day = Math.max(1, parseDate(today)! - parseDate(first_use_on)! + 1);
  return { active: day <= TRIAL_DAYS, day, ends_on: addDays(first_use_on, TRIAL_DAYS - 1) };
}
