import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Panel, Select, Textarea } from './ui/Primitives';
import { formatDate } from '../lib/utils';
import { apiRequest } from '../lib/api';

interface DryDockViewProps {
  dryDocks: any[];
  vessels: any[];
  canEdit: boolean;
  onSelectVessel: (vesselId: number) => void;
  onRefresh: () => void;
}

const emptyDock = {
  vesselId: '',
  recordType: 'Planned',
  shipyard: '',
  location: '',
  startDate: '',
  endDate: '',
  scope: '',
  performedSurveys: '',
  remarks: '',
};

export const DryDockView: React.FC<DryDockViewProps> = ({
  dryDocks,
  vessels,
  canEdit,
  onSelectVessel,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'Planned' | 'History'>('Planned');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyDock);
  const [saving, setSaving] = useState(false);
  const [deletingDock, setDeletingDock] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filtered = dryDocks.filter((d) => d.recordType === tab);

  const openCreate = () => {
    setEditingId(null);
    const active = vessels.find((v) => !v.isArchived);
    setForm({
      ...emptyDock,
      recordType: tab,
      vesselId: active ? String(active.id) : '',
    });
    setModalOpen(true);
  };

  const openEdit = (d: any) => {
    setEditingId(d.id);
    setForm({
      vesselId: String(d.vesselId),
      recordType: d.recordType,
      shipyard: d.shipyard,
      location: d.location || '',
      startDate: d.startDate,
      endDate: d.endDate,
      scope: d.scope,
      performedSurveys: d.performedSurveys || '',
      remarks: d.remarks || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, vesselId: Number(form.vesselId) };
      if (editingId) {
        await apiRequest(`/api/dry-docks/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/dry-docks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDock = async () => {
    if (!deletingDock) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiRequest(`/api/dry-docks/${deletingDock.id}`, {
        method: 'DELETE',
      });
      setDeletingDock(null);
      onRefresh();
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete dry dock record');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('Planned')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'Planned'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Future Dry Dock Planning
          </button>
          <button
            type="button"
            onClick={() => setTab('History')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'History'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Dry Dock History
          </button>
        </div>

        {canEdit && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add {tab === 'Planned' ? 'Planned Dry Dock' : 'Dock History'}
          </Button>
        )}
      </div>

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <th className="px-4 py-3">Vessel</th>
                <th className="px-4 py-3">{tab === 'Planned' ? 'Planned Yard' : 'Shipyard'}</th>
                <th className="px-4 py-3">Docking Window</th>
                <th className="px-4 py-3">
                  {tab === 'Planned' ? 'Planned Surveys & Scope' : 'Scope & Performed Surveys'}
                </th>
                <th className="px-4 py-3">{tab === 'Planned' ? 'Notes' : 'Remarks'}</th>
                {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No {tab.toLowerCase()} dry dock entries recorded.
                  </td>
                </tr>
              ) : (
                filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onSelectVessel(d.vesselId)}
                        className="font-medium text-slate-900 hover:underline dark:text-slate-100 cursor-pointer"
                      >
                        {d.vesselName}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                        {d.shipyard}
                      </p>
                      <p className="text-slate-500">{d.location}</p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      {formatDate(d.startDate)} – {formatDate(d.endDate)}
                    </td>
                    <td className="px-4 py-3 max-w-sm">
                      <p className="text-slate-900 dark:text-slate-100">{d.scope}</p>
                      {d.performedSurveys && (
                        <p className="mt-1 text-slate-500">Surveys: {d.performedSurveys}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-xs text-slate-600 dark:text-slate-400">
                      {d.remarks || '—'}
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openEdit(d)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setDeleteError(null);
                              setDeletingDock(d);
                            }}
                            aria-label={`Delete dry dock at ${d.shipyard}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            <span className="text-red-600">Delete</span>
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Dry Dock Record' : 'Add Dry Dock Record'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Vessel</FieldLabel>
              <Select
                value={form.vesselId}
                onChange={(e) => setForm({ ...form, vesselId: e.target.value })}
                required
              >
                <option value="">Select Vessel...</option>
                {vessels
                  .filter((v) => !v.isArchived)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vesselName}
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <FieldLabel required>Record Type</FieldLabel>
              <Select
                value={form.recordType}
                onChange={(e) => setForm({ ...form, recordType: e.target.value })}
              >
                <option value="Planned">Future Dry Dock Planning</option>
                <option value="History">Dry Dock History</option>
              </Select>
            </div>
            <div>
              <FieldLabel required>
                {form.recordType === 'Planned' ? 'Planned Yard' : 'Shipyard'}
              </FieldLabel>
              <Input
                required
                value={form.shipyard}
                onChange={(e) => setForm({ ...form, shipyard: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel>Location</FieldLabel>
              <Input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Start Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>End Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel required>Scope</FieldLabel>
              <Textarea
                rows={2}
                required
                value={form.scope}
                onChange={(e) => setForm({ ...form, scope: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel>
                {form.recordType === 'Planned' ? 'Planned Surveys' : 'Performed Surveys'}
              </FieldLabel>
              <Input
                value={form.performedSurveys}
                onChange={(e) => setForm({ ...form, performedSurveys: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel>{form.recordType === 'Planned' ? 'Notes' : 'Remarks'}</FieldLabel>
              <Textarea
                rows={2}
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Record'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!deletingDock}
        onClose={() => setDeletingDock(null)}
        title="Delete Dry Dock Record"
        subtitle={deletingDock ? `${deletingDock.vesselName} — ${deletingDock.shipyard}` : ''}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {deleteError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {deleteError}
            </div>
          )}
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Are you sure you want to permanently delete this{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {deletingDock?.recordType?.toLowerCase()}
            </strong>{' '}
            dry dock record at{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {deletingDock?.shipyard}
            </strong>{' '}
            ({deletingDock ? `${formatDate(deletingDock.startDate)} – ${formatDate(deletingDock.endDate)}` : ''})?
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setDeletingDock(null)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" disabled={deleting} onClick={handleDeleteDock}>
              <Trash2 className="h-3.5 w-3.5" />
              {deleting ? 'Deleting...' : 'Delete Record'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
