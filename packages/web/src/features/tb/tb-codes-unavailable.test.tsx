// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Tax Mapping: with the return form set but no tax codes on the server,
// the notice used to say "set the return form in TB Settings". It now says
// an administrator imports the code file, with a link for super-admins.

import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { ApiError } from '../../api/client';

const me = { user: { id: 'u1', role: 'owner', isSuperAdmin: true } };
vi.mock('../../api/hooks/useAuth', () => ({ useMe: () => ({ data: me }) }));

import { TbCodesUnavailableNotice } from './TbCodesUnavailableNotice';

describe('Tax Mapping codes notice', () => {
  it('sends an administrator to Admin → Tax Codes when the server has no codes', () => {
    renderRoute(<TbCodesUnavailableNotice error={new ApiError('No tax code seed imported', 'TB_SEED_INVALID', undefined, 422)} onOpenSettings={() => {}} />);
    expect(screen.getByText(/No tax codes are loaded on this server yet/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Admin → Tax Codes' }).getAttribute('href')).toBe('/admin/tax-codes');
    expect(screen.queryByText(/set the return form/)).toBeNull();
  });

  it('names the page without a link for someone who is not a super-admin', () => {
    me.user.isSuperAdmin = false;
    renderRoute(<TbCodesUnavailableNotice error={new ApiError('No tax code seed imported', 'TB_SEED_INVALID', undefined, 422)} onOpenSettings={() => {}} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Admin → Tax Codes')).toBeTruthy();
    me.user.isSuperAdmin = true;
  });

  it('still points to TB Settings when the return form is missing', () => {
    renderRoute(<TbCodesUnavailableNotice error={new ApiError('Set the company tax profile (return form) first', 'TB_NOT_ASSIGNABLE', undefined, 422)} onOpenSettings={() => {}} />);
    expect(screen.getByText(/Set the company tax profile/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'TB Settings' })).toBeTruthy();
  });
});
