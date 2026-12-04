import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Select, Textarea } from './ui/Primitives';
import { apiRequest } from '../lib/api';
import { ACTIVE_REMARK_STATUSES, MARITIME_CONVENTIONS } from '../lib/deficiencyConstants';

interface DeficiencyModalProps {
  open: boolean;
  onClose: () => void;
  vessels: any[];
  initialVesselId?: number | string;
  editingRemark?: any | null;
  suggestedRemarkNo: string;
  onSaved: () => void;
}

export const DeficiencyModal: React.FC<DeficiencyModalProps> = ({
  open,
  onClose,
  vessels,
  initialVesselId,
  editingRemark,
  suggestedRemarkNo,
  onSaved,
}) => {
  const [rawNotes, setRawNotes] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<{
    corrected: boolean;
    note: string;
    convention: string;
  } | null>(null);

  const [form, setForm] = useState({
    vesselId: '',
    remarkNo: '',
    inspectionPort: '',
    inspectionDate: '',
    raisedDate: '',
    dueDate: '',
    status: 'Open',
    conventionCode: 'ISM',
    remarkTitle: '',
    referenceClause: '',
    requiredStandard: '',
    ncnDescription: '',
    objectiveEvidence: '',
    auditorRemark: '',
    rootCause: '',
  });

  useEffect(() => {
    if (!open) return;
    const today = new Date().toISOString().slice(0, 10);
    const defaultDue = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    setError(null);
    setAiFeedback(null);
    setRawNotes('');

    if (editingRemark) {
      setForm({
        vesselId: String(editingRemark.vesselId || ''),
        remarkNo: editingRemark.remarkNo || suggestedRemarkNo,
        inspectionPort: editingRemark.inspectionPort || '',
        inspectionDate: editingRemark.inspectionDate || editingRemark.raisedDate || today,
        raisedDate: editingRemark.raisedDate || today,
        dueDate: editingRemark.dueDate || defaultDue,
        status: editingRemark.status === 'Closed' ? 'Open' : editingRemark.status || 'Open',
        conventionCode: editingRemark.conventionCode || 'ISM',
        remarkTitle: editingRemark.remarkTitle || '',
        referenceClause: editingRemark.referenceClause || '',
        requiredStandard: editingRemark.requiredStandard || '',
        ncnDescription: editingRemark.ncnDescription || editingRemark.description || '',
        objectiveEvidence: editingRemark.objectiveEvidence || '',
        auditorRemark: editingRemark.auditorRemark || editingRemark.description || '',
        rootCause: editingRemark.rootCause || '',
      });
    } else {
      const firstActive = vessels.find((v) => !v.isArchived);
      const resolvedVesselId = initialVesselId
        ? String(initialVesselId)
        : firstActive
          ? String(firstActive.id)
          : '';
      setForm({
        vesselId: resolvedVesselId,
        remarkNo: suggestedRemarkNo,
        inspectionPort: '',
        inspectionDate: today,
        raisedDate: today,
        dueDate: defaultDue,
        status: 'Open',
        conventionCode: 'ISM',
        remarkTitle: '',
        referenceClause: '',
        requiredStandard: '',
        ncnDescription: '',
        objectiveEvidence: '',
        auditorRemark: '',
        rootCause: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingRemark, initialVesselId, suggestedRemarkNo]);

  const selectedVessel = vessels.find((v) => String(v.id) === String(form.vesselId));

  const handleGenerateWithGemini = async () => {
    const notesToUse =
      rawNotes.trim() ||
      [form.remarkTitle, form.ncnDescription, form.auditorRemark, form.objectiveEvidence]
        .filter(Boolean)
        .join('\n');

    if (!notesToUse.trim()) {
      setError('Lütfen önce remark / bulgu notlarınızı (Türkçe, İngilizce veya karışık) yazın.');
      return;
    }

    setError(null);
    setAiFeedback(null);
    setGenerating(true);
    try {
      const res = await apiRequest<{
        remarkTitle: string;
        detectedConvention: string;
        wasConventionCorrected: boolean;
        correctionNote: string;
        referenceClause: string;
        requiredStandard: string;
        descriptionOfNcn: string;
        objectiveEvidence: string;
        auditorRemark: string;
        suggestedStatus: string;
      }>('/api/remarks/generate-deficiency', {
        method: 'POST',
        body: JSON.stringify({
          notes: notesToUse,
          selectedConvention: form.conventionCode,
          existingReference: form.referenceClause,
          vesselName: selectedVessel?.vesselName,
          vesselType: selectedVessel?.vesselType,
          flagState: selectedVessel?.flagState,
        }),
      });

      setForm((prev) => ({
        ...prev,
        conventionCode: res.detectedConvention || prev.conventionCode,
        remarkTitle: res.remarkTitle || prev.remarkTitle,
        referenceClause: res.referenceClause || prev.referenceClause,
        requiredStandard: res.requiredStandard || prev.requiredStandard,
        ncnDescription: res.descriptionOfNcn || prev.ncnDescription,
        objectiveEvidence: res.objectiveEvidence || prev.objectiveEvidence,
        auditorRemark: res.auditorRemark || prev.auditorRemark,
        status:
          !editingRemark && res.suggestedStatus ? res.suggestedStatus : prev.status,
      }));

      setAiFeedback({
        corrected: res.wasConventionCorrected,
        note: res.correctionNote,
        convention: res.detectedConvention,
      });
    } catch (err: any) {
      setError(err?.message || 'Gemini ile deficiency oluşturulamadı.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const summaryDescription =
      form.ncnDescription.trim() || form.auditorRemark.trim() || form.remarkTitle.trim();
    if (!form.vesselId || !form.remarkNo.trim() || !summaryDescription || !form.dueDate) {
      setError('Lütfen Gemi, Remark No, Açıklama/NCN ve Due Date alanlarını doldurun.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        vesselId: Number(form.vesselId),
        remarkNo: form.remarkNo.trim(),
        remarkTitle: form.remarkTitle.trim(),
        conventionCode: form.conventionCode,
        referenceClause: form.referenceClause.trim(),
        requiredStandard: form.requiredStandard.trim(),
        ncnDescription: form.ncnDescription.trim(),
        objectiveEvidence: form.objectiveEvidence.trim(),
        auditorRemark: form.auditorRemark.trim() || summaryDescription,
        inspectionPort: form.inspectionPort.trim(),
        inspectionDate: form.inspectionDate || form.raisedDate,
        raisedDate: form.raisedDate,
        dueDate: form.dueDate,
        status: form.status,
        description: summaryDescription,
        rootCause: form.rootCause.trim() || form.requiredStandard.trim(),
      };

      if (editingRemark?.id) {
        await apiRequest(`/api/remarks/${editingRemark.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/remarks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Remark kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingRemark ? `Edit Deficiency ${editingRemark.remarkNo}` : 'Raise Vessel Remark / Deficiency'}
      subtitle="Draft rough TR/EN inspection notes and generate audit-grade NCN fields with Gemini"
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Top Vessel & Inspection Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <FieldLabel required>Vessel</FieldLabel>
            <Select
              required
              disabled={Boolean(initialVesselId && !editingRemark)}
              value={form.vesselId}
              onChange={(e) => setForm({ ...form, vesselId: e.target.value })}
            >
              <option value="">Select Vessel...</option>
              {vessels
                .filter((v) => !v.isArchived)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vesselName} (IMO {v.imoNumber})
                  </option>
                ))}
            </Select>
          </div>
          <div>
            <FieldLabel required>Remark No.</FieldLabel>
            <Input
              required
              value={form.remarkNo}
              onChange={(e) => setForm({ ...form, remarkNo: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel>Inspection Port</FieldLabel>
            <Input
              value={form.inspectionPort}
              onChange={(e) => setForm({ ...form, inspectionPort: e.target.value })}
              placeholder="e.g. Tuzla, Istanbul"
            />
          </div>
          <div>
            <FieldLabel>Inspection / Raised Date</FieldLabel>
            <Input
              type="date"
              required
              value={form.inspectionDate}
              onChange={(e) =>
                setForm({
                  ...form,
                  inspectionDate: e.target.value,
                  raisedDate: e.target.value,
                })
              }
            />
          </div>
          <div>
            <FieldLabel required>Due Date</FieldLabel>
            <Input
              type="date"
              required
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
          </div>
        </div>

        {/* Convention Selector + Gemini Quick Notes */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950/50">
          <div>
            <FieldLabel>Convention / Reference Code (Gemini verifies &amp; auto-corrects)</FieldLabel>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {MARITIME_CONVENTIONS.map((conv) => {
                const active = form.conventionCode === conv;
                return (
                  <button
                    key={conv}
                    type="button"
                    onClick={() => setForm({ ...form, conventionCode: conv })}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-600 dark:border-sky-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
                    }`}
                  >
                    {conv}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <FieldLabel>
              Quick Inspection Notes (Türkçe, English veya karışık yazabilirsiniz)
            </FieldLabel>
            <Textarea
              rows={2}
              value={rawNotes}
              onChange={(e) => setRawNotes(e.target.value)}
              placeholder="Örn: Baş tarafta lifeboat release hook bakımı gecikmiş, 5 yıllık sertifika tarih geçmiş, crew logbook eksik..."
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Gemini fills fields 1–6 in audit English and corrects wrong convention/reference clauses.
            </span>
            <Button
              type="button"
              onClick={handleGenerateWithGemini}
              disabled={generating}
              className="bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {generating ? 'Generating with Gemini...' : 'Gemini ile Deficiency Oluştur'}
            </Button>
          </div>

          {aiFeedback && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${
                aiFeedback.corrected
                  ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
              }`}
            >
              {aiFeedback.corrected ? (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              )}
              <div>
                <p className="font-semibold">
                  {aiFeedback.corrected
                    ? `Convention / Reference Auto-Corrected → ${aiFeedback.convention}`
                    : `Structured NCN Generated (${aiFeedback.convention})`}
                </p>
                {aiFeedback.note && <p className="mt-0.5">{aiFeedback.note}</p>}
              </div>
            </div>
          )}
        </div>

        {/* 6 Structured Deficiency Fields + Status */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <FieldLabel>1 - Remark Title</FieldLabel>
            <Input
              value={form.remarkTitle}
              onChange={(e) => setForm({ ...form, remarkTitle: e.target.value })}
              placeholder="Formal deficiency title"
            />
          </div>

          <div>
            <FieldLabel>2 - Reference ({form.conventionCode})</FieldLabel>
            <Input
              value={form.referenceClause}
              onChange={(e) => setForm({ ...form, referenceClause: e.target.value })}
              placeholder="e.g. ISM Code Part A, Section 10.1"
            />
          </div>

          <div>
            <FieldLabel required>Status / Rectification Window</FieldLabel>
            <Select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              {ACTIVE_REMARK_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>
          </div>

          <div className="sm:col-span-2">
            <FieldLabel>3 - Required Standard</FieldLabel>
            <Textarea
              rows={2}
              value={form.requiredStandard}
              onChange={(e) => setForm({ ...form, requiredStandard: e.target.value })}
              placeholder="Applicable regulatory or SMS requirement..."
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel required>4 - Description of NCN</FieldLabel>
            <Textarea
              rows={2}
              required
              value={form.ncnDescription}
              onChange={(e) => setForm({ ...form, ncnDescription: e.target.value })}
              placeholder="Detailed description of the Non-Conformity / Deficiency..."
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel>5 - Objective Evidence</FieldLabel>
            <Textarea
              rows={2}
              value={form.objectiveEvidence}
              onChange={(e) => setForm({ ...form, objectiveEvidence: e.target.value })}
              placeholder="Observed objective evidence, records checked, physical inspection notes..."
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel>6 - Auditor Remark (Printed on Vessel Report)</FieldLabel>
            <Textarea
              rows={2}
              value={form.auditorRemark}
              onChange={(e) => setForm({ ...form, auditorRemark: e.target.value })}
              placeholder="Concise auditor remark for official vessel deficiency report..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : editingRemark ? 'Update Remark' : 'Save Remark'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
