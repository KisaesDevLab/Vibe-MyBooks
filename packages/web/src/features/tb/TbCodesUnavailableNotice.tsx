// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Tax Mapping's notice when the tax-code list can't load. Two causes need
// different people: no return form yet (the bookkeeper sets it in TB
// Settings), or no tax codes on the server at all (a system administrator
// imports the code file once, under Admin → Tax Codes). Both used to say
// "set the return form in TB Settings", even after it was set.

import { Link } from 'react-router-dom';
import { isApiError } from '../../api/client';
import { useMe } from '../../api/hooks/useAuth';

export function TbCodesUnavailableNotice({ error, onOpenSettings }: { error: unknown; onOpenSettings: () => void }) {
  const { data: me } = useMe();
  const box = 'mb-4 p-3 rounded-lg border border-amber-300 bg-amber-50 text-sm text-amber-800';
  if (isApiError(error) && error.code === 'TB_SEED_INVALID') {
    return (
      <div role="status" className={box}>
        No tax codes are loaded on this server yet, so accounts can&apos;t be mapped. A system administrator
        imports the tax code file once under{' '}
        {me?.user?.isSuperAdmin
          ? <Link to="/admin/tax-codes" className="underline">Admin → Tax Codes</Link>
          : <strong>Admin → Tax Codes</strong>}
        ; every company can then use it.
      </div>
    );
  }
  return (
    <div role="status" className={box}>
      {isApiError(error) ? error.message : 'Tax codes unavailable'} — set the return form in{' '}
      <button type="button" className="underline" onClick={onOpenSettings}>TB Settings</button>.
    </div>
  );
}
