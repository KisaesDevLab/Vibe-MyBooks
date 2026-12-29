// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * What the license key, the trial and the seats allow today. Pure: the store
 * and the clock are passed in. The key is checked here, on this server;
 * nothing is ever sent anywhere.
 *
 * The key, the trial and the seats belong to the whole install (one firm
 * with many companies), never to a company.
 */

import {
  lineFor,
  newerKey,
  parseDate,
  proAllowed,
  seatState,
  trialState,
  verifyKey,
  verifyRevocations,
  type Build,
  type KeyPayload,
  type Line,
  type RevocationList,
  type VerifyReason,
} from './vmf/index.js';
import type { Shipped } from './shipped.js';

export const PRODUCT = 'mybooks';
export const BUY_URL = 'https://vibemyfirm.com/firm-page';
/** Super admins hear about the end of the trial this many days ahead. */
export const TRIAL_NOTICE_DAYS = 14;

export interface Licensing {
  keys: Shipped['keys'];
  revoked: RevocationList | null;
  build: Build;
}

/** What the version ships, ready to use. A list it can't read is left out and never stops the app. */
export function licensing(shipped: Shipped, warn: (message: string) => void): Licensing {
  let revoked: RevocationList | null = null;
  if (shipped.revocations) {
    try {
      const r = verifyRevocations(shipped.revocations, shipped.keys);
      if (r.ok) revoked = r.list;
      else warn(`the list of cancelled license keys can't be used (${r.reason})`);
    } catch {
      warn("the list of cancelled license keys can't be used");
    }
  }
  return { keys: shipped.keys, revoked, build: shipped.build };
}

/** No license key can exist until a version trusts a key that signs them; until then nothing asks for one. */
export const asksForKey = (l: Licensing): boolean => Object.keys(l.keys).length > 0;

const INCOMPLETE = "This isn't a whole license key. Copy all of it and paste it again.";
/** Why a key can't be used, for the person who entered it. */
export const KEY_PROBLEMS: Record<VerifyReason | 'no_line', string> = {
  bad_prefix: "This isn't a license key. A license key starts with VMF1.",
  bad_format: INCOMPLETE,
  bad_base64: INCOMPLETE,
  bad_json: INCOMPLETE,
  bad_signature: 'Part of this license key was changed or lost. Copy all of it and paste it again.',
  unknown_kid: "This version of MyBooks doesn't recognize this license key. Update MyBooks, then try again.",
  bad_field: "This version of MyBooks can't read this license key. Update MyBooks, then try again.",
  revoked: 'This license key was canceled. If your firm has a newer key, use that one.',
  no_line: "This license key doesn't include Vibe MyBooks.",
};

export type Checked = { ok: true; payload: KeyPayload } | { ok: false; reason: VerifyReason };

export function checkKey(l: Licensing, text: string): Checked {
  try {
    return verifyKey(text, { trustedKeys: l.keys, ...(l.revoked ? { revocations: l.revoked } : {}) });
  } catch {
    // Only a malformed key in shipped.ts gets here; a test keeps that out.
    return { ok: false, reason: 'unknown_kid' };
  }
}

export interface Seat {
  user_id: string;
  /** Unix time in milliseconds. */
  assigned_at: number;
}

/** What the install keeps (store.ts). */
export interface StoredLicense {
  trial_started_on: string | null;
  /** The key saved on the License page. */
  key: { text: string; saved_at: string; saved_by: string } | null;
  seats: Seat[];
  /** The start of the running grace period, by the key's `firm.id`. */
  grace: Record<string, string>;
  /** What is stored can't be read; the rest is then empty. Never stored itself. */
  unreadable?: true;
}

/** An active staff sign-in. One person can have several, one per company, with the same email. */
export interface StaffUser {
  id: string;
  email: string;
}

export interface Held {
  payload: KeyPayload;
  source: 'page' | 'file';
  line: Line | null;
}

export interface Snapshot {
  trial: { active: boolean; day: number; days_left: number; ends_on: string } | null;
  /** The newest valid key, or null. */
  held: Held | null;
  /** Whether the key has a MyBooks line that covers this version. */
  covers: boolean;
  /** People with a Pro seat, and how many the key pays for (null: no limit, or no line). */
  seats_used: number;
  seats_limit: number | null;
  status: 'trial' | 'no_key' | 'no_line' | 'ok' | 'grace' | 'over';
  grace: { ends_on: string; days_left: number } | null;
  /** Emails (lower case) of people with a seat, and of those whose seat is over the limit. */
  seated: ReadonlySet<string>;
  read_only: ReadonlySet<string>;
  /** Why a key that is present isn't used, by where it is. */
  problems: Partial<Record<Held['source'], VerifyReason>>;
  /** Grace start to keep for this firm: a date, null to clear it, undefined for no change. */
  grace_to_store?: { firm_id: string; started_on: string | null };
}

