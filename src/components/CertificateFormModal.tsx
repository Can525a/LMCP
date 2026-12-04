import React, { useEffect, useState } from 'react';
import { Button, FieldLabel, Input, Modal, Select, Textarea } from './ui/Primitives';
import { calculateSurveyWindow } from '../lib/surveyWindow';
import { formatDate } from '../lib/utils';
import { apiRequest } from '../lib/api';
import { ClassificationSocietySelect } from './ClassificationSocietySelect';

interface CertificateFormModalProps {
  open: boolean;
  onClose: () => void;
  vessels: any[];
  defaultVesselId?: number;
  editingCert?: any | null;
  onSaved: () => void;
}

const PRESET_CERTIFICATES: Record<string, string[]> = {
  CATEGORY_A_FLAG: [
    'Cargo Ship Safety Construction Certificate',
    'Cargo Ship Safety Equipment Certificate',
    'Cargo Ship Safety Radio Certificate',
    'ISM Safety Management Certificate (SMC)',
    'ISPS International Ship Security Certificate',
    'Maritime Labour Certificate (MLC 2006)',
    'IOPP Certificate (Annex I)',
    'IAPP Certificate (Annex VI)',
    'Ballast Water Management (BWM) Certificate',
    'CLC (Civil Liability Convention) Certificate',
    'WRC (Wreck Removal Convention) Certificate',
    'SEEMP (Ship Energy Efficiency Management Plan)',
  ],
  CATEGORY_B_CLASS: [
    'International Load Line Certificate',
    'Certificate of Classification',
    'Hull Certificate',
    'Machinery Certificate',
    'PSM (Planned Maintenance System)',
    'CAP (Condition Assessment Program)',
  ],
  CATEGORY_C_MANUAL: [
    'Fire Control Plan',
    'SOPEP (Shipboard Oil Pollution Emergency Plan)',
    'SMPEP (Marine Pollution Emergency Plan)',
    'Garbage Management Plan',
    'Ballast Water Management Plan',
    'Training Manual (SOLAS)',
  ],
};

