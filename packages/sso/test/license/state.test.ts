// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  KEY_PROBLEMS, adminNotice, checkKey, evaluate, heldKey, licensing, readOnlyMessage, readOnlyReason,
  type EvaluateInput, type StaffUser, type StoredLicense,
} from '../../src/license/state.js';
import { MAX_KEY_TEXT, parseStored, readKeyFile } from '../../src/license/store.js';
import type { Line } from '../../src/license/vmf/index.js';
import { DEVELOPER, FIRM, LINE, asking, askingRules, cancelledList, keyFor } from './keys.test-support.js';

const rules = askingRules();
const staff: StaffUser[] = ['ann', 'bob', 'cat'].map((n) => ({ id: n, email: `${n}@example.com` }));
const seat = (user_id: string, assigned_at: number) => ({ user_id, assigned_at });
const stored = (o: Partial<StoredLicense> = {}): StoredLicense => ({ trial_started_on: '2027-01-01', key: null, seats: [], grace: {}, ...o });
const saved = (text: string) => ({ text, saved_at: '2027-01-01T00:00:00.000Z', saved_by: 'ann' });
const withLine = (line: Line, o: Partial<StoredLicense> = {}) => stored({ key: saved(keyFor(1, { lines: [line] })), ...o });
const at = (today: string, s: StoredLicense, o: Partial<EvaluateInput> = {}) =>
  evaluate({ licensing: rules, stored: s, fileKey: null, staff, today, ...o });
const reason = (s: ReturnType<typeof at>, name: string, userType: 'staff' | 'client' = 'staff') =>
  readOnlyReason(s, { email: `${name}@example.com`, userType });

describe('trial', () => {
  it('is 90 days counting the first, open to everyone, and read-only from day 91', () => {
    const first = at('2027-01-01', stored());
    expect(first.trial).toEqual({ active: true, day: 1, days_left: 90, ends_on: '2027-03-31' });
    const last = at('2027-03-31', stored());
    expect(last).toMatchObject({ status: 'trial', trial: { day: 90, days_left: 1 } });
    expect([reason(last, 'ann'), reason(last, 'nobody', 'client')]).toEqual([null, null]);
    const after = at('2027-04-01', stored());
    expect(after).toMatchObject({ status: 'no_key', trial: { active: false, days_left: 0 } });
    expect([reason(after, 'ann'), reason(after, 'ann', 'client')]).toEqual(['no_key', 'no_key']);
  });

  it('uses up no grace: too many seats during the trial start nothing', () => {
    const s = withLine({ ...LINE, seats: 1 }, { seats: [seat('ann', 1), seat('bob', 2)] });
    expect(at('2027-02-01', s)).toMatchObject({ status: 'trial', seats_used: 2, seats_limit: 1 });
    expect(at('2027-02-01', s).grace_to_store).toBeUndefined();
    expect(at('2027-04-01', s).grace_to_store).toEqual({ firm_id: FIRM.id, started_on: '2027-04-01' });
  });

  it('tells administrators only near the end, and not when a key already covers it', () => {
    expect(adminNotice(at('2027-03-17', stored()))).toBeNull();
    expect(adminNotice(at('2027-03-18', stored()))).toMatchObject({ tone: 'warning', text: expect.stringContaining('March 31, 2027 (14 days left)') });
    expect(adminNotice(at('2027-03-31', stored()))?.text).toContain('(1 day left)');
    expect(adminNotice(at('2027-03-31', withLine(LINE)))).toBeNull();
    expect(adminNotice(at('2027-04-01', stored()))).toMatchObject({ tone: 'error' });
  });
});

