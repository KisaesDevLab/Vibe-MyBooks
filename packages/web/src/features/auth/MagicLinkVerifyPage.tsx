// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { consumePostLoginRedirect } from '../../utils/postLoginRedirect';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { setTokens, APP_BASE, rememberSignInPage } from '../../api/client';
import { TfaVerifyStep, type TfaVerifiedPayload } from './TfaVerifyStep';

export function MagicLinkVerifyPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [status, setStatus] = useState<'loading' | 'tfa' | 'error'>('loading');
  const [error, setError] = useState('');

  // TFA state
  const [tfaToken, setTfaToken] = useState('');
  const [tfaMethods, setTfaMethods] = useState<string[]>([]);
  const [tfaPreferred, setTfaPreferred] = useState('');
  const [phoneMasked, setPhoneMasked] = useState<string | undefined>();
  const [emailMasked, setEmailMasked] = useState<string | undefined>();

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setError('Invalid login link.');
      return;
    }

    fetch(`${import.meta.env.BASE_URL}api/v1/auth/magic-link/verify?token=${encodeURIComponent(token)}`, { headers: { 'X-App-Base': APP_BASE } })
      .then(async (res) => {
        // Catch malformed responses (e.g., HTML error page) so the user
        // sees something useful instead of "unexpected token < in JSON".
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setStatus('error');
          setError(
            data?.error?.message
              || (res.status === 410 ? 'This login link has expired or already been used.'
              : res.status >= 500 ? 'Server error while verifying login link. Please try again.'
              : 'Invalid login link.'),
          );
          return;
        }
        if (!data) {
          setStatus('error');
          setError('Server returned an unexpected response. Please try again.');
          return;
        }
        // No second factor on the account — the link logged the user straight
        // in. Store the tokens and go to the app.
        if (data.loggedIn) {
          setTokens(data.tokens);
          rememberSignInPage('mybooks');
          setTimeout(() => navigate(consumePostLoginRedirect()), 50);
          return;
        }
        // Magic link verified — now need 2FA
        setTfaToken(data.tfaToken);
        setTfaMethods(data.availableMethods || []);
        setTfaPreferred(data.preferredMethod || '');
        setPhoneMasked(data.phoneMasked);
        setEmailMasked(data.emailMasked);
        setStatus('tfa');
      })
      .catch((err) => {
        // Network failure — distinguish from a server-side error so the
        // user knows whether to check their connection or wait/retry.
        // eslint-disable-next-line no-console
        console.error('[MagicLinkVerifyPage] verify failed:', err);
        setStatus('error');
        setError(
          err instanceof TypeError
            ? 'Could not reach the server. Check your connection and try again.'
            : err instanceof Error && err.message
              ? err.message
              : 'Failed to verify login link.',
        );
      });
  }, [token, navigate]);

  const handleTfaSuccess = (data: TfaVerifiedPayload) => {
    setTokens(data.tokens);
    rememberSignInPage('mybooks');
    setTimeout(() => navigate(consumePostLoginRedirect()), 50);
  };

  if (status === 'loading') {
    return (
      <AuthLayout title="Verifying..." subtitle="Checking your login link">
        <LoadingSpinner className="py-8" />
      </AuthLayout>
    );
  }

  if (status === 'error') {
    return (
      <AuthLayout title="Login Link Error" subtitle="">
        <div className="text-center space-y-4">
          <p className="text-sm text-red-600">{error}</p>
          <Link to="/login">
            <Button variant="secondary">Go to Login</Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  // TFA step — use the magic link TFA endpoint that excludes email method
  return (
    <AuthLayout title="Verify Your Identity" subtitle="Complete two-factor authentication to log in">
      <TfaVerifyStep
        tfaToken={tfaToken}
        availableMethods={tfaMethods}
        preferredMethod={tfaPreferred}
        verifyEndpoint={`${import.meta.env.BASE_URL}api/v1/auth/magic-link/tfa/verify`}
        phoneMasked={phoneMasked}
        emailMasked={emailMasked}
        onSuccess={handleTfaSuccess}
      />
    </AuthLayout>
  );
}
