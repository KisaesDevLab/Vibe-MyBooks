// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, startImpersonation } from '../../api/client';
import { useMe } from '../../api/hooks/useAuth';
import { useFirmCapabilities } from '../../api/hooks/useFirmCapabilities';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toaster';
import { TemplatesModal, UserPermissionsModal } from './TeamPermissionModals';
import { InviteAccountantModal } from './InviteAccountantModal';
import { useFirmInvites, useResendFirmInvite, useRevokeFirmInvite } from '../../api/hooks/useFirmInvites';
import { UserPlus, Copy, CheckCircle, ShieldCheck, SlidersHorizontal, Eye, Pencil, KeyRound, Lock, Unlock, Briefcase } from 'lucide-react';

interface TeamUser {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
  userType?: 'staff' | 'client';
  isActive: boolean;
  // Access to this client alone. True while isActive is false: the account
  // itself was switched off (Admin > Users). Absent on an older server.
  tenantActive?: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  // Login lockout after too many failed sign-ins. Lockouts never expire
  // on their own — an owner has to clear them here.
  isLocked?: boolean;
  loginFailedAttempts?: number;
}

// Bookkeepers and every external (client) user can have their access
// tailored via a permission template + overrides. Mirrors
// isCustomizablePrincipal on the backend.
function canManagePermissions(u: TeamUser): boolean {
  return u.role === 'bookkeeper' || u.userType === 'client';
}