const lower = (s: string): string => s.trim().toLowerCase();
const daysThrough = (today: string, last: string): number => Math.max(0, parseDate(last)! - parseDate(today)! + 1);

/** The newest valid key of the two places it can be in. */
export function heldKey(
  l: Licensing,
  texts: Partial<Record<Held['source'], string | null>>,
): Pick<Snapshot, 'held' | 'problems'> {
  let best: { payload: KeyPayload; source: Held['source'] } | null = null;
  const problems: Snapshot['problems'] = {};
  for (const source of ['page', 'file'] as const) {
    const text = texts[source];
    if (!text) continue;
    const r = checkKey(l, text);
    if (!r.ok) problems[source] = r.reason;
    else if (!best || newerKey(r.payload, best.payload)) best = { payload: r.payload, source };
  }
  return { held: best && { ...best, line: lineFor(best.payload, PRODUCT) }, problems };
}

/** People with a seat: one per email, holding the seat since the first time it was given. */
export function seatedPeople(seats: readonly Seat[], staff: readonly StaffUser[]): { id: string; assigned_at: number }[] {
  const emails = new Map(staff.map((s) => [s.id, lower(s.email)]));
  const people = new Map<string, number>();
  for (const seat of seats) {
    const email = emails.get(seat.user_id);
    if (email === undefined) continue; // deactivated or gone: the seat is free again
    people.set(email, Math.min(seat.assigned_at, people.get(email) ?? Infinity));
  }
  return [...people].map(([id, assigned_at]) => ({ id, assigned_at }));
}

export interface EvaluateInput {
  licensing: Licensing;
  stored: StoredLicense;
  fileKey: string | null;
  staff: readonly StaffUser[];
  /** Today in UTC, `YYYY-MM-DD`. */
  today: string;
}

export function evaluate({ licensing: l, stored, fileKey, staff, today }: EvaluateInput): Snapshot {
  const { held, problems } = heldKey(l, { page: stored.key?.text ?? null, file: fileKey });
  const line = held?.line ?? null;
  const covers = !!line && proAllowed(line, l.build);
  const people = seatedPeople(stored.seats, staff);
  const t = stored.trial_started_on === null ? null : trialState({ first_use_on: stored.trial_started_on, today });
  const base = {
    trial: t && { active: t.active, day: t.day, days_left: t.active ? daysThrough(today, t.ends_on) : 0, ends_on: t.ends_on },
    held,
    covers,
    seats_used: people.length,
    seats_limit: line?.level === 'pro' ? (line.seats ?? 0) : null,
    seated: new Set(people.map((p) => p.id)),
    read_only: new Set<string>(),
    grace: null,
    problems,
  };
  // Everything is open during the trial, so no grace day is used up in it.
  if (t?.active) return { ...base, status: 'trial' };
  if (!held) return { ...base, status: 'no_key' };
  if (!line) return { ...base, status: 'no_line' };

  // A Developer line has no seat limit; it can still be too old for this version.
  const developer = line.level === 'developer';
  const s = seatState({
    seats: !covers ? 0 : developer ? 1 : (line.seats ?? 0),
    assigned: developer ? [{ id: 'install', assigned_at: 0 }] : people,
    grace_started_on: stored.grace[held.payload.firm.id] ?? null,
    today,
  });
  return {
    ...base,
    status: s.status,
    grace: s.status === 'grace' ? { ends_on: s.grace_ends_on!, days_left: daysThrough(today, s.grace_ends_on!) } : null,
    read_only: new Set(s.read_only_ids),
    ...(s.grace_started_on !== (stored.grace[held.payload.firm.id] ?? null)
      ? { grace_to_store: { firm_id: held.payload.firm.id, started_on: s.grace_started_on } }
      : {}),
  };
}

export interface Person {
  email: string;
  /** External people with a sign-in on the Team page are 'client': the firm's license covers them without a seat. */
  userType: 'staff' | 'client';
}
export type ReadOnlyReason = 'no_key' | 'no_line' | 'version' | 'no_seat' | 'extra_seat';

