// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { Navigate, useLocation } from 'react-router-dom';
import { useMe } from '../../api/hooks/useAuth';
import { useCompany } from '../../api/hooks/useCompany';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { getAccessToken, signInRoute } from '../../api/client';
import { rememberPostLoginRedirect } from '../../utils/postLoginRedirect';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const token = getAccessToken();
  const location = useLocation();
  const { isLoading: meLoading, isError: meError, data: meData, fetchStatus: meFetchStatus } = useMe();
  const { data: companyData, isLoading: companyLoading, fetchStatus: companyFetchStatus } = useCompany();

  if (!token) {
    // Remember where the user was heading (e.g. an emailed accept link)
    // so the login page can send them back there.
    rememberPostLoginRedirect(location.pathname + location.search);
    return <Navigate to={signInRoute()} replace />;
  }

  // Query is disabled (no token in localStorage yet) or still loading
  if (meLoading && meFetchStatus !== 'idle') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  // Only redirect to login if we actually tried to fetch and got an error
  if (meError && meFetchStatus !== 'idle') {
    return <Navigate to={signInRoute()} replace />;
  }

  // Wait for company data — but never spin on a query that isn't
  // actually fetching (same guard as the `me` branch above; a paused or
  // stranded query must not hold the full-screen spinner forever).
  if (companyLoading && companyFetchStatus !== 'idle') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  // Only redirect to setup on first visit after registration
  const setupDismissed = sessionStorage.getItem('setupDismissed');
  if (
    companyData?.company &&
    !companyData.company.setupComplete &&
    !setupDismissed &&
    location.pathname !== '/setup'
  ) {
    return <Navigate to="/setup" replace />;
  }

  return <>{children}</>;
}
