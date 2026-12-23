// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { usePermissions } from '../../api/hooks/usePermissions';

/**
 * May this user change company settings? The settings screens stay open to
 * people who can only view them (a read-only user, a limited bookkeeper);
 * their Save buttons are disabled with ViewOnlyNotice instead of failing
 * with "You do not have permission". The server applies the same rule
 * (company_settings: full) on every settings write.
 */
export function useCanEditCompanySettings(): boolean {
  return usePermissions().can('company_settings', 'update');
}

/** The short reason shown beside a disabled Save button. */
export function ViewOnlyNotice({ className = '' }: { className?: string }) {
  return (
    <p role="note" className={`text-sm text-gray-600 ${className}`}>
      You can view these settings but not change them. Ask the company owner for the Company Settings permission.
    </p>
  );
}
