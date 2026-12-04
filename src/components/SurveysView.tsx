import React, { useState } from 'react';
import { Archive, Pencil, Plus, RotateCcw } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Panel, Select, Textarea } from './ui/Primitives';
import { formatDate } from '../lib/utils';
import { getFlagTheme } from '../lib/surveyWindow';
import { apiRequest } from '../lib/api';
import { ClassificationSocietySelect } from './ClassificationSocietySelect';

interface SurveysViewProps {
  surveys: any[];
  vessels: any[];
  certificates: any[];
  canEdit: boolean;
  onSelectVessel: (vesselId: number) => void;
  onRefresh: () => void;
}

const emptySurvey = {
  vesselId: '',
  certificateId: '',
  surveyName: '',
  scopeOfSurvey: '',
  surveyStartDate: '',
  surveyEndDate: '',
  surveyLocation: '',
  surveyorName: '',
  classificationSociety: 'ABS',
  status: 'Planned',
};

export const SurveysView: React.FC<SurveysViewProps> = ({
  surveys,
  vessels,
  certificates,
  canEdit,
  onSelectVessel,
  onRefresh,
}) => {
  const [statusFilter, setStatusFilter] = useState('All');
  const [showArchive, setShowArchive] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptySurvey);
  const [saving, setSaving] = useState(false);

  const [archivingSurvey, setArchivingSurvey] = useState<any | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [archiving, setArchiving] = useState(false);

  const activeSurveys = surveys.filter((s) => !s.isArchived);
  const archivedSurveys = surveys.filter((s) => s.isArchived);

  const filtered = activeSurveys.filter(
    (s) => statusFilter === 'All' || s.status === statusFilter
  );

  const openCreate = () => {
    setEditingId(null);
    const firstVessel = vessels.find((v) => !v.isArchived);
    setForm({
      ...emptySurvey,
      vesselId: firstVessel ? String(firstVessel.id) : '',
      classificationSociety: firstVessel?.classificationSociety || 'ABS',
    });
    setModalOpen(true);
  };

  const openEdit = (s: any) => {
    setEditingId(s.id);
    setForm({
      vesselId: String(s.vesselId),
      certificateId: s.certificateId ? String(s.certificateId) : '',
      surveyName: s.surveyName,
      scopeOfSurvey: s.scopeOfSurvey,
      surveyStartDate: s.surveyStartDate,
      surveyEndDate: s.surveyEndDate,
      surveyLocation: s.surveyLocation,
      surveyorName: s.surveyorName,
      classificationSociety: s.classificationSociety,
      status: s.status,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        vesselId: Number(form.vesselId),
        certificateId: form.certificateId ? Number(form.certificateId) : null,
      };
      if (editingId) {
        await apiRequest(`/api/surveys/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/surveys', {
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

  const handleConfirmArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archivingSurvey) return;
    setArchiving(true);
    try {
      await apiRequest(`/api/surveys/${archivingSurvey.id}/archive`, {
        method: 'POST',
        body: JSON.stringify({
          archiveReason: archiveReason.trim() || archivingSurvey.status || 'Archived',
        }),
      });
      setArchivingSurvey(null);
      setArchiveReason('');
      onRefresh();
    } finally {
      setArchiving(false);
    }
  };

  const handleRestoreSurvey = async (surveyId: number) => {
    await apiRequest(`/api/surveys/${surveyId}/restore`, { method: 'POST' });
    onRefresh();
  };

  const vesselCerts = certificates.filter(
    (c) => !c.isArchived && String(c.vesselId) === String(form.vesselId)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {['All', 'Planned', 'In Progress', 'Completed', 'Overdue'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setShowArchive(false);
                setStatusFilter(st);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                !showArchive && statusFilter === st
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={showArchive ? 'primary' : 'outline'}
            onClick={() => setShowArchive((prev) => !prev)}
            aria-expanded={showArchive}
          >
            <Archive className="h-4 w-4" />
            Archive ({archivedSurveys.length})
          </Button>

          {canEdit && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Schedule Survey
            </Button>
          )}
        </div>
      </div>

      {showArchive ? (
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Archived Surveys ({archivedSurveys.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Historical and archived survey records preserved for statutory audit.
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setShowArchive(false)}>
              Back to Active Surveys
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">Vessel</th>
                  <th className="px-4 py-3">Survey Name &amp; Scope</th>
                  <th className="px-4 py-3">Window Dates</th>
                  <th className="px-4 py-3">Location / Surveyor</th>
                  <th className="px-4 py-3">Archive Reason</th>
                  {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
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
                  archivedSurveys.map((s) => {
                    const flag = getFlagTheme(s.flagState);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onSelectVessel(s.vesselId)}
                            className="font-medium text-slate-900 hover:underline dark:text-slate-100 cursor-pointer"
                          >
                            {s.vesselName}
                          </button>
                          <div className={`text-[11px] ${flag.accentText}`}>{s.classificationSociety}</div>
                        </td>
                        <td className="px-4 py-3 max-w-xs">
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
                        {canEdit && (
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
                    );
                  })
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
                  <th className="px-4 py-3">Vessel</th>
                  <th className="px-4 py-3">Survey Name &amp; Scope</th>
                  <th className="px-4 py-3">Related Certificate</th>
                  <th className="px-4 py-3">Window Dates</th>
                  <th className="px-4 py-3">Location / Surveyor</th>
                  <th className="px-4 py-3">Status</th>
                  {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                      No active surveys found for the selected status.
                    </td>
                  </tr>
                ) : (
                  filtered.map((s) => {
                    const flag = getFlagTheme(s.flagState);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onSelectVessel(s.vesselId)}
                            className="font-medium text-slate-900 hover:underline dark:text-slate-100 cursor-pointer"
                          >
                            {s.vesselName}
                          </button>
                          <div className={`text-[11px] ${flag.accentText}`}>{s.classificationSociety}</div>
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                            {s.surveyName}
                          </p>
                          <p className="text-slate-500 mt-0.5 line-clamp-2">{s.scopeOfSurvey}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {s.certificateName || 'General Class / Statutory'}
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
                        <td className="px-4 py-3 font-semibold">
                          <span
                            className={
                              s.status === 'Overdue'
                                ? 'text-red-600 dark:text-red-400'
                                : s.status === 'In Progress'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : s.status === 'Completed'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-sky-700 dark:text-sky-400'
                            }
                          >
                            {s.status}
                          </span>
                        </td>
                        {canEdit && (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button size="sm" variant="ghost" onClick={() => openEdit(s)}>
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setArchivingSurvey(s);
                                  setArchiveReason(
                                    s.status === 'Completed' ? 'Completed Survey' : ''
                                  );
                                }}
                                title="Archive Survey"
                              >
                                <Archive className="h-3.5 w-3.5 text-slate-500" />
                                Archive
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
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Update Survey Record' : 'Schedule Statutory / Class Survey'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Vessel</FieldLabel>
              <Select
                value={form.vesselId}
                onChange={(e) => setForm({ ...form, vesselId: e.target.value, certificateId: '' })}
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
              <FieldLabel>Related Certificate</FieldLabel>
              <Select
                value={form.certificateId}
                onChange={(e) => setForm({ ...form, certificateId: e.target.value })}
              >
                <option value="">General / Multi-Certificate</option>
                {vesselCerts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.certificateName}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <FieldLabel required>Survey Name</FieldLabel>
              <Input
                required
                value={form.surveyName}
                onChange={(e) => setForm({ ...form, surveyName: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel required>Scope of Survey</FieldLabel>
              <Textarea
                rows={2}
                required
                value={form.scopeOfSurvey}
                onChange={(e) => setForm({ ...form, scopeOfSurvey: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Survey Start Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.surveyStartDate}
                onChange={(e) => setForm({ ...form, surveyStartDate: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Survey End Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.surveyEndDate}
                onChange={(e) => setForm({ ...form, surveyEndDate: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Survey Location (Port / Anchorage)</FieldLabel>
              <Input
                required
                value={form.surveyLocation}
                onChange={(e) => setForm({ ...form, surveyLocation: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Attending Surveyor</FieldLabel>
              <Input
                required
                value={form.surveyorName}
                onChange={(e) => setForm({ ...form, surveyorName: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Classification Society</FieldLabel>
              <ClassificationSocietySelect
                required
                value={form.classificationSociety}
                onChange={(val) => setForm({ ...form, classificationSociety: val })}
              />
            </div>
            <div>
              <FieldLabel required>Status</FieldLabel>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="Planned">Planned</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Overdue">Overdue</option>
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Survey'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(archivingSurvey)}
        onClose={() => setArchivingSurvey(null)}
        title="Archive Survey Record"
        subtitle={
          archivingSurvey
            ? `${archivingSurvey.vesselName} · ${archivingSurvey.surveyName}`
            : ''
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmArchive} className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Move this survey to the Survey Archive. You can view or restore it anytime using the
            Archive button.
          </p>
          <div>
            <FieldLabel>Archive Reason (optional)</FieldLabel>
            <Input
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder="e.g. Completed Survey, Superseded, Rescheduled..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setArchivingSurvey(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={archiving}>
              <Archive className="h-3.5 w-3.5" />
              {archiving ? 'Archiving...' : 'Confirm Archive'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