export function TeamPage() {
  const { data: meData } = useMe();
  // Owner parity: the tenant owner, a super admin, or a firm member holding
  // the `team_management` access right on this tenant (mirrors the backend
  // requireTenantCapability gate). "Your accountant" (firm invites) rides
  // the `integrations_payments` right instead.
  const { canOwnerAction, isSuperAdmin } = useFirmCapabilities();
  const isOwner = canOwnerAction('team_management');
  const canManageAccountant = canOwnerAction('integrations_payments');
  const currentUserId = meData?.user?.id;
  const toast = useToast();
  const queryClient = useQueryClient();

  // Super-admin "View as": swap to a short-lived token in the target user's
  // context (NOT super-admin) so the app shows exactly what they can access,
  // then reload. The banner (ImpersonationBanner) offers "Return".
  const impersonate = async (u: TeamUser) => {
    try {
      const res = await apiClient<{ accessToken: string }>(`/admin/impersonate/${u.id}`, { method: 'POST' });
      startImpersonation(res.accessToken, { id: u.id, name: u.displayName || u.email });
      // The app may be installed under a sub-path (BASE_URL), not the site root.
      window.location.assign(import.meta.env.BASE_URL);
    } catch (e) {
      toast.error('Could not view as this user', { detail: (e as Error).message });
    }
  };
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('accountant');
  const [inviteUserType, setInviteUserType] = useState<'staff' | 'client'>('staff');
  const [tempPassword, setTempPassword] = useState('');
  const [copied, setCopied] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<TeamUser | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [permTarget, setPermTarget] = useState<TeamUser | null>(null);
  const [editTarget, setEditTarget] = useState<TeamUser | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('accountant');

  // "Invite my accountant" — owner-only. `?invite=accountant` (from the
  // dashboard onboarding card) opens the modal straight away.
  const [searchParams, setSearchParams] = useSearchParams();
  const [showInviteAccountant, setShowInviteAccountant] = useState(searchParams.get('invite') === 'accountant');
  const closeInviteAccountant = () => {
    setShowInviteAccountant(false);
    if (searchParams.get('invite')) {
      const next = new URLSearchParams(searchParams);
      next.delete('invite');
      setSearchParams(next, { replace: true });
    }
  };
  const firmInvites = useFirmInvites({ enabled: canManageAccountant });
  const resendInvite = useResendFirmInvite();
  const revokeInvite = useRevokeFirmInvite();
  const [revokeTarget, setRevokeTarget] = useState<{ id: string; email: string } | null>(null);

  // Escape closes the invite dialog — but only before the temp password
  // has been generated. Once we're on the "User Invited" confirmation
  // screen the caller should dismiss explicitly via the Done button so
  // the temp password doesn't flicker away before they can copy it.
  useEffect(() => {
    if (!showInvite || tempPassword) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowInvite(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showInvite, tempPassword]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['company', 'users'],
    queryFn: () => apiClient<{ users: TeamUser[] }>('/company/users'),
  });

  const inviteUser = useMutation({
    mutationFn: (input: { email: string; displayName: string; role: string; userType: 'staff' | 'client' }) =>
      apiClient<{ user: TeamUser; temporaryPassword: string | null; existingUser: boolean; message: string }>('/company/invite-user', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['company', 'users'] });
      if (result.temporaryPassword) {
        setTempPassword(result.temporaryPassword);
      } else {
        // Existing user — no temp password needed
        setTempPassword('');
        setShowInvite(false);
      }
      setInviteEmail('');
      setInviteName('');
    },
  });

  const deactivateUser = useMutation({
    mutationFn: (userId: string) =>
      apiClient(`/company/users/${userId}/deactivate`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company', 'users'] });
      toast.success('Access removed');
    },
    onError: (e: Error) => toast.error('Could not deactivate this person', { detail: e.message }),
  });

  const reactivateUser = useMutation({
    mutationFn: (userId: string) =>
      apiClient(`/company/users/${userId}/reactivate`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company', 'users'] });
      toast.success('Access restored');
    },
    onError: (e: Error) => toast.error('Could not reactivate this person', { detail: e.message }),
  });

  const sendPasswordReset = useMutation({
    mutationFn: (userId: string) =>
      apiClient<{ message: string }>(`/company/users/${userId}/send-password-reset`, { method: 'POST' }),
    onSuccess: (res) => toast.success(res.message),
    onError: (e) => toast.error('Could not send password reset', { detail: (e as Error).message }),
  });

  // Clear a login lockout. The sign-in page tells the user to "contact
  // your administrator", so the administrator needs this button.
  const unlockUser = useMutation({
    mutationFn: (userId: string) =>
      apiClient<{ message: string }>(`/company/users/${userId}/unlock`, { method: 'POST' }),
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ['company', 'users'] });
    },
    onError: (e) => toast.error('Could not unlock user', { detail: (e as Error).message }),
  });

  const updateUser = useMutation({
    mutationFn: (input: { userId: string; email: string; displayName: string; role?: string }) =>
      apiClient(`/company/users/${input.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ email: input.email, displayName: input.displayName, role: input.role }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company', 'users'] });
      setEditTarget(null);
    },
  });

  const openEdit = (u: TeamUser) => {
    setEditTarget(u);
    setEditEmail(u.email);
    setEditName(u.displayName || '');
    setEditRole(u.role);
    updateUser.reset();
  };

  // The role select is offered for everyone except yourself (the backend
  // rejects self-changes — a tenant must always act through another owner)
  // and external users, whose access is governed by permission templates
  // rather than the role baseline.
  const isRoleEditable = (u: TeamUser) => u.id !== currentUserId && u.userType !== 'client';

  const handleSaveEdit = () => {
    if (!editTarget || !editEmail || !editName) return;
    updateUser.mutate({
      userId: editTarget.id,
      email: editEmail,
      displayName: editName,
      ...(isRoleEditable(editTarget) && editRole !== editTarget.role ? { role: editRole } : {}),
    });
  };

  const handleInvite = () => {
    if (!inviteEmail || !inviteName) return;
    inviteUser.mutate({ email: inviteEmail, displayName: inviteName, role: inviteRole, userType: inviteUserType });
  };

  // Switching to an external user resets the role to a view-only baseline
  // (the owner then grants specific access via a permission template);
  // switching back to internal restores the default staff role.
  const handleUserTypeChange = (next: 'staff' | 'client') => {
    setInviteUserType(next);
    setInviteRole(next === 'client' ? 'readonly' : 'accountant');
  };

  const handleCopyPassword = () => {
    navigator.clipboard.writeText(tempPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (isLoading) return <LoadingSpinner className="py-12" />;
  if (isError) return <ErrorMessage onRetry={() => refetch()} />;

  const users = data?.users || [];

  return (
    <div data-share-block>
      <ConfirmDialog
        open={!!deactivateTarget}
        title="Deactivate team member?"
        message={deactivateTarget ? `${deactivateTarget.email} will lose access until reactivated.` : ''}
        confirmLabel="Deactivate"
        variant="danger"
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) deactivateUser.mutate(deactivateTarget.id);
          setDeactivateTarget(null);
        }}
      />
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Team</h1>
          <p className="text-sm text-gray-500 mt-1">Manage users who have access to your books.</p>
        </div>
        {isOwner && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setShowTemplates(true)}>
              <ShieldCheck className="h-4 w-4 mr-1" /> Permission Templates
            </Button>
            <Button onClick={() => { setShowInvite(true); setTempPassword(''); handleUserTypeChange('staff'); }}>
              <UserPlus className="h-4 w-4 mr-1" /> Invite User
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!revokeTarget}
        title="Revoke invitation?"
        message={revokeTarget ? `${revokeTarget.email} will no longer be able to accept this invitation.` : ''}
        confirmLabel="Revoke"
        variant="danger"
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => {
          if (revokeTarget) {
            revokeInvite.mutate(revokeTarget.id, {
              onError: (e) => toast.error('Could not revoke', { detail: (e as Error).message }),
            });
          }
          setRevokeTarget(null);
        }}
      />

      {showInviteAccountant && <InviteAccountantModal onClose={closeInviteAccountant} />}

      {/* Your accountant — owner parity (integrations_payments): link the books to an accounting firm. */}
      {canManageAccountant && (
        <section className="mb-6 bg-white rounded-lg border border-gray-200 shadow-sm p-4" data-testid="your-accountant">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Briefcase className="h-5 w-5 text-indigo-600 flex-shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-gray-900">Your accountant</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  {firmInvites.data?.managingFirm
                    ? <>Your books are managed by <strong>{firmInvites.data.managingFirm.name}</strong>.</>
                    : 'Invite your accountant to link these books to their firm and give them access.'}
                </p>
              </div>
            </div>
            <Button variant="secondary" onClick={() => setShowInviteAccountant(true)}>
              <UserPlus className="h-4 w-4 mr-1" /> Invite accountant
            </Button>
          </div>

          {(firmInvites.data?.invites.length ?? 0) > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium text-gray-600">Email</th>
                    <th className="text-left px-3 py-2 font-medium text-gray-600">Status</th>
                    <th className="text-left px-3 py-2 font-medium text-gray-600">Sent</th>
                    <th className="text-left px-3 py-2 font-medium text-gray-600">Expires</th>
                    <th className="text-right px-3 py-2 font-medium text-gray-600">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {firmInvites.data!.invites.map((inv) => {
                    const live = inv.status === 'sent' || inv.status === 'viewed';
                    const badge =
                      inv.status === 'accepted' ? 'bg-green-100 text-green-700' :
                      inv.status === 'viewed' ? 'bg-blue-100 text-blue-700' :
                      inv.status === 'sent' ? 'bg-amber-100 text-amber-700' :
                      'bg-gray-100 text-gray-600';
                    return (
                      <tr key={inv.id} className="border-b border-gray-100">
                        <td className="px-3 py-2 text-gray-800">{inv.recipientEmail}</td>
                        <td className="px-3 py-2">
                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${badge}`}>{inv.status}</span>
                          {inv.status === 'accepted' && inv.acceptedFirmName && (
                            <span className="ml-2 text-xs text-gray-500">→ {inv.acceptedFirmName}</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-gray-600">{new Date(inv.sentAt).toLocaleDateString()}</td>
                        <td className="px-3 py-2 text-gray-600">{new Date(inv.expiresAt).toLocaleDateString()}</td>
                        <td className="px-3 py-2 text-right">
                          {inv.status !== 'accepted' && inv.status !== 'revoked' && (
                            <button
                              onClick={() => resendInvite.mutate(inv.id, {
                                onSuccess: (r) => r.sent
                                  ? toast.success('Invitation re-sent with a fresh link and code.')
                                  : toast.error('Saved, but the email could not be sent.', { detail: r.error }),
                                onError: (e) => toast.error('Could not resend', { detail: (e as Error).message }),
                              })}
                              disabled={resendInvite.isPending}
                              className="text-xs text-primary-600 hover:text-primary-700 disabled:opacity-50 mr-3"
                            >
                              {live ? 'Resend' : 'Send again'}
                            </button>
                          )}
                          {live && (
                            <button
                              onClick={() => setRevokeTarget({ id: inv.id, email: inv.recipientEmail })}
                              className="text-xs text-red-600 hover:text-red-700"
                            >
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {showTemplates && <TemplatesModal onClose={() => setShowTemplates(false)} />}
      {permTarget && (
        <UserPermissionsModal
          userId={permTarget.id}
          email={permTarget.email}
          onClose={() => setPermTarget(null)}
        />
      )}

      {/* Edit Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Edit user"
        >
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Edit User</h3>
            <div className="space-y-4">
              <Input label="Display Name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
              <Input label="Email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} type="email" required />
              <p className="text-xs text-gray-500">
                Email is this user's login. Changing it updates how they sign in; they keep their existing password.
              </p>
              {isRoleEditable(editTarget) ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                  <select value={editRole} onChange={(e) => setEditRole(e.target.value)}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                    <option value="owner">Owner</option>
                    <option value="accountant">Accountant</option>
                    <option value="bookkeeper">Bookkeeper</option>
                    <option value="readonly">Read-only</option>
                  </select>
                  <p className="text-xs text-gray-500 mt-1">
                    Role changes take effect within about 15 minutes (the user's next sign-in refresh).
                  </p>
                </div>
              ) : (
                <p className="text-xs text-gray-500">
                  {editTarget.id === currentUserId
                    ? 'You cannot change your own role.'
                    : 'External users start read-only; manage their access with the Permissions button on their row.'}
                </p>
              )}
            </div>
            {updateUser.error && <p className="text-sm text-red-600 mt-3">{(updateUser.error as Error).message}</p>}
            <div className="flex justify-end gap-3 mt-4">
              <Button variant="secondary" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button onClick={handleSaveEdit} loading={updateUser.isPending} disabled={!editEmail || !editName}>Save</Button>
            </div>
          </div>
        </div>
      )}

      {/* Invite Modal */}
      {showInvite && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Invite user"
        >
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
            {tempPassword ? (
              <>
                <h3 className="text-lg font-semibold text-gray-900 mb-3">User Invited</h3>
                <p className="text-sm text-gray-600 mb-4">
                  Share these credentials with the user. The temporary password should be changed on first login.
                </p>
                <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
                  <div><span className="text-gray-500">Email:</span> <strong>{inviteUser.data?.user.email}</strong></div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">Password:</span>
                    <code className="bg-gray-200 px-2 py-0.5 rounded font-mono">{tempPassword}</code>
                    <button onClick={handleCopyPassword} className="text-gray-400 hover:text-primary-600">
                      {copied ? <CheckCircle className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="flex justify-end mt-4">
                  <Button onClick={() => { setShowInvite(false); setTempPassword(''); }}>Done</Button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Invite User</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">User type</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleUserTypeChange('staff')}
                        className={`rounded-lg border px-3 py-2 text-left text-sm ${
                          inviteUserType === 'staff'
                            ? 'border-primary-500 bg-primary-50 text-primary-800'
                            : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <div className="font-medium">Internal</div>
                        <div className="text-xs text-gray-500">Your team / firm staff</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUserTypeChange('client')}
                        className={`rounded-lg border px-3 py-2 text-left text-sm ${
                          inviteUserType === 'client'
                            ? 'border-primary-500 bg-primary-50 text-primary-800'
                            : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <div className="font-medium">External</div>
                        <div className="text-xs text-gray-500">Outside collaborator / client</div>
                      </button>
                    </div>
                  </div>
                  <Input label="Email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} type="email" required />
                  <Input label="Display Name" value={inviteName} onChange={(e) => setInviteName(e.target.value)} required />
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                    <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}
                      className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                      <option value="accountant">Accountant</option>
                      <option value="bookkeeper">Bookkeeper</option>
                      <option value="readonly">Read-only</option>
                    </select>
                    {inviteUserType === 'client' ? (
                      <p className="text-xs text-gray-500 mt-1">
                        External users are set to Read-only here. After inviting, click <strong>Permissions</strong> on
                        their row to grant exactly what they can see and do. If you pick another role, they have
                        that role&apos;s access until you set their Permissions.
                      </p>
                    ) : (
                      <p className="text-xs text-gray-500 mt-1">
                        Accountant has full access. Bookkeeper defaults to full access but can be restricted via
                        Permissions. Read-only can view but not change data.
                      </p>
                    )}
                  </div>
                </div>
                {inviteUser.error && <p className="text-sm text-red-600 mt-3">{inviteUser.error.message}</p>}
                <div className="flex justify-end gap-3 mt-4">
                  <Button variant="secondary" onClick={() => setShowInvite(false)}>Cancel</Button>
                  <Button onClick={handleInvite} loading={inviteUser.isPending} disabled={!inviteEmail || !inviteName}>Invite</Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Email</th>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Role</th>
              <th className="text-center px-4 py-3 font-medium text-gray-600">Status</th>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Last Login</th>
              <th className="text-center px-4 py-3 font-medium text-gray-600">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{u.displayName || '—'}</td>
                <td className="px-4 py-3 text-gray-700">{u.email}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    u.role === 'owner' ? 'bg-blue-100 text-blue-700' :
                    u.role === 'accountant' ? 'bg-purple-100 text-purple-700' :
                    'bg-gray-100 text-gray-700'
                  }`}>{u.role}</span>
                  {u.userType === 'client' && (
                    <span className="ml-1.5 text-xs font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">External</span>
                  )}
                </td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-block h-2.5 w-2.5 rounded-full ${u.isActive ? 'bg-green-500' : 'bg-red-400'}`} />
                  {u.isLocked && (
                    <span
                      className="ml-2 inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-red-100 text-red-700 align-middle"
                      title={`Locked after ${u.loginFailedAttempts ?? 0} failed sign-in attempts. Lockouts do not expire on their own.`}
                    >
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : 'Never'}
                </td>
                <td className="px-4 py-3 text-center">
                  <div className="inline-flex items-center gap-3">
                    {isSuperAdmin && u.id !== currentUserId && u.isActive && (
                      <button
                        onClick={() => impersonate(u)}
                        className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700"
                        title="View the app as this user to check their permissions"
                      >
                        <Eye className="h-3.5 w-3.5" /> View as
                      </button>
                    )}
                    {isOwner && (
                      <button
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700"
                        title="Edit name or email"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                    )}
                    {isOwner && u.isLocked && (
                      <button
                        onClick={() => unlockUser.mutate(u.id)}
                        disabled={unlockUser.isPending}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                        title="Clear the lockout so this user can sign in again"
                      >
                        <Unlock className="h-3.5 w-3.5" /> Unlock
                      </button>
                    )}
                    {isOwner && u.isActive && (
                      <button
                        onClick={() => sendPasswordReset.mutate(u.id)}
                        disabled={sendPasswordReset.isPending}
                        className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700 disabled:opacity-50"
                        title="Email this user a password-reset link"
                      >
                        <KeyRound className="h-3.5 w-3.5" /> Reset
                      </button>
                    )}
                    {isOwner && canManagePermissions(u) && (
                      <button
                        onClick={() => setPermTarget(u)}
                        className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700"
                        title="Manage permissions"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" /> Permissions
                      </button>
                    )}
                    {isOwner && u.role !== 'owner' && u.id !== currentUserId && (
                      u.isActive ? (
                        <button
                          onClick={() => setDeactivateTarget(u)}
                          disabled={deactivateUser.isPending}
                          className="text-xs text-red-600 hover:text-red-700 disabled:opacity-50"
                        >
                          Deactivate
                        </button>
                      ) : u.tenantActive === true ? (
                        // Access to this client is on; the account itself is
                        // off, so Reactivate here would change nothing.
                        <span className="text-xs text-gray-500">Account deactivated by an administrator</span>
                      ) : (
                        <button
                          onClick={() => reactivateUser.mutate(u.id)}
                          disabled={reactivateUser.isPending}
                          className="text-xs text-green-600 hover:text-green-700 disabled:opacity-50"
                        >
                          Reactivate
                        </button>
                      )
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
