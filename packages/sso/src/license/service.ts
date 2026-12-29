// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * The license of the running install: state.ts with the store, the key file
 * and the clock filled in. Only created while the version asks for a key.
 */

import {
  BUY_URL,
  KEY_PROBLEMS,
  PRODUCT,
  adminNotice,
  checkKey,
  evaluate,
  heldKey,
  readOnlyMessage,
  readOnlyReason,
  type Held,
  type Licensing,
  type Person,
  type Snapshot,
  type StoredLicense,
} from './state.js';
import { readKeyFile, type LicenseStore } from './store.js';
import { lineFor, newerKey } from './vmf/index.js';

/** A staff or external sign-in, as the License page and the gate need it. */
export interface UserRow {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  userType: 'staff' | 'client';
  isSuperAdmin: boolean;
  /** Can still sign in somewhere. */
  isActive: boolean;
}

export interface UserLookup {
  /** Every staff sign-in that can still open a company, by name. */
  staff(): Promise<UserRow[]>;
  byId(id: string): Promise<UserRow | null>;
}

/** Writes one audit row in the change's own transaction. */
export type Audit<Tx> = (
  tx: Tx,
  row: {
    /** No user: the app itself. */
    actor: { userId: string | null; tenantId: string };
    action: 'create' | 'update' | 'delete';
    entityType: 'license_key' | 'pro_seat';
    entityId: string | null;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
  },
) => Promise<void>;

export interface Actor {
  userId: string;
  tenantId: string;
}

/** A refusal in words for the person: becomes a 4xx answer (http.ts). */
export class LicenseRefusal extends Error {
  constructor(
    public readonly status: 400 | 404 | 409,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'LicenseRefusal';
  }
}

export interface AdminView {
  asks: true;
  key: {
    key_id: string;
    firm_name: string;
    issued: string;
    source: Held['source'];
    line: { level: 'pro' | 'developer'; seats: number | null; major: number; free_majors_until: string } | null;
    covers: boolean;
  } | null;
  /** The key saved on the page; the only one that can be removed there. */
  saved: { key_id: string | null; saved_at: string; saved_by: string | null } | null;
  status: Snapshot['status'];
  trial: Snapshot['trial'];
  grace: Snapshot['grace'];
  seats: { used: number; limit: number | null };
  people: { user_id: string; name: string; email: string; has_seat: boolean; read_only: boolean }[];
  problems: string[];
  notice: ReturnType<typeof adminNotice>;
  buy_url: string;
}

export interface OwnView {
  asks: true;
  /** The firm's name, for staff only. */
  licensed_to: string | null;
  read_only: string | null;
  /** Administrators only. */
  notice?: ReturnType<typeof adminNotice>;
  buy_url?: string;
}

export interface LicenseService {
  /** The start of the trial, once; later calls change nothing. */
  startTrial(): Promise<void>;
  hasStaff(): Promise<boolean>;
  ownView(userId: string): Promise<OwnView>;
  /** Null when the Pro features are open for this person, or the words to refuse with. */
  refusalFor(userId: string): Promise<{ message: string; isAdmin: boolean } | null>;
  adminView(): Promise<AdminView>;
  saveKey(text: string, actor: Actor): Promise<void>;
  removeKey(actor: Actor): Promise<void>;
  giveSeat(userId: string, actor: Actor): Promise<void>;
  takeSeat(userId: string, actor: Actor): Promise<void>;
}

export interface ServiceDeps<Tx> {
  licensing: Licensing;
  store: LicenseStore<Tx>;
  users: UserLookup;
  audit: Audit<Tx>;
  keyFile: string;
  now: () => Date;
  /** For the server log; never given the key's text. */
  warn(message: string): void;
}

const lower = (s: string): string => s.trim().toLowerCase();

const UNREADABLE_NOTICE = { tone: 'error', text: "The saved license can't be read. Save your license key again, then give out the Pro seats." } as const;
/** Only a new key replaces a value that can't be read. */
function readable(s: StoredLicense): void {
  if (s.unreadable) throw new LicenseRefusal(409, 'LICENSE_UNREADABLE', "The saved license can't be read. Save your license key again first.");
}

