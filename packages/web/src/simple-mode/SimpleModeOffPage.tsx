// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { Link } from 'react-router-dom';
import { EyeOff } from 'lucide-react';
import { useMe } from '../api/hooks/useAuth';

/**
 * Shown in place of a screen Simple Mode hides (MODULE.md D15): a plain
 * page, not a 404 or a redirect. The owner gets a link to the setting.
 */
export function SimpleModeOffPage() {
  const { data: me } = useMe();
  const isOwner = me?.user?.role === 'owner';
  return (
    <div className="max-w-2xl mx-auto mt-8 bg-white border border-gray-200 rounded-lg p-8 shadow-sm" role="status">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-gray-100">
          <EyeOff className="h-6 w-6 text-gray-600" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold text-gray-900">This screen is turned off</h1>
      </div>
      <p className="text-gray-600 leading-relaxed">
        This screen is turned off for Simple Mode. Ask your accountant, or turn off Simple Mode in Company Settings.
      </p>
      {isOwner && (
        <p className="mt-6 text-sm">
          <Link to="/settings/preferences" className="text-primary-600 hover:underline font-medium">
            Go to Simple Mode settings
          </Link>
        </p>
      )}
    </div>
  );
}
