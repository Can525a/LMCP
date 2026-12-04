import React, { useState } from 'react';
import { Archive, CheckCircle2, Plus, RotateCcw } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Panel, Select, Textarea } from './ui/Primitives';
import { formatDate } from '../lib/utils';
import { apiRequest } from '../lib/api';

interface RemarksViewProps {
  remarks: any[];
  vessels: any[];
  canEdit: boolean;
  onSelectVessel: (vesselId: number) => void;
  onRefresh: () => void;
}

export const RemarksView: React.FC<RemarksViewProps> = ({
  remarks,
  vessels,
  canEdit,
  onSelectVessel,
  onRefresh,
}) => {
  const [showArchive, setShowArchive] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [closingRemark, setClosingRemark] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  const [newForm, setNewForm] = useState({
    vesselId: '',
    remarkNo: '',
    raisedDate: new Date().toISOString().slice(0, 10),
    description: '',
    rootCause: '',
    dueDate: '',
  });

  const [closeForm, setCloseForm] = useState({
    closureDate: new Date().toISOString().slice(0, 10),
    evidence: '',
    closingComments: '',
  });

  const openRemarks = remarks.filter((r) => r.status === 'Open');
  const archivedRemarks = remarks.filter((r) => r.status === 'Closed');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/remarks', {
        method: 'POST',
        body: JSON.stringify({
          ...newForm,
          vesselId: Number(newForm.vesselId),
        }),
      });
      setCreateOpen(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleCloseRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingRemark) return;
    setSaving(true);
    try {
      await apiRequest(`/api/remarks/${closingRemark.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: 'Closed',
          closureDate: closeForm.closureDate,
          evidence: closeForm.evidence,
          closingComments: closeForm.closingComments,
        }),
      });
      setClosingRemark(null);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreRemark = async (id: number) => {
    await apiRequest(`/api/remarks/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        status: 'Open',
        closureDate: null,
        evidence: null,
        closingComments: null,
      }),
    });
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setShowArchive(false)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              !showArchive
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Open Remarks ({openRemarks.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={showArchive ? 'primary' : 'outline'}
            onClick={() => setShowArchive((prev) => !prev)}
            aria-expanded={showArchive}
          >
            <Archive className="h-4 w-4" />
            Archive ({archivedRemarks.length})
          </Button>

          {canEdit && (
            <Button
              onClick={() => {
                const first = vessels.find((v) => !v.isArchived);
                setNewForm({
                  vesselId: first ? String(first.id) : '',
                  remarkNo: `RMK-${new Date().getUTCFullYear()}-${String(remarks.length + 1).padStart(
                    3,
                    '0'
                  )}`,
                  raisedDate: new Date().toISOString().slice(0, 10),
                  description: '',
                  rootCause: '',
                  dueDate: '',
                });
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Raise Remark
            </Button>
          )}
        </div>
      </div>

      {showArchive ? (
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Archived Remarks ({archivedRemarks.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Closed remarks are automatically moved here with closure evidence and comments.
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setShowArchive(false)}>
              Back to Open Remarks
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">Remark No.</th>
                  <th className="px-4 py-3">Vessel</th>
                  <th className="px-4 py-3">Description &amp; Root Cause</th>
                  <th className="px-4 py-3">Closure Date</th>
                  <th className="px-4 py-3">Evidence &amp; Closing Comments</th>
                  {canEdit && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {archivedRemarks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                      No closed remarks archived yet.
                    </td>
                  </tr>
                ) : (
                  archivedRemarks.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {r.remarkNo}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onSelectVessel(r.vesselId)}
                          className="font-medium text-slate-900 hover:underline dark:text-slate-100 cursor-pointer"
                        >
                          {r.vesselName}
                        </button>
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                          {r.description}
                        </p>
                        <p className="mt-1 text-slate-500">Root Cause: {r.rootCause}</p>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {formatDate(r.closureDate)}
                      </td>
                      <td className="px-4 py-3 max-w-sm">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          Evidence: {r.evidence || '—'}
                        </p>
                        <p className="mt-0.5 text-slate-500">{r.closingComments || '—'}</p>
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRestoreRemark(r.id)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reopen
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">Remark No.</th>
                  <th className="px-4 py-3">Vessel</th>
                  <th className="px-4 py-3">Description &amp; Root Cause</th>
                  <th className="px-4 py-3">Raised / Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  {canEdit && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {openRemarks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                      No open remarks recorded.
                    </td>
                  </tr>
                ) : (
                  openRemarks.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {r.remarkNo}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onSelectVessel(r.vesselId)}
                          className="font-medium text-slate-900 hover:underline dark:text-slate-100 cursor-pointer"
                        >
                          {r.vesselName}
                        </button>
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                          {r.description}
                        </p>
                        <p className="mt-1 text-slate-500">Root Cause: {r.rootCause}</p>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        <div>Raised: {formatDate(r.raisedDate)}</div>
                        <div className="font-semibold text-red-600 dark:text-red-400">
                          Due: {formatDate(r.dueDate)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-red-600 dark:text-red-400">Open</span>
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setCloseForm({
                                closureDate: new Date().toISOString().slice(0, 10),
                                evidence: '',
                                closingComments: '',
                              });
                              setClosingRemark(r);
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Close &amp; Archive
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Raise Vessel Remark / Deficiency"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Vessel</FieldLabel>
              <Select
                required
                value={newForm.vesselId}
                onChange={(e) => setNewForm({ ...newForm, vesselId: e.target.value })}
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
              <FieldLabel required>Remark No.</FieldLabel>
              <Input
                required
                value={newForm.remarkNo}
                onChange={(e) => setNewForm({ ...newForm, remarkNo: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Raised Date</FieldLabel>
              <Input
                type="date"
                required
                value={newForm.raisedDate}
                onChange={(e) => setNewForm({ ...newForm, raisedDate: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Due Date</FieldLabel>
              <Input
                type="date"
                required
                value={newForm.dueDate}
                onChange={(e) => setNewForm({ ...newForm, dueDate: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel required>Description</FieldLabel>
              <Textarea
                rows={2}
                required
                value={newForm.description}
                onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel required>Root Cause</FieldLabel>
              <Textarea
                rows={2}
                required
                value={newForm.rootCause}
                onChange={(e) => setNewForm({ ...newForm, rootCause: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Remark'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(closingRemark)}
        onClose={() => setClosingRemark(null)}
        title={`Close & Archive Remark ${closingRemark?.remarkNo || ''}`}
        subtitle="Closing this remark automatically moves it to the Remark Archive"
      >
        <form onSubmit={handleCloseRemark} className="space-y-4">
          <div>
            <FieldLabel required>Closure Date</FieldLabel>
            <Input
              type="date"
              required
              value={closeForm.closureDate}
              onChange={(e) => setCloseForm({ ...closeForm, closureDate: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel required>Objective Evidence Reference</FieldLabel>
            <Input
              required
              value={closeForm.evidence}
              onChange={(e) => setCloseForm({ ...closeForm, evidence: e.target.value })}
              placeholder="e.g. Surveyor Endorsement / Photo Report / Invoice No."
            />
          </div>
          <div>
            <FieldLabel required>Closing Comments</FieldLabel>
            <Textarea
              rows={3}
              required
              value={closeForm.closingComments}
              onChange={(e) => setCloseForm({ ...closeForm, closingComments: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setClosingRemark(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Archiving...' : 'Close & Move to Archive'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