export function createLicenseService<Tx>(deps: ServiceDeps<Tx>): LicenseService {
  const { licensing: l, store, users, audit, keyFile, now } = deps;
  const today = (): string => now().toISOString().slice(0, 10);
  let warned = false;

  async function startTrial(): Promise<void> {
    await store.update((s) => (s.trial_started_on === null && !s.unreadable ? { ...s, trial_started_on: today() } : undefined));
  }

  /**
   * Gives back the seats of people who no longer have an active staff sign-in,
   * so someone who returns later asks for a seat again and doesn't push out a
   * colleague who got one since. A person with another active sign-in keeps
   * theirs there. The app asks for the state on every page, so this happens
   * soon after the person is deactivated.
   */
  async function returnSeats(stored: StoredLicense, staff: readonly UserRow[]): Promise<boolean> {
    const active = new Set(staff.map((s) => s.id));
    const gone = stored.seats.filter((s) => !active.has(s.user_id));
    if (gone.length === 0) return false;
    const left = new Map(await Promise.all(gone.map(async (s) => [s.user_id, await users.byId(s.user_id)] as const)));
    await store.update(async (s, tx) => {
      const seats: StoredLicense['seats'] = [];
      for (const seat of s.seats) {
        const user = left.get(seat.user_id);
        // Not one of them, or back again in this moment.
        if (user === undefined || (user?.isActive && user.userType === 'staff')) {
          seats.push(seat);
          continue;
        }
        const other = user && staff.find((x) => lower(x.email) === lower(user.email));
        if (other) {
          seats.push({ ...seat, user_id: other.id });
          continue;
        }
        if (user) {
          await audit(tx, {
            actor: { userId: null, tenantId: user.tenantId }, action: 'delete', entityType: 'pro_seat', entityId: user.id,
            before: { user_id: user.id, email: user.email }, after: { reason: 'deactivated' },
          });
        }
      }
      return { ...s, seats };
    });
    return true;
  }

  /** The state today. Starts the trial if nobody has signed in before, and keeps the grace start. */
  async function current(): Promise<{ stored: StoredLicense; snapshot: Snapshot; staff: UserRow[]; fileProblem: boolean }> {
    let stored = await store.read();
    if (stored.unreadable && !warned) deps.warn("the stored license can't be read; save the license key again");
    warned = !!stored.unreadable;
    if (stored.trial_started_on === null && !stored.unreadable) {
      await startTrial();
      stored = await store.read();
    }
    const [staff, file] = await Promise.all([users.staff(), readKeyFile(keyFile)]);
    if (await returnSeats(stored, staff)) stored = await store.read();
    const day = today();
    const snapshot = evaluate({ licensing: l, stored, fileKey: file.text, staff, today: day });
    const grace = snapshot.grace_to_store;
    if (grace && !stored.unreadable) {
      await store.update((s) => {
        // Another process may have been here first: its start date stays.
        if (grace.started_on !== null && s.grace[grace.firm_id] !== undefined) return undefined;
        const { [grace.firm_id]: _old, ...rest } = s.grace;
        return { ...s, grace: grace.started_on === null ? rest : { ...rest, [grace.firm_id]: grace.started_on } };
      });
    }
    return { stored, snapshot, staff, fileProblem: file.problem };
  }

  const person = (u: UserRow): Person => ({ email: u.email, userType: u.userType });

  /** The seat rows of this person: every sign-in with the same email. */
  function sameEmail(staff: readonly UserRow[], user: UserRow): Set<string> {
    return new Set([user.id, ...staff.filter((s) => lower(s.email) === lower(user.email)).map((s) => s.id)]);
  }

  return {
    startTrial,
    hasStaff: async () => (await users.staff()).length > 0,

    async ownView(userId) {
      const [{ stored, snapshot }, user] = await Promise.all([current(), users.byId(userId)]);
      const reason = user && !stored.unreadable ? readOnlyReason(snapshot, person(user)) : null;
      const isAdmin = !!user?.isSuperAdmin;
      return {
        asks: true,
        licensed_to: user?.userType === 'staff' ? (snapshot.held?.payload.firm.name ?? null) : null,
        read_only: reason && readOnlyMessage(reason, isAdmin),
        ...(isAdmin ? { notice: stored.unreadable ? UNREADABLE_NOTICE : adminNotice(snapshot), buy_url: BUY_URL } : {}),
      };
    },

    async refusalFor(userId) {
      const [{ stored, snapshot }, user] = await Promise.all([current(), users.byId(userId)]);
      if (!user || stored.unreadable) return null; // no user: the route's own checks answer
      const reason = readOnlyReason(snapshot, person(user));
      return reason && { message: readOnlyMessage(reason, user.isSuperAdmin), isAdmin: user.isSuperAdmin };
    },

    async adminView() {
      const { stored, snapshot, staff, fileProblem } = await current();
      const { held } = snapshot;
      const seen = new Set<string>();
      const seatIds = new Set(stored.seats.map((s) => s.user_id));
      const people: AdminView['people'] = [];
      // One line for each person; the sign-in that holds the seat stands for them.
      for (const u of [...staff].sort((a, b) => Number(seatIds.has(b.id)) - Number(seatIds.has(a.id)))) {
        const email = lower(u.email);
        if (seen.has(email)) continue;
        seen.add(email);
        people.push({
          user_id: u.id, name: u.name, email: u.email,
          has_seat: snapshot.seated.has(email), read_only: snapshot.read_only.has(email),
        });
      }
      people.sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
      const saved = stored.key && checkKey(l, stored.key.text);
      const problems: string[] = [];
      if (snapshot.problems.page) problems.push(`The saved license key can't be used. ${KEY_PROBLEMS[snapshot.problems.page]}`);
      if (snapshot.problems.file) problems.push(`The license key file on the server can't be used. ${KEY_PROBLEMS[snapshot.problems.file]}`);
      if (fileProblem) problems.push("The license key file on the server can't be read.");
      return {
        asks: true,
        key: held && {
          key_id: held.payload.key_id,
          firm_name: held.payload.firm.name,
          issued: held.payload.issued,
          source: held.source,
          line: held.line && {
            level: held.line.level, seats: held.line.seats ?? null,
            major: held.line.major, free_majors_until: held.line.free_majors_until,
          },
          covers: snapshot.covers,
        },
        saved: stored.key && {
          key_id: saved?.ok ? saved.payload.key_id : null,
          saved_at: stored.key.saved_at,
          saved_by: (await users.byId(stored.key.saved_by))?.name ?? null,
        },
        status: snapshot.status,
        trial: snapshot.trial,
        grace: snapshot.grace,
        seats: { used: snapshot.seats_used, limit: snapshot.seats_limit },
        people,
        problems,
        notice: stored.unreadable ? UNREADABLE_NOTICE : adminNotice(snapshot),
        buy_url: BUY_URL,
      };
    },

    async saveKey(pasted, actor) {
      // An email program may have broken the key over several lines.
      const text = pasted.replace(/\s+/g, '');
      const r = checkKey(l, text);
      if (!r.ok) throw new LicenseRefusal(400, 'LICENSE_KEY_INVALID', KEY_PROBLEMS[r.reason]);
      const { payload } = r;
      if (!lineFor(payload, PRODUCT)) throw new LicenseRefusal(400, 'LICENSE_KEY_NO_PRODUCT', KEY_PROBLEMS.no_line);
      const file = await readKeyFile(keyFile);
      await store.update(async (s, tx) => {
        const { held } = heldKey(l, { page: s.key?.text ?? null, file: file.text });
        // With nothing readable saved, the key in the mounted file may be saved here too.
        const sameAsFile = !!s.unreadable && file.text?.trim() === text;
        if (held && !sameAsFile && !newerKey(payload, held.payload)) {
          throw held.payload.key_id === payload.key_id
            ? new LicenseRefusal(409, 'LICENSE_KEY_SAME', 'This license key is already in use.')
            : new LicenseRefusal(409, 'LICENSE_KEY_OLDER', `This license key is older than the one in use (${held.payload.key_id}). Use the newest key from your firm page.`);
        }
        const old = s.key && checkKey(l, s.key.text);
        await audit(tx, {
          actor, action: 'update', entityType: 'license_key', entityId: null,
          before: old?.ok ? { key_id: old.payload.key_id } : null,
          after: { key_id: payload.key_id, issued: payload.issued, seq: payload.seq },
        });
        const { unreadable: _replaced, ...rest } = s;
        return { ...rest, key: { text, saved_at: now().toISOString(), saved_by: actor.userId } };
      });
    },

    async removeKey(actor) {
      await store.update(async (s, tx) => {
        readable(s);
        if (!s.key) throw new LicenseRefusal(404, 'LICENSE_KEY_NONE', 'No license key is saved here.');
        const old = checkKey(l, s.key.text);
        await audit(tx, {
          actor, action: 'delete', entityType: 'license_key', entityId: null,
          before: { key_id: old.ok ? old.payload.key_id : null }, after: null,
        });
        return { ...s, key: null };
      });
    },

    async giveSeat(userId, actor) {
      const user = await users.byId(userId);
      if (!user || !user.isActive || user.userType !== 'staff') {
        throw new LicenseRefusal(404, 'LICENSE_SEAT_NO_USER', 'Only active staff can have a Pro seat.');
      }
      const mine = sameEmail(await users.staff(), user);
      await store.update(async (s, tx) => {
        readable(s);
        if (s.seats.some((x) => mine.has(x.user_id))) return undefined;
        await audit(tx, {
          actor, action: 'create', entityType: 'pro_seat', entityId: user.id,
          before: null, after: { user_id: user.id, email: user.email },
        });
        return { ...s, seats: [...s.seats, { user_id: user.id, assigned_at: now().getTime() }] };
      });
    },

    async takeSeat(userId, actor) {
      const user = await users.byId(userId);
      const mine = user ? sameEmail(await users.staff(), user) : new Set([userId]);
      await store.update(async (s, tx) => {
        readable(s);
        const rest = s.seats.filter((x) => !mine.has(x.user_id));
        if (rest.length === s.seats.length) return undefined;
        await audit(tx, {
          actor, action: 'delete', entityType: 'pro_seat', entityId: user?.id ?? null,
          before: { user_id: userId, email: user?.email ?? null }, after: null,
        });
        return { ...s, seats: rest };
      });
    },
  };
}
