import React, { useState } from 'react';
import { Building2, Plus, Pencil, Trash2 } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Panel, Select } from './ui/Primitives';
import { apiRequest } from '../lib/api';
import { formatDate } from '../lib/utils';
import { getExpiryTier } from '../lib/surveyWindow';

interface CompaniesViewProps {
  companies: any[];
  canEdit: boolean;
  onRefresh: () => void;
}

const emptyCompany = {
  companyType: 'Owner',
  companyName: '',
  address: '',
  contactPerson: '',
  email: '',
  phone: '',
  docCertificateNumber: '',
  docExpiryDate: '',
  docIssuingAuthority: '',
};

export const CompaniesView: React.FC<CompaniesViewProps> = ({
  companies,
  canEdit,
  onRefresh,
}) => {
  const [filterType, setFilterType] = useState<'All' | 'Owner' | 'Manager'>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyCompany);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingCompany, setDeletingCompany] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filtered = companies.filter(
    (c) => filterType === 'All' || c.companyType === filterType
  );

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyCompany);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (comp: any) => {
    setEditingId(comp.id);
    setForm({
      companyType: comp.companyType,
      companyName: comp.companyName,
      address: comp.address,
      contactPerson: comp.contactPerson,
      email: comp.email,
      phone: comp.phone,
      docCertificateNumber: comp.docCertificateNumber,
      docExpiryDate: comp.docExpiryDate,
      docIssuingAuthority: comp.docIssuingAuthority,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await apiRequest(`/api/companies/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiRequest('/api/companies', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setModalOpen(false);
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to save company record');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCompany = async () => {
    if (!deletingCompany) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiRequest(`/api/companies/${deletingCompany.id}`, {
        method: 'DELETE',
      });
      setDeletingCompany(null);
      onRefresh();
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete company');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(['All', 'Owner', 'Manager'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterType(tab)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                filterType === tab
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab === 'All' ? 'All Companies' : `${tab} Companies`}
            </button>
          ))}
        </div>

        {canEdit && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Company
          </Button>
        )}
      </div>

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-4 py-3">Company &amp; Role</th>
                <th className="px-4 py-3">Contact Person</th>
                <th className="px-4 py-3">Email / Phone</th>
                <th className="px-4 py-3">DOC Certificate No.</th>
                <th className="px-4 py-3">DOC Issuing Authority</th>
                <th className="px-4 py-3">DOC Expiry</th>
                {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    No companies registered for the selected filter.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const tier = getExpiryTier(c.docExpiryDate);
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Building2 className="h-4 w-4 text-slate-400 shrink-0" />
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {c.companyName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {c.companyType} Company · {c.address}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        {c.contactPerson}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                        <div>{c.email}</div>
                        <div className="font-mono tabular-nums mt-0.5">{c.phone}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                        {c.docCertificateNumber}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {c.docIssuingAuthority}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                          {formatDate(c.docExpiryDate)}
                        </div>
                        <div
                          className={`text-xs ${
                            tier.days < 0 || tier.days <= 15
                              ? 'text-red-600 dark:text-red-400'
                              : tier.days <= 30
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {tier.label}
                        </div>
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletingCompany(c);
                              }}
                              aria-label={`Delete ${c.companyName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                              <span className="text-red-600">Delete</span>
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Company & DOC Record' : 'Register Owner / Manager Company'}
        subtitle="ISM Document of Compliance (DOC) tracking"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Company Role</FieldLabel>
              <Select
                value={form.companyType}
                onChange={(e) => setForm({ ...form, companyType: e.target.value })}
              >
                <option value="Owner">Owner Company</option>
                <option value="Manager">Manager Company</option>
              </Select>
            </div>
            <div>
              <FieldLabel required>Company Name</FieldLabel>
              <Input
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel required>Registered Address</FieldLabel>
              <Input
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Contact Person</FieldLabel>
              <Input
                required
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Email</FieldLabel>
              <Input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Phone</FieldLabel>
              <Input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>DOC Certificate Number</FieldLabel>
              <Input
                required
                value={form.docCertificateNumber}
                onChange={(e) => setForm({ ...form, docCertificateNumber: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>DOC Expiry Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.docExpiryDate}
                onChange={(e) => setForm({ ...form, docExpiryDate: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>DOC Issuing Authority</FieldLabel>
              <Input
                required
                value={form.docIssuingAuthority}
                onChange={(e) => setForm({ ...form, docIssuingAuthority: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Company'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deletingCompany)}
        onClose={() => setDeletingCompany(null)}
        title="Delete Company"
        subtitle={deletingCompany?.companyName || ''}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {deleteError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {deleteError}
            </div>
          )}
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Are you sure you want to permanently delete{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {deletingCompany?.companyName}
            </strong>
            ? Linked vessels will keep their records with the company assignment cleared.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setDeletingCompany(null)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" disabled={deleting} onClick={handleDeleteCompany}>
              <Trash2 className="h-3.5 w-3.5" />
              {deleting ? 'Deleting...' : 'Delete Company'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
