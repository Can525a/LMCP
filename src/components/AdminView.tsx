import React, { useState } from 'react';
import { Pencil, Plus, Shield, Users } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Panel, Select } from './ui/Primitives';
import { ProfileModal } from './ProfileModal';
import { apiRequest } from '../lib/api';

interface AdminViewProps {
  users: any[];
  auditLogs: any[];
  currentUser: any;
  isAdmin: boolean;
  onRefresh: () => void;
  onCurrentUserUpdated?: (user: any) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  users,
  auditLogs,
  currentUser,
  isAdmin,
  onRefresh,
  onCurrentUserUpdated,
}) => {
  const [tab, setTab] = useState<'users' | 'audit'>(isAdmin ? 'users' : 'audit');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [form, setForm] = useState({
    email: '',
    username: '',
    fullName: '',
    role: 'Administrator',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setInviteOpen(false);
      setForm({ email: '', username: '', fullName: '', role: 'Administrator' });
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to provision user');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUser = async (id: number, patch: Record<string, unknown>) => {
    await apiRequest(`/api/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'users'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              User Roles &amp; Security ({users.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'audit'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Login &amp; Activity Audit Trail ({auditLogs.length})
          </button>
        </div>

        {tab === 'users' && isAdmin && (
          <Button onClick={() => setInviteOpen(true)}>
            <Plus className="h-4 w-4" />
            Provision User
          </Button>
        )}
      </div>

      {tab === 'users' && isAdmin && (
        <Panel className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 text-xs text-slate-500 dark:border-slate-800 flex items-center gap-2">
            <Users className="h-4 w-4" />
            Role-Based Access Control: Administrator (Full Access), Survey Manager (Certificates,
            Surveys, Remarks, Reports), Surveyor (Survey Records, Remarks, Docs), Viewer (Read Only).
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">User &amp; Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">MFA Required</th>
                  <th className="px-4 py-3">Session Timeout</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => {
                  const metaLine = [u.jobTitle, u.department, u.officeLocation]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt={u.fullName}
                              className="h-9 w-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                              {(u.fullName || u.email || 'LM').slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                              {u.fullName}
                              {u.id === currentUser.id && ' (You)'}
                            </p>
                            <p className="text-slate-500">{u.email}</p>
                            {metaLine && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {metaLine}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          value={u.role}
                          onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                          className="w-44 h-8 text-xs"
                        >
                          <option value="Administrator">Administrator</option>
                          <option value="Survey Manager">Survey Manager</option>
                          <option value="Surveyor">Surveyor</option>
                          <option value="Viewer">Viewer</option>
                        </Select>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleUpdateUser(u.id, { mfaEnabled: !u.mfaEnabled })}
                          className={`font-medium cursor-pointer ${
                            u.mfaEnabled
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {u.mfaEnabled ? 'MFA Enabled' : 'MFA Optional'}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          value={String(u.sessionTimeoutMinutes)}
                          onChange={(e) =>
                            handleUpdateUser(u.id, {
                              sessionTimeoutMinutes: Number(e.target.value),
                            })
                          }
                          className="w-28 h-8 text-xs font-mono"
                        >
                          <option value="15">15 min</option>
                          <option value="30">30 min</option>
                          <option value="60">60 min</option>
                          <option value="120">120 min</option>
                        </Select>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={u.id === currentUser.id}
                          onClick={() => handleUpdateUser(u.id, { isActive: !u.isActive })}
                          className={`font-semibold cursor-pointer disabled:opacity-50 ${
                            u.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Suspended'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingUser(u)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === 'audit' && (
        <Panel className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 text-xs text-slate-500 dark:border-slate-800 flex items-center gap-2">
            <Shield className="h-4 w-4" />
            Immutable Login Audit Log &amp; System Activity Trail
          </div>
          <div className="overflow-x-auto max-h-[600px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {String(log.createdAt || '').replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                      {log.userEmail}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">
                      {log.entityType}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Provision Fleet User"
        subtitle="Pre-assign role permissions linked automatically on first Google SSO sign-in"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleInvite} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          <div>
            <FieldLabel required>Full Name</FieldLabel>
            <Input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel required>Corporate Email</FieldLabel>
            <Input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel required>Username</FieldLabel>
            <Input
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel required>Assigned Role</FieldLabel>
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="Administrator">Administrator</option>
              <option value="Survey Manager">Survey Manager</option>
              <option value="Surveyor">Surveyor</option>
              <option value="Viewer">Viewer</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Create User'}
            </Button>
          </div>
        </form>
      </Modal>

      <ProfileModal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        user={editingUser}
        mode="admin"
        isCurrentUser={editingUser?.id === currentUser.id}
        onSaved={(updated) => {
          if (updated?.id === currentUser.id && onCurrentUserUpdated) {
            onCurrentUserUpdated(updated);
          } else {
            onRefresh();
          }
        }}
      />
    </div>
  );
};