/** Why the Pro features are read-only for this person, or null when they are open. */
export function readOnlyReason(s: Snapshot, person: Person): ReadOnlyReason | null {
  if (s.status === 'trial') return null;
  if (s.status === 'no_key' || s.status === 'no_line') return s.status;
  if (s.held!.line!.level === 'developer' || person.userType === 'client') {
    return s.covers || s.status === 'grace' ? null : 'version';
  }
  const email = lower(person.email);
  if (!s.seated.has(email)) return 'no_seat';
  if (!s.read_only.has(email)) return null;
  return s.covers ? 'extra_seat' : 'version';
}

const READ_ONLY: Record<ReadOnlyReason, { why: string; admin: string; staff: string }> = {
  no_key: { why: 'The Pro trial has ended.', admin: 'Add a license key to make changes.', staff: 'Ask your MyBooks administrator to add a license key.' },
  no_line: {
    why: "Your firm's license key doesn't include Vibe MyBooks.",
    admin: 'Add a key that includes it to make changes.',
    staff: 'Ask your MyBooks administrator about it.',
  },
  version: {
    why: "Your firm's license key doesn't cover this version of MyBooks.",
    admin: 'Add a newer key to make changes.',
    staff: 'Ask your MyBooks administrator to add a newer key.',
  },
  no_seat: { why: "You don't have a Pro seat.", admin: 'Give yourself one on the License page.', staff: 'Ask your MyBooks administrator for one.' },
  extra_seat: {
    why: 'More people have a Pro seat than your license key allows.',
    admin: 'Remove a seat or add a key with more seats.',
    staff: 'Ask your MyBooks administrator about it.',
  },
};

export function readOnlyMessage(reason: ReadOnlyReason, isAdmin: boolean): string {
  const m = READ_ONLY[reason];
  return `This is read-only. ${m.why} ${isAdmin ? m.admin : m.staff}`;
}

const people = (n: number): string => (n === 1 ? '1 person has' : `${n} people have`);
const days = (n: number): string => (n === 1 ? '1 day' : `${n} days`);
const seatCount = (n: number): string => (n === 1 ? '1 Pro seat' : `${n} Pro seats`);
export function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
}

/** The banner for administrators, or null when there is nothing to do. */
export function adminNotice(s: Snapshot): { tone: 'warning' | 'error'; text: string } | null {
  const features = 'the Client Portal logins, Report Builder and Tax Estimator';
  switch (s.status) {
    case 'trial':
      // A key that covers this version already answers it.
      if (s.covers || s.trial!.days_left > TRIAL_NOTICE_DAYS) return null;
      return {
        tone: 'warning',
        text: `The Pro trial ends on ${longDate(s.trial!.ends_on)} (${days(s.trial!.days_left)} left). After that, ${features} are read-only until you add a license key.`,
      };
    case 'no_key':
      return { tone: 'error', text: `The Pro trial has ended. ${upperFirst(features)} are read-only until you add a license key.` };
    case 'no_line':
      return { tone: 'error', text: `Your license key doesn't include Vibe MyBooks. ${upperFirst(features)} are read-only.` };
    case 'grace':
      return {
        tone: 'warning',
        text: s.covers
          ? `${people(s.seats_used)} a Pro seat, and your license key has ${seatCount(s.seats_limit!)}. After ${longDate(s.grace!.ends_on)} (${days(s.grace!.days_left)} left), the seats added last become read-only.`
          : `Your license key doesn't cover this version of MyBooks. After ${longDate(s.grace!.ends_on)} (${days(s.grace!.days_left)} left), ${features} become read-only.`,
      };
    case 'over':
      return {
        tone: 'error',
        text: s.covers
          ? `${people(s.seats_used)} a Pro seat, and your license key has ${seatCount(s.seats_limit!)}. The seats added last are read-only.`
          : `Your license key doesn't cover this version of MyBooks. ${upperFirst(features)} are read-only.`,
      };
    case 'ok':
      // An old key and no seats given yet: nothing has started the grace period.
      if (!s.covers) return { tone: 'error', text: `Your license key doesn't cover this version of MyBooks. ${upperFirst(features)} need a newer key.` };
      if (s.held!.line!.level === 'pro' && s.seats_used === 0) {
        return { tone: 'warning', text: 'No one has a Pro seat yet. Choose who gets one on the License page.' };
      }
      return null;
  }
}

function upperFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