describe('seats', () => {
  const D = '2027-06-01';
  it('opens Pro to people with a seat only', () => {
    const s = at(D, withLine(LINE, { seats: [seat('ann', 1)] }));
    expect(s.status).toBe('ok');
    expect([reason(s, 'ann'), reason(s, 'bob'), reason(s, 'ANN')]).toEqual([null, 'no_seat', null]);
    // The firm's own external people take no seat.
    expect(reason(s, 'someone', 'client')).toBeNull();
  });

  it('gives 30 days over the limit, then the seats added last are read-only', () => {
    const three = withLine(LINE, { seats: [seat('bob', 3), seat('ann', 1), seat('cat', 2)] });
    expect(at(D, three)).toMatchObject({ status: 'grace', grace: { ends_on: '2027-06-30', days_left: 30 }, grace_to_store: { firm_id: FIRM.id, started_on: D } });
    const kept = { ...three, grace: { [FIRM.id]: D } };
    const last = at('2027-06-30', kept);
    expect(last).toMatchObject({ status: 'grace', grace: { days_left: 1 } });
    expect(last.grace_to_store).toBeUndefined();
    expect(['ann', 'bob', 'cat'].map((n) => reason(last, n))).toEqual([null, null, null]);
    const over = at('2027-07-01', kept);
    expect(over).toMatchObject({ status: 'over', grace: null });
    expect(['ann', 'bob', 'cat'].map((n) => reason(over, n))).toEqual([null, 'extra_seat', null]);
    expect(adminNotice(over)?.text).toBe('3 people have a Pro seat, and your license key has 2 Pro seats. The seats added last are read-only.');
  });

  it('a newer key with enough seats clears it at once; one without keeps the same 30 days', () => {
    const seats = [seat('ann', 1), seat('bob', 2), seat('cat', 3)];
    const grace = { [FIRM.id]: '2027-06-01' };
    const enough = at('2027-08-01', stored({ seats, grace, key: saved(keyFor(2, { lines: [{ ...LINE, seats: 3 }] })) }));
    expect(enough).toMatchObject({ status: 'ok', grace_to_store: { firm_id: FIRM.id, started_on: null } });
    const stillShort = at('2027-08-01', stored({ seats, grace, key: saved(keyFor(2)) }));
    expect(stillShort.status).toBe('over');
  });

  it('counts a person once, whatever number of companies they sign in to, and frees the seat of someone who left', () => {
    const twice = [...staff, { id: 'ann2', email: 'Ann@Example.com' }];
    const s = at(D, withLine(LINE, { seats: [seat('ann', 1), seat('ann2', 2), seat('left', 3), seat('bob', 4)] }), { staff: twice });
    expect(s).toMatchObject({ status: 'ok', seats_used: 2 });
  });

  it('has no limit on a Developer line', () => {
    const s = at(D, withLine(DEVELOPER, { seats: [seat('ann', 1), seat('bob', 2), seat('cat', 3)] }));
    expect(s).toMatchObject({ status: 'ok', seats_limit: null });
    expect([reason(s, 'ann'), reason(s, 'nobody')]).toEqual([null, null]);
  });

  it('says so when no one has a seat', () => {
    expect(adminNotice(at(D, withLine(LINE)))?.text).toContain('No one has a Pro seat yet');
    expect(adminNotice(at(D, withLine(DEVELOPER)))).toBeNull();
  });
});

describe('a key that is too old for this version', () => {
  const old = askingRules({ build: { major: 2, major_released_on: '2029-01-01' } });
  const run = (today: string, s: StoredLicense) => at(today, s, { licensing: old });

  it.each([['pro', LINE], ['developer', DEVELOPER]] as const)('gets the same 30 days (%s)', (_n, line) => {
    const s = withLine(line, { seats: [seat('ann', 1)] });
    const first = run('2029-02-01', s);
    expect(first).toMatchObject({ covers: false, status: 'grace', grace: { ends_on: '2029-03-02' } });
    expect([reason(first, 'ann'), reason(first, 'x', 'client')]).toEqual([null, null]);
    const over = run('2029-03-03', { ...s, grace: { [FIRM.id]: '2029-02-01' } });
    expect(over.status).toBe('over');
    expect([reason(over, 'ann'), reason(over, 'x', 'client')]).toEqual(['version', 'version']);
    expect(adminNotice(over)?.text).toContain("doesn't cover this version");
  });

  it('is covered when the version came out by the free upgrade date', () => {
    const onTheDay = askingRules({ build: { major: 2, major_released_on: '2028-12-15' } });
    expect(at('2029-02-01', withLine(LINE, { seats: [seat('ann', 1)] }), { licensing: onTheDay })).toMatchObject({ covers: true, status: 'ok' });
  });
});

