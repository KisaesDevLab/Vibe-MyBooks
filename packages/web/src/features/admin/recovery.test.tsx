// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { recoverySheetHtml } from './RecoveryReadinessPanel';
import { BundleKind, SettingsToPutBack, sortBundles } from '../setup/RestoreParts';

afterEach(() => vi.restoreAllMocks());

const sheet = {
  address: 'https://books.example.com', version: '1.2.3', installationId: 'id-1',
  storage: { provider: 'b2', endpoint: 'https://s3.example.com', bucket: 'my <bucket>', region: null, prefix: 'backups/', keyId: 'key-id' },
};

describe('recovery sheet', () => {
  it('leaves lines to write the secrets on, and escapes what it prints', () => {
    const html = recoverySheetHtml(sheet, null, 'today');
    expect(html).toContain('<th>Recovery key</th><td><span class="line">');
    expect(html).toContain('<th>Backup passphrase</th><td><span class="line">');
    expect(html).toContain('my &lt;bucket&gt;');
    expect(html).not.toContain('my <bucket>');
  });
  it('holds a key that was just created', () => {
    expect(recoverySheetHtml(sheet, 'RKVMB-AAAAA', 'today')).toContain('<th>Recovery key</th><td>RKVMB-AAAAA</td>');
  });
});

describe('choosing a backup', () => {
  it('puts the newest complete full backup first', () => {
    const b = (id: string, contains: 'full' | 'database' | 'company', modifiedAt: string, missing: number[] = []) => ({ id, contains, modifiedAt, missing });
    expect(sortBundles([
      b('company', 'company', '2026-12-09'), b('db', 'database', '2026-12-08'), b('broken', 'full', '2026-12-07', [2]),
      b('old', 'full', '2026-12-01'), b('new', 'full', '2026-12-05'),
    ]).map((x) => x.id)).toEqual(['new', 'old', 'db', 'company', 'broken']);
  });
  it('says what is in it and what is missing', () => {
    render(<BundleKind contains="database" missing={[2, 4]} partCount={5} />);
    expect(screen.getByText('Database only')).toBeTruthy();
    expect(screen.getByText(/part 2, 4 of 5 is missing/)).toBeTruthy();
  });
});

describe('settings of the old server', () => {
  it('hides passwords until asked', () => {
    render(<SettingsToPutBack settings={[
      { name: 'SMTP_HOST', value: 'mail.example.com', secret: false, differs: true },
      { name: 'SMTP_PASS', value: 'hunter2', secret: true, differs: false },
    ]} />);
    expect(screen.getByText(/mail\.example\.com/)).toBeTruthy();
    expect(screen.queryByText(/hunter2/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Show passwords/ }));
    expect(screen.getByText(/hunter2/)).toBeTruthy();
  });
});
