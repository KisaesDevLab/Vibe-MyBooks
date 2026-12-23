// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState, useEffect, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Eye, EyeOff, CheckCircle, Loader2, Info, AlertTriangle } from 'lucide-react';
import { apiClient } from '../../api/client';
import { friendlyErrorMessage } from '../setup/setupHelpers';
import { useCanEditCompanySettings, ViewOnlyNotice } from './ViewOnlyNotice';

interface SmtpSettings {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  smtpFromName?: string;
  configured: boolean;
  passwordConfigured?: boolean;
}

export function EmailSettingsPage() {
  // Saving and testing both need company settings: full on the server.
  const canEdit = useCanEditCompanySettings();
  const [form, setForm] = useState({
    smtpHost: '',
    smtpPort: '587',
    smtpUser: '',
    smtpPass: '',
    smtpFrom: '',
    smtpFromName: '',
  });

  const [loading, setLoading] = useState(true);
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [passwordConfigured, setPasswordConfigured] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testError, setTestError] = useState('');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const data = await apiClient<SmtpSettings>('/company/smtp');
        setForm({
          smtpHost: data.smtpHost || '',
          smtpPort: String(data.smtpPort || 587),
          smtpUser: data.smtpUser || '',
          // GET scrubs the password — never round-trips it back. Leaving
          // the field blank on save = keep the stored value.
          smtpPass: '',
          smtpFrom: data.smtpFrom || '',
          smtpFromName: data.smtpFromName || '',
        });
        setPasswordConfigured(!!data.passwordConfigured);
      } catch {
        // defaults are fine
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  // Gmail rejects anything except a full email address + 16-char App
  // Password with "535 BadCredentials" — the two misconfigurations we've
  // actually seen in the field. Warn inline before the user saves; never
  // block (Workspace relays can be set up differently).
  const isGmail = form.smtpHost.trim().toLowerCase().includes('smtp.gmail.com');
  const gmailUserWarning = isGmail && form.smtpUser.trim() !== '' && !form.smtpUser.includes('@');
  const gmailPassWarning = isGmail && form.smtpPass !== '' && form.smtpPass.replace(/\s/g, '').length !== 16;

  const handleTest = async () => {
    setTestStatus('testing');
    setTestError('');
    try {
      const result = await apiClient<{ success: boolean; error?: string }>('/company/smtp/test', {
        method: 'POST',
        body: JSON.stringify({
          host: form.smtpHost,
          port: Number(form.smtpPort),
          username: form.smtpUser,
          password: form.smtpPass,
          from: form.smtpFrom,
          ...(form.smtpFromName ? { fromName: form.smtpFromName } : {}),
        }),
      });
      if (result.success) {
        setTestStatus('success');
      } else {
        setTestStatus('error');
        setTestError(result.error || 'SMTP test failed');
      }
    } catch (err) {
      setTestStatus('error');
      setTestError(err instanceof Error ? err.message : 'SMTP test failed');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveStatus('saving');
    setSaveError('');
    try {
      await apiClient('/company/smtp', {
        method: 'PUT',
        body: JSON.stringify({
          smtpHost: form.smtpHost,
          smtpPort: Number(form.smtpPort),
          smtpUser: form.smtpUser,
          // Omit when blank — backend treats absent smtpPass as
          // "keep the existing one". Sending '' would wipe it.
          ...(form.smtpPass ? { smtpPass: form.smtpPass } : {}),
          smtpFrom: form.smtpFrom,
          smtpFromName: form.smtpFromName,
        }),
      });
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 3000);
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Failed to save');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Email Settings</h1>
      <p className="text-sm text-gray-500 mb-6">
        Configure outbound email (SMTP) for this company. Used when sending invoices, payment reminders, and notifications.
      </p>

      {saveStatus === 'saved' && (
        <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700 flex items-center gap-2 max-w-2xl">
          <CheckCircle className="h-4 w-4" /> Email settings saved
        </div>
      )}
      {saveStatus === 'error' && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 max-w-2xl">
          {saveError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-4">
          <h2 className="text-lg font-semibold text-gray-800">SMTP Server</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Input label="SMTP Host" value={form.smtpHost} onChange={set('smtpHost')} placeholder="smtp.gmail.com" />
            </div>
            <Input label="Port" value={form.smtpPort} onChange={set('smtpPort')} type="number" />
          </div>
          {isGmail && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs text-blue-800">
              <p className="font-semibold mb-1">Using Gmail? Two things are required:</p>
              <ol className="list-decimal ml-4 space-y-1">
                <li><strong>Username</strong> must be your full email address (you@gmail.com), not just the name before the @.</li>
                <li>
                  <strong>Password</strong> must be a 16-character <strong>App Password</strong> — your regular Google
                  password is rejected. To create one: turn on 2-Step Verification in your Google account, then open{' '}
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-blue-900"
                  >
                    myaccount.google.com/apppasswords
                  </a>
                  , name it (e.g. "Vibe MyBooks"), click Create, and paste the 16-character password below (spaces don't
                  matter). It's shown only once — generate a new one if lost.
                </li>
              </ol>
            </div>
          )}
          <Input label="Username" value={form.smtpUser} onChange={set('smtpUser')} />
          {gmailUserWarning && (
            <p className="flex items-start gap-1.5 text-xs text-amber-700 -mt-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              Gmail requires your full email address as the username (e.g. you@gmail.com).
            </p>
          )}
          <div className="space-y-1">
            <label className="block text-sm font-medium text-gray-700">Password</label>
            <div className="relative">
              <input
                type={showSmtpPass ? 'text' : 'password'}
                value={form.smtpPass}
                onChange={set('smtpPass')}
                placeholder="Leave blank to keep existing password"
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              />
              <button
                type="button"
                onClick={() => setShowSmtpPass(!showSmtpPass)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showSmtpPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {gmailPassWarning && (
              <p className="flex items-start gap-1.5 text-xs text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                This doesn't look like a Gmail App Password (16 characters). Gmail rejects regular
                account passwords — create one under Google Account → Security → App Passwords.
              </p>
            )}
            {passwordConfigured && canEdit && (
              <button
                type="button"
                onClick={async () => {
                  if (!confirm('Clear stored SMTP password?')) return;
                  await apiClient('/company/smtp', {
                    method: 'PUT',
                    body: JSON.stringify({
                      smtpHost: form.smtpHost,
                      smtpPort: Number(form.smtpPort),
                      smtpUser: form.smtpUser,
                      smtpPass: null,
                      smtpFrom: form.smtpFrom,
                      smtpFromName: form.smtpFromName,
                    }),
                  });
                  setPasswordConfigured(false);
                }}
                className="text-xs text-red-600 hover:underline"
              >
                Clear stored password
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="From Address" value={form.smtpFrom} onChange={set('smtpFrom')} type="email" placeholder="noreply@yourcompany.com" />
            <Input label="From Name (optional)" value={form.smtpFromName} onChange={set('smtpFromName')} placeholder="Your Company" />
          </div>

          <div className="flex items-center gap-3">
            <Button type="button" variant="secondary" onClick={handleTest} loading={testStatus === 'testing'} disabled={!form.smtpHost || !canEdit}>
              Test Connection
            </Button>
            {testStatus === 'success' && (
              <span className="flex items-center gap-1 text-sm text-green-600">
                <CheckCircle className="h-4 w-4" /> Connection successful
              </span>
            )}
          </div>
          {testStatus === 'error' && (
            <div className="text-sm text-red-600">
              <p>{friendlyErrorMessage(testError)}</p>
              {friendlyErrorMessage(testError) !== testError && (
                <p className="text-xs text-red-400 mt-1">{testError}</p>
              )}
            </div>
          )}
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs text-blue-800 flex gap-2">
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            Email settings are stored per company. Each company can use its own SMTP server so outbound emails come from the correct sender address.
            {' '}See the <Link to="/help/email-smtp-setup" className="underline hover:text-blue-900">email setup guide</Link> for provider-specific notes (Gmail requires an App Password).
          </div>
        </div>

        {!canEdit && <ViewOnlyNotice />}
        <Button type="submit" loading={saveStatus === 'saving'} disabled={!canEdit}>
          Save Email Settings
        </Button>
      </form>
    </div>
  );
}
