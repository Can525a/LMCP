import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Pencil,
  Printer,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Panel, Select, Textarea } from './ui/Primitives';
import { formatDate } from '../lib/utils';
import { apiRequest } from '../lib/api';
import { DeficiencyModal } from './DeficiencyModal';
import { DeficiencyPrintModal } from './DeficiencyPrintModal';
import { ACTIVE_REMARK_STATUSES } from '../lib/deficiencyConstants';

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
  const [vesselFilter, setVesselFilter] = useState<string>('all');
  const [deficiencyModalOpen, setDeficiencyModalOpen] = useState(false);
  const [editingRemark, setEditingRemark] = useState<any | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [closingRemark, setClosingRemark] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  const [closeForm, setCloseForm] = useState({
    closureDate: new Date().toISOString().slice(0, 10),
    evidence: '',
    closingComments: '',
  });

  const filteredByVessel = useMemo(() => {
    if (vesselFilter === 'all') return remarks;
    return remarks.filter((r) => String(r.vesselId) === String(vesselFilter));
  }, [remarks, vesselFilter]);

  const openRemarks = filteredByVessel.filter((r) => r.status !== 'Closed');
  const archivedRemarks = filteredByVessel.filter((r) => r.status === 'Closed');

  const activeVessels = vessels.filter((v) => !v.isArchived);

  const printTargetVessel = useMemo(() => {
    if (vesselFilter !== 'all') {
      return vessels.find((v) => String(v.id) === String(vesselFilter)) || null;
    }
    const firstWithRemarks = openRemarks[0]?.vesselId || filteredByVessel[0]?.vesselId;
    if (firstWithRemarks) {
      return vessels.find((v) => v.id === firstWithRemarks) || null;
    }
    return activeVessels[0] || vessels[0] || null;
  }, [vesselFilter, vessels, openRemarks, filteredByVessel, activeVessels]);

  const printTargetRemarks = useMemo(() => {
    if (!printTargetVessel) return [];
    return remarks.filter((r) => r.vesselId === printTargetVessel.id);
  }, [remarks, printTargetVessel]);

  const suggestedRemarkNo = `RMK-${new Date().getUTCFullYear()}-${String(remarks.length + 1).padStart(
    3,
    '0'
  )}`;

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

  const handleQuickStatusChange = async (remarkId: number, status: string) => {
    await apiRequest(`/api/remarks/${remarkId}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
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
              Open Deficiencies ({openRemarks.length})
            </button>
          </div>

          <div className="w-52">
            <Select
              value={vesselFilter}
              onChange={(e) => setVesselFilter(e.target.value)}
              aria-label="Filter remarks by vessel"
            >
              <option value="all">All Vessels</option>
              {vessels.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vesselName}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {printTargetVessel && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setPrintModalOpen(true)}
            >
              <Printer className="h-4 w-4" />
              Print Deficiency Report
            </Button>
          )}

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
                setEditingRemark(null);
                setDeficiencyModalOpen(true);
              }}
            >
              <Sparkles className="h-4 w-4" />
              Raise Remark / AI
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
                  <th className="px-4 py-3">Reference &amp; Deficiency</th>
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
                        <div>{r.remarkNo}</div>
                        <span className="inline-block mt-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {r.conventionCode || 'ISM'}
                        </span>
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
                        {r.remarkTitle && (
                          <p className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                            {r.remarkTitle}
                          </p>
                        )}
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {r.auditorRemark || r.ncnDescription || r.description}
                        </p>
                        {r.referenceClause && (
                          <p className="mt-1 text-slate-500">Ref: {r.referenceClause}</p>
                        )}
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
                  <th className="px-4 py-3">Remark No. &amp; Ref</th>
                  <th className="px-4 py-3">Vessel &amp; Port</th>
                  <th className="px-4 py-3">Deficiency / Auditor Remark</th>
                  <th className="px-4 py-3">Inspection / Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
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
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/35 align-top">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {r.remarkNo}
                        </div>
                        <span className="inline-block mt-1 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-sky-700">
                          {r.conventionCode || 'ISM'}
                        </span>
                        {r.referenceClause && (
                          <div className="mt-1 text-[11px] text-slate-500 max-w-[160px]">
                            {r.referenceClause}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onSelectVessel(r.vesselId)}
                          className="font-medium text-slate-900 hover:underline dark:text-slate-100 cursor-pointer text-left"
                        >
                          {r.vesselName}
                        </button>
                        {r.inspectionPort && (
                          <div className="mt-1 text-[11px] text-slate-500">
                            Port: {r.inspectionPort}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-md space-y-1">
                        {r.remarkTitle && (
                          <p className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                            {r.remarkTitle}
                          </p>
                        )}
                        <p className="text-slate-800 dark:text-slate-200">
                          {r.auditorRemark || r.ncnDescription || r.description}
                        </p>
                        {r.objectiveEvidence && (
                          <p className="text-[11px] text-slate-500">
                            <span className="font-medium text-slate-600 dark:text-slate-400">
                              Evidence:
                            </span>{' '}
                            {r.objectiveEvidence}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                        <div>Date: {formatDate(r.inspectionDate || r.raisedDate)}</div>
                        <div className="font-semibold text-red-600 dark:text-red-400">
                          Due: {formatDate(r.dueDate)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {canEdit ? (
                          <select
                            value={r.status}
                            onChange={(e) => handleQuickStatusChange(r.id, e.target.value)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            aria-label={`Status for ${r.remarkNo}`}
                          >
                            {ACTIVE_REMARK_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-semibold text-red-600 dark:text-red-400">
                            {r.status}
                          </span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingRemark(r);
                                setDeficiencyModalOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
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
      )}

      <DeficiencyModal
        open={deficiencyModalOpen}
        onClose={() => {
          setDeficiencyModalOpen(false);
          setEditingRemark(null);
        }}
        vessels={vessels}
        initialVesselId={vesselFilter !== 'all' ? vesselFilter : undefined}
        editingRemark={editingRemark}
        suggestedRemarkNo={suggestedRemarkNo}
        onSaved={onRefresh}
      />

      <DeficiencyPrintModal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        vessel={printTargetVessel}
        remarks={printTargetRemarks}
      />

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