describe('which key counts', () => {
  it('the newest valid one of the page and the file', () => {
    const pick = (page: string | null, file: string | null) => heldKey(rules, { page, file });
    expect(pick(keyFor(1), keyFor(2)).held).toMatchObject({ source: 'file', payload: { seq: 2 } });
    expect(pick(keyFor(3), keyFor(2)).held).toMatchObject({ source: 'page', payload: { seq: 3 } });
    // A later issue date wins over a higher number, and a broken newer one never hides a good one.
    expect(pick(keyFor(9, { issued: '2027-01-01' }), keyFor(1, { issued: '2027-02-01' })).held?.source).toBe('file');
    expect(pick(keyFor(1), `${keyFor(2)}x`)).toMatchObject({ held: { source: 'page' }, problems: { file: 'bad_base64' } });
    expect(pick(null, null)).toEqual({ held: null, problems: {} });
  });

  it('without a MyBooks line, Pro is read-only and the firm name still shows', () => {
    const s = at('2027-06-01', stored({ key: saved(keyFor(1, { lines: [{ ...LINE, product: 'practice' }] })) }));
    expect(s).toMatchObject({ status: 'no_line', held: { payload: { firm: { name: FIRM.name } } } });
    expect(reason(s, 'ann')).toBe('no_line');
  });

  it('refuses a key this version does not trust, and a canceled one', () => {
    expect(checkKey(rules, keyFor(1, { kid: 'kother' }))).toEqual({ ok: false, reason: 'unknown_kid' });
    expect(checkKey(askingRules({ revocations: cancelledList(1) }), keyFor(1))).toEqual({ ok: false, reason: 'revoked' });
    expect(checkKey(askingRules({ revocations: cancelledList(1) }), keyFor(2))).toMatchObject({ ok: true });
  });

  it('a list of canceled keys that cannot be read is left out, with a warning', () => {
    const warnings: string[] = [];
    expect(licensing(asking({ revocations: 'VMFR1.x.y' }), (m) => warnings.push(m)).revoked).toBeNull();
    expect(warnings).toHaveLength(1);
  });
});

describe('words', () => {
  it('sends staff to their administrator, and names no question number or code', () => {
    for (const r of ['no_key', 'no_line', 'version', 'no_seat', 'extra_seat'] as const) {
      expect(readOnlyMessage(r, false)).toMatch(/^This is read-only\. .*Ask your MyBooks administrator/);
      expect(readOnlyMessage(r, true)).not.toContain('Ask your');
    }
    for (const text of Object.values(KEY_PROBLEMS)) expect(text).toMatch(/^[A-Z][^_]*\.$/);
  });
});

describe('storage', () => {
  let dir = '';
  beforeAll(async () => { dir = await mkdtemp(path.join(os.tmpdir(), 'mybooks-license-')); });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it('reads the key file again each time, and takes "no file" in every form Docker leaves it', async () => {
    const file = path.join(dir, 'license.vmf');
    expect(await readKeyFile(file)).toEqual({ text: null, problem: false });
    await writeFile(file, 'VMF1.a.b\n');
    expect(await readKeyFile(file)).toEqual({ text: 'VMF1.a.b\n', problem: false });
    await writeFile(file, ' \n');
    expect(await readKeyFile(file)).toEqual({ text: null, problem: false });
    await writeFile(file, 'x'.repeat(MAX_KEY_TEXT + 1));
    expect(await readKeyFile(file)).toEqual({ text: null, problem: true });
    await mkdir(path.join(dir, 'folder.vmf'));
    expect(await readKeyFile(path.join(dir, 'folder.vmf'))).toEqual({ text: null, problem: false });
  });

  it('marks a stored value it cannot read', () => {
    expect(parseStored(undefined)).toEqual({ trial_started_on: null, key: null, seats: [], grace: {} });
    expect(parseStored('')).toEqual(parseStored(undefined));
    for (const bad of ['{"seats":1}', 'nonsense', '[]', 'null']) {
      expect(parseStored(bad)).toEqual({ trial_started_on: null, key: null, seats: [], grace: {}, unreadable: true });
    }
  });
});