export const CertificateFormModal: React.FC<CertificateFormModalProps> = ({
  open,
  onClose,
  vessels,
  defaultVesselId,
  editingCert,
  onSaved,
}) => {
  const [vesselId, setVesselId] = useState<string>('');
  const [category, setCategory] = useState('CATEGORY_A_FLAG');
  const [certificateName, setCertificateName] = useState('');
  const [certificateNumber, setCertificateNumber] = useState('');
  const [classificationSociety, setClassificationSociety] = useState('ABS');
  const [issuingAuthority, setIssuingAuthority] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [status, setStatus] = useState('Full Term');
  const [surveyType, setSurveyType] = useState('Annual');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingCert) {
      setVesselId(String(editingCert.vesselId));
      setCategory(editingCert.category);
      setCertificateName(editingCert.certificateName);
      setCertificateNumber(editingCert.certificateNumber);
      setClassificationSociety(editingCert.classificationSociety);
      setIssuingAuthority(editingCert.issuingAuthority);
      setIssueDate(editingCert.issueDate);
      setExpiryDate(editingCert.expiryDate);
      setStatus(editingCert.status);
      setSurveyType(editingCert.surveyType);
      setRemarks(editingCert.remarks || '');
    } else {
      const activeList = vessels.filter((v) => !v.isArchived);
      const vid = defaultVesselId || activeList[0]?.id || '';
      const selectedVessel = activeList.find((v) => v.id === Number(vid));
      setVesselId(String(vid));
      setCategory('CATEGORY_A_FLAG');
      setCertificateName(PRESET_CERTIFICATES.CATEGORY_A_FLAG[0]);
      setCertificateNumber('');
      setClassificationSociety(selectedVessel?.classificationSociety || 'ABS');
      setIssuingAuthority(selectedVessel?.classificationSociety || '');
      setIssueDate(new Date().toISOString().slice(0, 10));
      setExpiryDate('');
      setStatus('Full Term');
      setSurveyType('Annual');
      setRemarks('');
    }
  }, [open, editingCert, defaultVesselId, vessels]);

  const previewWindow = calculateSurveyWindow(expiryDate, surveyType);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        vesselId: Number(vesselId),
        category,
        certificateName,
        certificateNumber,
        classificationSociety,
        issuingAuthority,
        issueDate,
        expiryDate,
        status,
        surveyType,
        remarks,
      };
      if (editingCert) {
        await apiRequest(`/api/certificates/${editingCert.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/certificates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save certificate');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingCert ? 'Edit Certificate' : 'Issue / Register Certificate'}
      subtitle="Automatic survey window calculation (-3/+3m Annual, -6/+6m Intermediate)"
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>Vessel</FieldLabel>
            <Select
              value={vesselId}
              onChange={(e) => setVesselId(e.target.value)}
              disabled={Boolean(editingCert)}
              required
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
            <FieldLabel required>Certificate Category</FieldLabel>
            <Select
              value={category}
              onChange={(e) => {
                const nextCat = e.target.value;
                setCategory(nextCat);
                if (!editingCert && PRESET_CERTIFICATES[nextCat]?.[0]) {
                  setCertificateName(PRESET_CERTIFICATES[nextCat][0]);
                }
              }}
            >
              <option value="CATEGORY_A_FLAG">Category A – Flag Certificates</option>
              <option value="CATEGORY_B_CLASS">Category B – Class Statutory Certificates</option>
              <option value="CATEGORY_C_MANUAL">Category C – Manual Plan Approvals</option>
            </Select>
          </div>

          <div className="sm:col-span-2">
            <FieldLabel required>Certificate Name</FieldLabel>
            <Input
              list="cert-name-presets"
              required
              value={certificateName}
              onChange={(e) => setCertificateName(e.target.value)}
              placeholder="Select or enter certificate name..."
            />
            <datalist id="cert-name-presets">
              {(PRESET_CERTIFICATES[category] || []).map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div>
            <FieldLabel required>Certificate Number</FieldLabel>
            <Input
              required
              value={certificateNumber}
              onChange={(e) => setCertificateNumber(e.target.value)}
              placeholder="e.g. ABS-SAFCON-2026-01"
            />
          </div>
          <div>
            <FieldLabel required>Status</FieldLabel>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Full Term">Full Term</option>
              <option value="Short Term">Short Term</option>
              <option value="Interim">Interim</option>
            </Select>
          </div>

          <div>
            <FieldLabel required>Classification Society</FieldLabel>
            <ClassificationSocietySelect
              required
              value={classificationSociety}
              onChange={setClassificationSociety}
            />
          </div>
          <div>
            <FieldLabel required>Issuing Authority</FieldLabel>
            <Input
              required
              value={issuingAuthority}
              onChange={(e) => setIssuingAuthority(e.target.value)}
            />
          </div>

          <div>
            <FieldLabel required>Issue Date</FieldLabel>
            <Input
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel required>Expiry Date</FieldLabel>
            <Input
              type="date"
              required
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
            />
          </div>

          <div>
            <FieldLabel required>Survey Type</FieldLabel>
            <Select value={surveyType} onChange={(e) => setSurveyType(e.target.value)}>
              <option value="Annual">Annual (-3 / +3 Months)</option>
              <option value="Intermediate">Intermediate (-6 / +6 Months at 2.5y)</option>
              <option value="N/A">Not Applicable (N/A)</option>
            </Select>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Auto-Calculated Survey Window
            </p>
            {surveyType === 'N/A' || !expiryDate ? (
              <p className="mt-1 text-xs text-slate-500">N/A — No survey window generated</p>
            ) : (
              <div className="mt-1 space-y-0.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {previewWindow.intermediateDueDate && (
                  <p>Int. Due: {formatDate(previewWindow.intermediateDueDate)}</p>
                )}
                <p>
                  {formatDate(previewWindow.surveyWindowStart)} →{' '}
                  {formatDate(previewWindow.surveyWindowEnd)}
                </p>
              </div>
            )}
          </div>

          <div className="sm:col-span-2">
            <FieldLabel>Remarks</FieldLabel>
            <Textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional endorsement or compliance notes..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : editingCert ? 'Update Certificate' : 'Save Certificate'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
