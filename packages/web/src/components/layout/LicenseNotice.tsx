// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, Lock } from 'lucide-react';
import { useLicense } from '../../api/hooks/useLicense';

/** Screens of the Pro features. Read-only there means: look, but don't change, send or export. */
const PRO_PATHS = ['/practice/client-portal', '/practice/report-builder', '/tax-estimator'];

export function isProPath(pathname: string): boolean {
  return PRO_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * One line above the page about the license: on a Pro screen, why it is
 * read-only for this person; elsewhere, for super admins, what needs doing.
 * Shows nothing while the app asks for no key.
 */
export function LicenseNotice() {
  const { pathname } = useLocation();
  const { data } = useLicense();
  if (!data?.asks || pathname === '/admin/license') return null;
  const readOnly = isProPath(pathname) ? (data.read_only ?? null) : null;
  const text = readOnly ?? data.notice?.text;
  if (!text) return null;
  const urgent = readOnly !== null || data.notice?.tone === 'error';
  const Icon = readOnly !== null ? Lock : AlertTriangle;
  const tone = urgent ? 'bg-red-50 border-red-200 text-red-700' : 'bg-amber-50 border-amber-200 text-amber-800';
  return (
    <div role="status" className={`mb-4 flex items-start gap-3 rounded-lg border p-3 text-sm ${tone}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0">
        {text}{' '}
        {/* The server sends buy_url to super admins only. */}
        {data.buy_url && (
          <span className="inline-flex flex-wrap gap-x-4 gap-y-1 font-medium">
            <Link to="/admin/license" className="underline">License</Link>
            <a href={data.buy_url} target="_blank" rel="noopener noreferrer" className="underline">Buy a license</a>
          </span>
        )}
      </p>
    </div>
  );
}
