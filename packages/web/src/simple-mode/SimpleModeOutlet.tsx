// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { Outlet, useLocation } from 'react-router-dom';
import { useSimpleMode } from '../hooks/useSimpleMode';
import { isSimpleModeHiddenPath } from './index';
import { SimpleModeOffPage } from './SimpleModeOffPage';

/** The app's page outlet, with every Simple Mode hidden route (D7, D10) shown as the D15 page for a restricted user. */
export function SimpleModeOutlet() {
  const { pathname } = useLocation();
  const { restricted } = useSimpleMode();
  if (restricted && isSimpleModeHiddenPath(pathname)) return <SimpleModeOffPage />;
  return <Outlet />;
}
