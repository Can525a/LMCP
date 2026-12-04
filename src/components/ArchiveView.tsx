import React, { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { Button, Modal, Panel } from './ui/Primitives';
import { formatDate } from '../lib/utils';
import { apiRequest } from '../lib/api';

interface ArchiveViewProps {
  vessels: any[];
  certificates: any[];
  surveys?: any[];
  remarks: any[];
  isAdmin: boolean;
  canRestoreSurveys?: boolean;
  onSelectVessel: (vesselId: number) => void;
  onRefresh: () => void;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  vessels,
  certificates,
  surveys = [],
  remarks,
  isAdmin,
  canRestoreSurveys = false,
  onSelectVessel,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'certificates' | 'surveys' | 'remarks' | 'vessels'>(
    'certificates'
  );

  const archivedCerts = certificates.filter((c) => c.isArchived);
  const archivedSurveys = surveys.filter((s) => s.isArchived);
  const closedRemarks = remarks.filter((r) => r.status === 'Closed');
  const archivedVessels = vessels.filter((v) => v.isArchived);

  const [deletingVessel, setDeletingVessel] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleRestoreVessel = async (id: number) => {
    await apiRequest(`/api/vessels/${id}/restore`, { method: 'POST' });
    onRefresh();
  };

  const handleRestoreSurvey = async (id: number) => {
    await apiRequest(`/api/surveys/${id}/restore`, { method: 'POST' });
    onRefresh();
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

  const handleDeleteVessel = async () => {
    if (!deletingVessel) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/vessels/${deletingVessel.id}`, { method: 'DELETE' });
      setDeletingVessel(null);
      onRefresh();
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
            onClick={() => setTab('certificates')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'certificates'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Certificate Archive ({archivedCerts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('surveys')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'surveys'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Survey Archive ({archivedSurveys.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('remarks')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'remarks'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Remark Archive ({closedRemarks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('vessels')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'vessels'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Vessel Archive ({archivedVessels.length})
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Statutory retention policy: Records are preserved in archive and never permanently deleted.
        </p>
      </div>

      {tab === 'certificates' && (
        <Panel className="overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <th className="px-4 py-3">Vessel</th>
                <th className="px-4 py-3">Certificate Name &amp; Number</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Original Issue / Expiry</th>
                <th className="px-4 py-3">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {archivedCerts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                    No expired or replaced certificates archived yet.
                  </td>
                </tr>
              ) : (
                archivedCerts.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium">{c.vesselName}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                        {c.certificateName}
                      </p>
                      <p className="font-mono text-slate-500">{c.certificateNumber}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300">
                      {c.archiveReason || 'Archived'}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      {formatDate(c.issueDate)} → {formatDate(c.expiryDate)}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{c.remarks || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Panel>
      )}

      {tab === 'surveys' && (
        <Panel className="overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <th className="px-4 py-3">Vessel</th>
                <th className="px-4 py-3">Survey Name &amp; Scope</th>
                <th className="px-4 py-3">Window Dates</th>
                <th className="px-4 py-3">Location / Surveyor</th>
                <th className="px-4 py-3">Archive Reason</th>
                {canRestoreSurveys && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {archivedSurveys.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No archived surveys yet.
                  </td>
                </tr>
              ) : (
                archivedSurveys.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-medium">{s.vesselName}</td>
                    <td className="px-4 py-3 max-w-sm">
                      <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                        {s.surveyName}
                      </p>
                      <p className="text-slate-500 mt-0.5 line-clamp-2">{s.scopeOfSurvey}</p>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      {formatDate(s.surveyStartDate)} – {formatDate(s.surveyEndDate)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {s.surveyLocation}
                      </div>
                      <div className="text-slate-500">{s.surveyorName}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                      {s.archiveReason || 'Archived'}
                    </td>
                    {canRestoreSurveys && (
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRestoreSurvey(s.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </Button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Panel>
      )}

      {tab === 'remarks' && (
        <Panel className="overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <th className="px-4 py-3">Remark No.</th>
                <th className="px-4 py-3">Vessel</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Closure Date</th>
                <th className="px-4 py-3">Evidence &amp; Comments</th>
                {canRestoreSurveys && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {closedRemarks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No closed remarks archived yet.
                  </td>
                </tr>
              ) : (
                closedRemarks.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{r.remarkNo}</td>
                    <td className="px-4 py-3 font-medium">{r.vesselName}</td>
                    <td className="px-4 py-3 max-w-sm">{r.description}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{formatDate(r.closureDate)}</td>
                    <td className="px-4 py-3 max-w-sm">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{r.evidence}</p>
                      <p className="text-slate-500">{r.closingComments}</p>
                    </td>
                    {canRestoreSurveys && (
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
        </Panel>
      )}

      {tab === 'vessels' && (
        <Panel className="overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <th className="px-4 py-3">Vessel &amp; IMO</th>
                <th className="px-4 py-3">Flag / Class</th>
                <th className="px-4 py-3">Archive Reason</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {archivedVessels.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-500">
                    No archived vessels.
                  </td>
                </tr>
              ) : (
                archivedVessels.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onSelectVessel(v.id)}
                        className="font-medium text-sm text-slate-900 hover:underline dark:text-slate-100 cursor-pointer"
                      >
                        {v.vesselName}
                      </button>
                      <div className="font-mono text-slate-500">IMO {v.imoNumber}</div>
                    </td>
                    <td className="px-4 py-3">
                      {v.flagState} · {v.classificationSociety}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                      {v.archiveReason || 'Archived'}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <Button size="sm" variant="ghost" onClick={() => onSelectVessel(v.id)}>
                        View Record
                      </Button>
                      {isAdmin && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRestoreVessel(v.id)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeletingVessel(v)}
                            aria-label={`Delete ${v.vesselName}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            <span className="text-red-600">Delete</span>
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Panel>
      )}

      <Modal
        open={Boolean(deletingVessel)}
        onClose={() => setDeletingVessel(null)}
        title="Delete Archived Vessel"
        subtitle={deletingVessel ? `${deletingVessel.vesselName} (IMO ${deletingVessel.imoNumber})` : ''}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Permanently delete{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {deletingVessel?.vesselName}
            </strong>{' '}
            and all associated compliance records?
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setDeletingVessel(null)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" disabled={deleting} onClick={handleDeleteVessel}>
              <Trash2 className="h-3.5 w-3.5" />
              {deleting ? 'Deleting...' : 'Delete Vessel'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
