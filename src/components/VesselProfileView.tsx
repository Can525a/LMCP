import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  FileText,
  GripVertical,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Panel, Select, Textarea } from './ui/Primitives';
import { apiRequest } from '../lib/api';
import { formatDate } from '../lib/utils';
import { getExpiryTier, getFlagTheme } from '../lib/surveyWindow';
import { exportVesselProfilePdf } from '../lib/pdfReports';
import { CertificateFormModal } from './CertificateFormModal';
import { DocumentUploadModal, previewOrDownloadDocument } from './DocumentsView';
import { DeficiencyModal } from './DeficiencyModal';
import { DeficiencyPrintModal } from './DeficiencyPrintModal';
import { ClassificationSocietySelect } from './ClassificationSocietySelect';
import { ACTIVE_REMARK_STATUSES } from '../lib/deficiencyConstants';

interface VesselProfileViewProps {
  vesselId: number;
  allVessels: any[];
  companies: any[];
  userRole: string;
  onBack: () => void;
  onFleetRefresh: () => void;
}

const CATEGORIES = [
  { key: 'CATEGORY_A_FLAG', title: 'Category A – Flag Certificates' },
  { key: 'CATEGORY_B_CLASS', title: 'Category B – Class Statutory Certificates' },
  { key: 'CATEGORY_C_MANUAL', title: 'Category C – Manual Plan Approvals' },
];

export const VesselProfileView: React.FC<VesselProfileViewProps> = ({
  vesselId,
  allVessels,
  companies,
  userRole,
  onBack,
  onFleetRefresh,
}) => {
  const [vessel, setVessel] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    'certificates' | 'particulars' | 'surveys' | 'drydock' | 'remarks' | 'documents'
  >('certificates');

  const [certModalOpen, setCertModalOpen] = useState(false);
  const [editingCert, setEditingCert] = useState<any>(null);
  const [draggedCertId, setDraggedCertId] = useState<number | null>(null);
  const [editParticularsOpen, setEditParticularsOpen] = useState(false);
  const [particularsForm, setParticularsForm] = useState<any>(null);
  const [archiveVesselOpen, setArchiveVesselOpen] = useState(false);
  const [archiveReason, setArchiveReason] = useState('');
  const [deleteVesselOpen, setDeleteVesselOpen] = useState(false);
  const [deletingVessel, setDeletingVessel] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [uploadDocOpen, setUploadDocOpen] = useState(false);
  const [uploadCertId, setUploadCertId] = useState<number | undefined>(undefined);
  const [previewDoc, setPreviewDoc] = useState<any>(null);
  const [showArchivedSurveys, setShowArchivedSurveys] = useState(false);
  const [showArchivedRemarks, setShowArchivedRemarks] = useState(false);
  const [closingVesselRemark, setClosingVesselRemark] = useState<any>(null);
  const [remarkCloseForm, setRemarkCloseForm] = useState({
    closureDate: new Date().toISOString().slice(0, 10),
    evidence: '',
    closingComments: '',
  });
  const [closingRemarkSaving, setClosingRemarkSaving] = useState(false);
  const [vesselDeficiencyOpen, setVesselDeficiencyOpen] = useState(false);
  const [editingVesselRemark, setEditingVesselRemark] = useState<any>(null);
  const [vesselDeficiencyPrintOpen, setVesselDeficiencyPrintOpen] = useState(false);

  const isAdmin = userRole === 'Administrator';
  const canManageCerts = userRole === 'Administrator' || userRole === 'Survey Manager';
  const canUploadDocs =
    userRole === 'Administrator' || userRole === 'Survey Manager' || userRole === 'Surveyor';

  const loadVessel = useCallback(async () => {
    setLoading(true);
    try {
      const detail = await apiRequest(`/api/vessels/${vesselId}`);
      setVessel(detail);
    } finally {
      setLoading(false);
    }
  }, [vesselId]);

  useEffect(() => {
    loadVessel();
  }, [loadVessel]);

  useEffect(() => {
    const url = previewDoc?.blobUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [previewDoc]);

  if (loading || !vessel) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back to Fleet
        </Button>
        <div className="h-44 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 animate-pulse" />
      </div>
    );
  }

  const flag = getFlagTheme(vessel.flagState);
  const activeCerts = (vessel.certificates || []).filter((c: any) => !c.isArchived);
  const archivedCerts = (vessel.certificates || []).filter((c: any) => c.isArchived);
  const activeVesselSurveys = (vessel.surveys || []).filter((s: any) => !s.isArchived);
  const archivedVesselSurveys = (vessel.surveys || []).filter((s: any) => s.isArchived);
  const openVesselRemarks = (vessel.remarks || []).filter((r: any) => r.status !== 'Closed');
  const archivedVesselRemarks = (vessel.remarks || []).filter((r: any) => r.status === 'Closed');

  const handleReorderCategory = async (categoryKey: string, nextCategoryList: any[]) => {
    const others = activeCerts.filter((c: any) => c.category !== categoryKey);
    const merged = [...nextCategoryList, ...others];
    setVessel({ ...vessel, certificates: [...merged, ...archivedCerts] });
    try {
      await apiRequest('/api/certificates/reorder', {
        method: 'PUT',
        body: JSON.stringify({ orderedIds: nextCategoryList.map((c) => c.id) }),
      });
    } catch {
      loadVessel();
    }
  };

  const handleDropOnRow = (categoryKey: string, targetId: number) => {
    if (!canManageCerts || draggedCertId === null || draggedCertId === targetId) return;
    const catList = activeCerts.filter((c: any) => c.category === categoryKey);
    const fromIdx = catList.findIndex((c: any) => c.id === draggedCertId);
    const toIdx = catList.findIndex((c: any) => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const reordered = [...catList];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    setDraggedCertId(null);
    handleReorderCategory(categoryKey, reordered);
  };

  const handleStepOrder = (categoryKey: string, certId: number, direction: -1 | 1) => {
    const catList = activeCerts.filter((c: any) => c.category === categoryKey);
    const idx = catList.findIndex((c: any) => c.id === certId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= catList.length) return;
    const reordered = [...catList];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    handleReorderCategory(categoryKey, reordered);
  };

  const handleArchiveCert = async (certId: number, reason: 'Expired' | 'Replaced') => {
    await apiRequest(`/api/certificates/${certId}/archive`, {
      method: 'POST',
      body: JSON.stringify({ archiveReason: reason }),
    });
    loadVessel();
    onFleetRefresh();
  };

  const handleArchiveSurvey = async (survey: any) => {
    await apiRequest(`/api/surveys/${survey.id}/archive`, {
      method: 'POST',
      body: JSON.stringify({
        archiveReason: survey.status === 'Completed' ? 'Completed Survey' : 'Archived',
      }),
    });
    loadVessel();
    onFleetRefresh();
  };

  const handleRestoreSurvey = async (surveyId: number) => {
    await apiRequest(`/api/surveys/${surveyId}/restore`, {
      method: 'POST',
    });
    loadVessel();
    onFleetRefresh();
  };

  const handleCloseVesselRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingVesselRemark) return;
    setClosingRemarkSaving(true);
    try {
      await apiRequest(`/api/remarks/${closingVesselRemark.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: 'Closed',
          closureDate: remarkCloseForm.closureDate,
          evidence: remarkCloseForm.evidence,
          closingComments: remarkCloseForm.closingComments,
        }),
      });
      setClosingVesselRemark(null);
      loadVessel();
      onFleetRefresh();
    } finally {
      setClosingRemarkSaving(false);
    }
  };

  const handleRestoreVesselRemark = async (remarkId: number) => {
    await apiRequest(`/api/remarks/${remarkId}`, {
      method: 'PUT',
      body: JSON.stringify({
        status: 'Open',
        closureDate: null,
        evidence: null,
        closingComments: null,
      }),
    });
    loadVessel();
    onFleetRefresh();
  };

  const handleSaveParticulars = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest(`/api/vessels/${vessel.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        ...particularsForm,
        yearBuilt: Number(particularsForm.yearBuilt),
        gt: Number(particularsForm.gt) || 0,
        nt: Number(particularsForm.nt) || 0,
        dwt: Number(particularsForm.dwt) || 0,
        ownerCompanyId: particularsForm.ownerCompanyId ? Number(particularsForm.ownerCompanyId) : null,
        managerCompanyId: particularsForm.managerCompanyId ? Number(particularsForm.managerCompanyId) : null,
        customParticulars: (particularsForm.customParticulars || []).filter(
          (p: any) => p.key.trim() && p.value.trim()
        ),
      }),
    });
    setEditParticularsOpen(false);
    loadVessel();
    onFleetRefresh();
  };

  const handleArchiveVessel = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest(`/api/vessels/${vessel.id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ reason: archiveReason || 'Archived by Administrator' }),
    });
    setArchiveVesselOpen(false);
    onFleetRefresh();
    onBack();
  };

  const handleDeleteVessel = async () => {
    setDeletingVessel(true);
    setDeleteError(null);
    try {
      await apiRequest(`/api/vessels/${vessel.id}`, {
        method: 'DELETE',
      });
      setDeleteVesselOpen(false);
      onFleetRefresh();
      onBack();
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete vessel');
    } finally {
      setDeletingVessel(false);
    }
  };

  const marineTrafficUrl = `https://www.marinetraffic.com/en/ais/index/search/all?keyword=${encodeURIComponent(
    vessel.imoNumber
  )}`;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back to Fleet Registry
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={marineTrafficUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            VIEW ON MARINETRAFFIC
          </a>

          <Button
            size="sm"
            variant="outline"
            onClick={() => exportVesselProfilePdf(vessel, 'profile')}
          >
            <Printer className="h-3.5 w-3.5" />
            Print Vessel Profile
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => exportVesselProfilePdf(vessel, 'certificates')}
          >
            <Printer className="h-3.5 w-3.5" />
            Print Certificates
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => exportVesselProfilePdf(vessel, 'surveys')}
          >
            <Printer className="h-3.5 w-3.5" />
            Print Surveys
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => exportVesselProfilePdf(vessel, 'full')}
          >
            <Printer className="h-3.5 w-3.5" />
            Print Full Vessel Record
          </Button>
        </div>
      </div>

      {/* Flag-Themed Vessel Profile Header */}
      <Panel className="overflow-hidden">
        <div className="h-2 w-full" style={{ backgroundColor: flag.hex }} />
        <div className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl text-white font-display text-base font-bold shrink-0"
                style={{ backgroundColor: flag.hex }}
              >
                {flag.code}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    {vessel.vesselName}
                  </h1>
                  {vessel.isArchived && (
                    <span className="text-xs font-medium text-red-600 dark:text-red-400">
                      Archived Record
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-mono tabular-nums">IMO {vessel.imoNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">MMSI {vessel.mmsi}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Call Sign {vessel.callSign}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${flag.accentText}`}>
                    {vessel.flagState} ({flag.name} Flag Theme)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{vessel.classificationSociety}</span>
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                {!vessel.isArchived && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setParticularsForm({
                          vesselName: vessel.vesselName,
                          imoNumber: vessel.imoNumber,
                          mmsi: vessel.mmsi,
                          callSign: vessel.callSign,
                          flagState: vessel.flagState,
                          classificationSociety: vessel.classificationSociety,
                          vesselType: vessel.vesselType,
                          yearBuilt: vessel.yearBuilt,
                          shipyard: vessel.shipyard,
                          ownerCompanyId: vessel.ownerCompanyId || '',
                          managerCompanyId: vessel.managerCompanyId || '',
                          loa: vessel.loa || '',
                          breadth: vessel.breadth || '',
                          depth: vessel.depth || '',
                          draft: vessel.draft || '',
                          gt: vessel.gt || 0,
                          nt: vessel.nt || 0,
                          dwt: vessel.dwt || 0,
                          mainEngine: vessel.mainEngine || '',
                          auxiliaryEngines: vessel.auxiliaryEngines || '',
                          propellerType: vessel.propellerType || '',
                          customParticulars: vessel.customParticulars || [],
                        });
                        setEditParticularsOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Vessel
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setArchiveReason('');
                        setArchiveVesselOpen(true);
                      }}
                    >
                      <Archive className="h-3.5 w-3.5 text-slate-500" />
                      Archive Vessel
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteVesselOpen(true);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                  <span className="text-red-600">Delete Vessel</span>
                </Button>
              </div>
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 border-t border-slate-100 pt-4 dark:border-slate-800 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Vessel Type</span>
              <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {vessel.vesselType}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Year Built / Yard</span>
              <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                <span className="font-mono tabular-nums">{vessel.yearBuilt}</span> · {vessel.shipyard}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">GT / DWT</span>
              <p className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {(vessel.gt || 0).toLocaleString()} / {(vessel.dwt || 0).toLocaleString()} t
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">LOA × Breadth</span>
              <p className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {vessel.loa || '—'} × {vessel.breadth || '—'}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Owner Company</span>
              <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 truncate">
                {vessel.ownerCompany?.companyName || '—'}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Manager Company</span>
              <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 truncate">
                {vessel.managerCompany?.companyName || '—'}
              </p>
            </div>
          </div>
        </div>
      </Panel>

      {/* Vessel Profile Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              { id: 'certificates', label: `Certificates (${activeCerts.length})` },
              { id: 'particulars', label: 'Ship Particulars' },
              { id: 'surveys', label: `Surveys (${activeVesselSurveys.length})` },
              { id: 'drydock', label: `Dry Dock (${vessel.dryDocks?.length || 0})` },
              { id: 'remarks', label: `Remarks (${openVesselRemarks.length})` },
              { id: 'documents', label: `Documents (${vessel.documents?.length || 0})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === t.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'certificates' && canManageCerts && (
          <Button
            size="sm"
            onClick={() => {
              setEditingCert(null);
              setCertModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Certificate
          </Button>
        )}
        {activeTab === 'surveys' && (
          <Button
            size="sm"
            variant={showArchivedSurveys ? 'primary' : 'outline'}
            onClick={() => setShowArchivedSurveys((prev) => !prev)}
            aria-expanded={showArchivedSurveys}
          >
            <Archive className="h-3.5 w-3.5" />
            Archive ({archivedVesselSurveys.length})
          </Button>
        )}
        {activeTab === 'remarks' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setVesselDeficiencyPrintOpen(true)}
            >
              <Printer className="h-3.5 w-3.5" />
              Print Deficiencies
            </Button>
            <Button
              size="sm"
              variant={showArchivedRemarks ? 'primary' : 'outline'}
              onClick={() => setShowArchivedRemarks((prev) => !prev)}
              aria-expanded={showArchivedRemarks}
            >
              <Archive className="h-3.5 w-3.5" />
              Archive ({archivedVesselRemarks.length})
            </Button>
            {canUploadDocs && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingVesselRemark(null);
                  setVesselDeficiencyOpen(true);
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Raise Remark / AI
              </Button>
            )}
          </div>
        )}
      </div>

      {/* TAB: CERTIFICATES (Category A, B, C + Drag & Drop Reorder) */}
      {activeTab === 'certificates' && (
        <div className="space-y-6">
          {CATEGORIES.map((cat) => {
            const items = activeCerts.filter((c: any) => c.category === cat.key);
            return (
              <Panel key={cat.key} className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {cat.title}
                  </h2>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {items.length} Active {canManageCerts && items.length > 1 ? '· Drag rows to reorder' : ''}
                  </span>
                </div>

                {items.length === 0 ? (
                  <div className="px-5 py-6 text-xs text-slate-500">
                    No active certificates in this category.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          {canManageCerts && <th className="w-12 px-3 py-2.5">Order</th>}
                          <th className="px-4 py-2.5">Certificate &amp; Number</th>
                          <th className="px-4 py-2.5">Issuer / Class</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Issue / Expiry</th>
                          <th className="px-4 py-2.5">Survey Window</th>
                          <th className="px-4 py-2.5">Compliance</th>
                          <th className="px-4 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {items.map((cert: any, idx: number) => {
                          const tier = getExpiryTier(cert.expiryDate);
                          const certDocs = (vessel.documents || []).filter(
                            (d: any) => d.certificateId === cert.id
                          );
                          return (
                            <tr
                              key={cert.id}
                              draggable={canManageCerts}
                              onDragStart={() => setDraggedCertId(cert.id)}
                              onDragOver={(e) => {
                                if (canManageCerts) e.preventDefault();
                              }}
                              onDrop={() => handleDropOnRow(cat.key, cert.id)}
                              className={`hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors ${
                                draggedCertId === cert.id ? 'opacity-50' : ''
                              }`}
                            >
                              {canManageCerts && (
                                <td className="px-3 py-3 text-slate-400">
                                  <div className="flex items-center gap-1">
                                    <GripVertical className="h-3.5 w-3.5 cursor-grab" />
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleStepOrder(cat.key, cert.id, -1)}
                                      className="p-0.5 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                      aria-label="Move up"
                                    >
                                      <ArrowUp className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === items.length - 1}
                                      onClick={() => handleStepOrder(cat.key, cert.id, 1)}
                                      className="p-0.5 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                      aria-label="Move down"
                                    >
                                      <ArrowDown className="h-3 w-3" />
                                    </button>
                                  </div>
                                </td>
                              )}
                              <td className="px-4 py-3">
                                <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                                  {cert.certificateName}
                                </p>
                                <p className="font-mono text-slate-500 tabular-nums mt-0.5">
                                  {cert.certificateNumber}
                                  {cert.remarks ? ` · ${cert.remarks}` : ''}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                                <div className="font-medium text-slate-800 dark:text-slate-200">
                                  {cert.classificationSociety}
                                </div>
                                <div className="truncate max-w-[160px]">{cert.issuingAuthority}</div>
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                                {cert.status}
                              </td>
                              <td className="px-4 py-3 font-mono tabular-nums">
                                <div className="text-slate-500">{formatDate(cert.issueDate)}</div>
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {formatDate(cert.expiryDate)}
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                <div className="text-slate-500">{cert.surveyType}</div>
                                {cert.surveyWindowStart ? (
                                  <div>
                                    {formatDate(cert.surveyWindowStart)} –{' '}
                                    {formatDate(cert.surveyWindowEnd)}
                                    {cert.intermediateDueDate && (
                                      <span className="block text-[11px] text-slate-500">
                                        Due {formatDate(cert.intermediateDueDate)}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span>N/A</span>
                                )}
                              </td>
                              <td className="px-4 py-3 font-mono tabular-nums font-semibold">
                                <span
                                  className={
                                    tier.days < 0 || tier.days <= 7
                                      ? 'text-red-600 dark:text-red-400'
                                      : tier.days <= 30
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-emerald-700 dark:text-emerald-400'
                                  }
                                >
                                  {tier.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  {certDocs.length > 0 && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={async () => {
                                        const doc = await previewOrDownloadDocument(
                                          certDocs[0].id,
                                          'preview'
                                        );
                                        if (doc) setPreviewDoc(doc);
                                      }}
                                      title="Preview attached document"
                                    >
                                      <Paperclip className="h-3.5 w-3.5 text-sky-600" />
                                      <span className="font-mono">{certDocs.length}</span>
                                    </Button>
                                  )}
                                  {canUploadDocs && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => {
                                        setUploadCertId(cert.id);
                                        setUploadDocOpen(true);
                                      }}
                                      title="Attach file"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canManageCerts && (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => {
                                          setEditingCert(cert);
                                          setCertModalOpen(true);
                                        }}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() =>
                                          handleArchiveCert(
                                            cert.id,
                                            tier.days < 0 ? 'Expired' : 'Replaced'
                                          )
                                        }
                                        title="Archive Certificate"
                                      >
                                        <Archive className="h-3.5 w-3.5 text-slate-500" />
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      {/* TAB: SHIP PARTICULARS */}
      {activeTab === 'particulars' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Panel className="p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Hull Dimensions, Tonnage &amp; Propulsion
            </h3>
            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {[
                ['Length Overall (LOA)', vessel.loa],
                ['Breadth', vessel.breadth],
                ['Depth', vessel.depth],
                ['Summer Draft', vessel.draft],
                ['Gross Tonnage (GT)', vessel.gt?.toLocaleString()],
                ['Net Tonnage (NT)', vessel.nt?.toLocaleString()],
                ['Deadweight (DWT)', `${vessel.dwt?.toLocaleString()} MT`],
                ['Main Engine', vessel.mainEngine],
                ['Auxiliary Engines', vessel.auxiliaryEngines],
                ['Propeller Type', vessel.propellerType],
              ].map(([label, val]) => (
                <div key={String(label)} className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums text-right">
                    {val || '—'}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel className="p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Company DOC Links &amp; Additional Particulars
            </h3>
            <div className="space-y-4 text-sm">
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs text-slate-500">Owner Company</p>
                <p className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                  {vessel.ownerCompany?.companyName || 'Not assigned'}
                </p>
                {vessel.ownerCompany && (
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    DOC {vessel.ownerCompany.docCertificateNumber} · Exp{' '}
                    {formatDate(vessel.ownerCompany.docExpiryDate)}
                  </p>
                )}
              </div>
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs text-slate-500">Manager Company</p>
                <p className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                  {vessel.managerCompany?.companyName || 'Not assigned'}
                </p>
                {vessel.managerCompany && (
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    DOC {vessel.managerCompany.docCertificateNumber} · Exp{' '}
                    {formatDate(vessel.managerCompany.docExpiryDate)}
                  </p>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Custom &amp; Additional Particulars
                </h4>
                {(vessel.customParticulars || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No custom fields defined.</p>
                ) : (
                  <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                    {vessel.customParticulars.map((cp: any, idx: number) => (
                      <div key={idx} className="py-2 flex items-center justify-between text-xs">
                        <dt className="text-slate-500">{cp.key}</dt>
                        <dd className="font-medium text-slate-900 dark:text-slate-100">{cp.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* TAB: SURVEYS */}
      {activeTab === 'surveys' && (
        showArchivedSurveys ? (
          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/60">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Archived Vessel Surveys ({archivedVesselSurveys.length})
              </h3>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowArchivedSurveys(false)}
              >
                Back to Active Surveys
              </Button>
            </div>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">Survey Name &amp; Scope</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Archive Reason</th>
                  {canUploadDocs && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {archivedVesselSurveys.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No archived surveys for this vessel.
                    </td>
                  </tr>
                ) : (
                  archivedVesselSurveys.map((s: any) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{s.surveyName}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{s.scopeOfSurvey}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {formatDate(s.surveyStartDate)} – {formatDate(s.surveyEndDate)}
                      </td>
                      <td className="px-4 py-3 text-xs">{s.surveyLocation}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {s.archiveReason || 'Archived'}
                      </td>
                      {canUploadDocs && (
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
        ) : (
          <Panel className="overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">Survey Name &amp; Scope</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Surveyor / Class</th>
                  <th className="px-4 py-3">Status</th>
                  {canUploadDocs && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeVesselSurveys.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                      No active surveys logged for this vessel.
                    </td>
                  </tr>
                ) : (
                  activeVesselSurveys.map((s: any) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{s.surveyName}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{s.scopeOfSurvey}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {formatDate(s.surveyStartDate)} – {formatDate(s.surveyEndDate)}
                      </td>
                      <td className="px-4 py-3 text-xs">{s.surveyLocation}</td>
                      <td className="px-4 py-3 text-xs">
                        {s.surveyorName} · {s.classificationSociety}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">{s.status}</td>
                      {canUploadDocs && (
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleArchiveSurvey(s)}
                            title="Archive Survey"
                          >
                            <Archive className="h-3.5 w-3.5 text-slate-500" />
                            Archive
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Panel>
        )
      )}

      {/* TAB: DRY DOCK */}
      {activeTab === 'drydock' && (
        <Panel className="overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Shipyard &amp; Location</th>
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3">Scope &amp; Surveys</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(vessel.dryDocks || []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                    No dry dock history or planned dockings recorded.
                  </td>
                </tr>
              ) : (
                vessel.dryDocks.map((d: any) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 text-xs font-semibold">{d.recordType}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{d.shipyard}</p>
                      <p className="text-xs text-slate-500">{d.location}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {formatDate(d.startDate)} – {formatDate(d.endDate)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      <p>{d.scope}</p>
                      {d.remarks && <p className="mt-1 text-slate-500">{d.remarks}</p>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Panel>
      )}

      {/* TAB: REMARKS */}
      {activeTab === 'remarks' && (
        showArchivedRemarks ? (
          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/60">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Archived / Closed Vessel Remarks ({archivedVesselRemarks.length})
              </h3>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowArchivedRemarks(false)}
              >
                Back to Open Remarks
              </Button>
            </div>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">Remark No.</th>
                  <th className="px-4 py-3">Description &amp; Root Cause</th>
                  <th className="px-4 py-3">Closure Date</th>
                  <th className="px-4 py-3">Evidence &amp; Closing Comments</th>
                  {canUploadDocs && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {archivedVesselRemarks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No closed remarks archived for this vessel yet.
                    </td>
                  </tr>
                ) : (
                  archivedVesselRemarks.map((r: any) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold">{r.remarkNo}</td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{r.description}</p>
                        <p className="mt-0.5 text-slate-500">Root Cause: {r.rootCause}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {formatDate(r.closureDate)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {r.evidence || '—'}
                        </p>
                        <p className="text-slate-500">{r.closingComments || '—'}</p>
                      </td>
                      {canUploadDocs && (
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRestoreVesselRemark(r.id)}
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
        ) : (
          <Panel className="overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">Remark No.</th>
                  <th className="px-4 py-3">Description &amp; Root Cause</th>
                  <th className="px-4 py-3">Raised / Due</th>
                  <th className="px-4 py-3">Status</th>
                  {canUploadDocs && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {openVesselRemarks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No open remarks for this vessel.
                    </td>
                  </tr>
                ) : (
                  openVesselRemarks.map((r: any) => (
                    <tr key={r.id} className="align-top">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        <div>{r.remarkNo}</div>
                        <span className="inline-block mt-1 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-sky-700">
                          {r.conventionCode || 'ISM'}
                        </span>
                        {r.referenceClause && (
                          <div className="mt-1 text-[11px] font-normal text-slate-500 max-w-[160px]">
                            {r.referenceClause}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs space-y-1 max-w-md">
                        {r.remarkTitle && (
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {r.remarkTitle}
                          </p>
                        )}
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {r.auditorRemark || r.ncnDescription || r.description}
                        </p>
                        {r.objectiveEvidence && (
                          <p className="text-slate-500">Evidence: {r.objectiveEvidence}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap">
                        <div>{formatDate(r.inspectionDate || r.raisedDate)}</div>
                        {r.inspectionPort && (
                          <div className="text-[11px] text-slate-500">{r.inspectionPort}</div>
                        )}
                        <div className="text-red-600 dark:text-red-400">
                          Due {formatDate(r.dueDate)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {canUploadDocs ? (
                          <select
                            value={r.status}
                            onChange={async (e) => {
                              await apiRequest(`/api/remarks/${r.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ status: e.target.value }),
                              });
                              loadVessel();
                              onFleetRefresh();
                            }}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            {ACTIVE_REMARK_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-red-600">{r.status}</span>
                        )}
                      </td>
                      {canUploadDocs && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingVesselRemark(r);
                                setVesselDeficiencyOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRemarkCloseForm({
                                  closureDate: new Date().toISOString().slice(0, 10),
                                  evidence: '',
                                  closingComments: '',
                                });
                                setClosingVesselRemark(r);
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
          </Panel>
        )
      )}

      {/* TAB: DOCUMENTS */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          {canUploadDocs && (
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={() => {
                  setUploadCertId(undefined);
                  setUploadDocOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Upload Vessel Document
              </Button>
            </div>
          )}
          <Panel className="overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Uploaded By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(vessel.documents || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                      No documents uploaded for this vessel yet.
                    </td>
                  </tr>
                ) : (
                  vessel.documents.map((doc: any) => (
                    <tr key={doc.id}>
                      <td className="px-4 py-3 flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                        <FileText className="h-4 w-4 text-slate-400" />
                        {doc.fileName}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{doc.fileType}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{doc.uploadedBy}</td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            const full = await previewOrDownloadDocument(doc.id, 'preview');
                            if (full) setPreviewDoc(full);
                          }}
                        >
                          Preview
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => previewOrDownloadDocument(doc.id, 'download')}
                        >
                          Download
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Panel>
        </div>
      )}

      {/* Modals */}
      <CertificateFormModal
        open={certModalOpen}
        onClose={() => setCertModalOpen(false)}
        vessels={allVessels}
        defaultVesselId={vessel.id}
        editingCert={editingCert}
        onSaved={() => {
          loadVessel();
          onFleetRefresh();
        }}
      />

      <DocumentUploadModal
        open={uploadDocOpen}
        onClose={() => setUploadDocOpen(false)}
        vessels={allVessels}
        defaultVesselId={vessel.id}
        defaultCertificateId={uploadCertId}
        onUploaded={loadVessel}
      />

      <Modal
        open={Boolean(closingVesselRemark)}
        onClose={() => setClosingVesselRemark(null)}
        title={`Close & Archive Remark ${closingVesselRemark?.remarkNo || ''}`}
        subtitle="Closing this remark automatically moves it to the Remark Archive"
      >
        <form onSubmit={handleCloseVesselRemark} className="space-y-4">
          <div>
            <FieldLabel required>Closure Date</FieldLabel>
            <Input
              type="date"
              required
              value={remarkCloseForm.closureDate}
              onChange={(e) =>
                setRemarkCloseForm({ ...remarkCloseForm, closureDate: e.target.value })
              }
            />
          </div>
          <div>
            <FieldLabel required>Objective Evidence Reference</FieldLabel>
            <Input
              required
              value={remarkCloseForm.evidence}
              onChange={(e) =>
                setRemarkCloseForm({ ...remarkCloseForm, evidence: e.target.value })
              }
              placeholder="e.g. Surveyor Endorsement / Photo Report / Invoice No."
            />
          </div>
          <div>
            <FieldLabel required>Closing Comments</FieldLabel>
            <Textarea
              rows={3}
              required
              value={remarkCloseForm.closingComments}
              onChange={(e) =>
                setRemarkCloseForm({ ...remarkCloseForm, closingComments: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setClosingVesselRemark(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={closingRemarkSaving}>
              {closingRemarkSaving ? 'Archiving...' : 'Close & Move to Archive'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.fileName || 'Document Preview'}
        subtitle={`${previewDoc?.fileType || ''} · Uploaded by ${previewDoc?.uploadedBy || ''}`}
        maxWidth="max-w-4xl"
      >
        {previewDoc && (
          <div className="space-y-4">
            {previewDoc.fileType === 'PDF' ? (
              <iframe
                src={previewDoc.blobUrl}
                title={previewDoc.fileName}
                className="w-full h-[540px] rounded-lg border border-slate-200 dark:border-slate-800"
              />
            ) : previewDoc.fileType === 'JPG' || previewDoc.fileType === 'PNG' ? (
              <img
                src={previewDoc.blobUrl}
                alt={previewDoc.fileName}
                className="max-h-[540px] mx-auto rounded-lg"
              />
            ) : (
              <div className="p-8 text-center text-sm text-slate-600 dark:text-slate-400">
                Inline browser preview is available for PDF, JPG, and PNG files. Use Download below
                to open this {previewDoc.fileType} file.
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={() => previewOrDownloadDocument(previewDoc.id, 'download')}>
                Download File
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={editParticularsOpen}
        onClose={() => setEditParticularsOpen(false)}
        title="Edit Vessel Particulars &amp; Flag Theme"
        maxWidth="max-w-3xl"
      >
        {particularsForm && (
          <form onSubmit={handleSaveParticulars} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <FieldLabel required>Vessel Name</FieldLabel>
                <Input
                  required
                  value={particularsForm.vesselName}
                  onChange={(e) =>
                    setParticularsForm({ ...particularsForm, vesselName: e.target.value })
                  }
                />
              </div>
              <div>
                <FieldLabel required>Flag State (Updates Theme)</FieldLabel>
                <Select
                  value={particularsForm.flagState}
                  onChange={(e) =>
                    setParticularsForm({ ...particularsForm, flagState: e.target.value })
                  }
                >
                  {[
                    'Turkey',
                    'Panama',
                    'Marshall Islands',
                    'Liberia',
                    'Singapore',
                    'Bahamas',
                    'Malta',
                    'Hong Kong',
                    'Cyprus',
                    'Greece',
                  ].map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel>LOA</FieldLabel>
                <Input
                  value={particularsForm.loa}
                  onChange={(e) => setParticularsForm({ ...particularsForm, loa: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel>Breadth</FieldLabel>
                <Input
                  value={particularsForm.breadth}
                  onChange={(e) =>
                    setParticularsForm({ ...particularsForm, breadth: e.target.value })
                  }
                />
              </div>
              <div>
                <FieldLabel>Draft</FieldLabel>
                <Input
                  value={particularsForm.draft}
                  onChange={(e) =>
                    setParticularsForm({ ...particularsForm, draft: e.target.value })
                  }
                />
              </div>
              <div>
                <FieldLabel>GT</FieldLabel>
                <Input
                  type="number"
                  value={particularsForm.gt}
                  onChange={(e) => setParticularsForm({ ...particularsForm, gt: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel>NT</FieldLabel>
                <Input
                  type="number"
                  value={particularsForm.nt}
                  onChange={(e) => setParticularsForm({ ...particularsForm, nt: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel>DWT</FieldLabel>
                <Input
                  type="number"
                  value={particularsForm.dwt}
                  onChange={(e) => setParticularsForm({ ...particularsForm, dwt: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel>Owner Company</FieldLabel>
                <Select
                  value={particularsForm.ownerCompanyId}
                  onChange={(e) =>
                    setParticularsForm({ ...particularsForm, ownerCompanyId: e.target.value })
                  }
                >
                  <option value="">—</option>
                  {companies
                    .filter((c) => c.companyType === 'Owner')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <FieldLabel>Manager Company</FieldLabel>
                <Select
                  value={particularsForm.managerCompanyId}
                  onChange={(e) =>
                    setParticularsForm({ ...particularsForm, managerCompanyId: e.target.value })
                  }
                >
                  <option value="">—</option>
                  {companies
                    .filter((c) => c.companyType === 'Manager')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <FieldLabel>Class Society</FieldLabel>
                <ClassificationSocietySelect
                  value={particularsForm.classificationSociety}
                  onChange={(val) =>
                    setParticularsForm({
                      ...particularsForm,
                      classificationSociety: val,
                    })
                  }
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold">Custom Fields</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setParticularsForm({
                      ...particularsForm,
                      customParticulars: [
                        ...(particularsForm.customParticulars || []),
                        { key: '', value: '' },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Field
                </Button>
              </div>
              {(particularsForm.customParticulars || []).map((cp: any, i: number) => (
                <div key={i} className="flex items-center gap-2 mb-2">
                  <Input
                    value={cp.key}
                    placeholder="Field Name"
                    onChange={(e) => {
                      const next = [...particularsForm.customParticulars];
                      next[i] = { ...next[i], key: e.target.value };
                      setParticularsForm({ ...particularsForm, customParticulars: next });
                    }}
                  />
                  <Input
                    value={cp.value}
                    placeholder="Value"
                    onChange={(e) => {
                      const next = [...particularsForm.customParticulars];
                      next[i] = { ...next[i], value: e.target.value };
                      setParticularsForm({ ...particularsForm, customParticulars: next });
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setParticularsForm({
                        ...particularsForm,
                        customParticulars: particularsForm.customParticulars.filter(
                          (_: any, idx: number) => idx !== i
                        ),
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-600" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setEditParticularsOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={archiveVesselOpen}
        onClose={() => setArchiveVesselOpen(false)}
        title="Archive Vessel Record"
        subtitle="Vessels are archived for statutory retention and never permanently deleted."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleArchiveVessel} className="space-y-4">
          <div>
            <FieldLabel required>Archive Reason</FieldLabel>
            <Input
              required
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder="e.g. Sold to new owners / Change of management"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setArchiveVesselOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Archive Vessel
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deleteVesselOpen}
        onClose={() => setDeleteVesselOpen(false)}
        title="Delete Vessel"
        subtitle={`${vessel.vesselName} (IMO ${vessel.imoNumber})`}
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
            <strong className="text-slate-900 dark:text-slate-100">{vessel.vesselName}</strong>?
            All linked certificates, surveys, dry docks, remarks, and documents will also be
            removed.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setDeleteVesselOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" disabled={deletingVessel} onClick={handleDeleteVessel}>
              <Trash2 className="h-3.5 w-3.5" />
              {deletingVessel ? 'Deleting...' : 'Delete Vessel'}
            </Button>
          </div>
        </div>
      </Modal>

      <DeficiencyModal
        open={vesselDeficiencyOpen}
        onClose={() => {
          setVesselDeficiencyOpen(false);
          setEditingVesselRemark(null);
        }}
        vessels={allVessels.length > 0 ? allVessels : [vessel]}
        initialVesselId={vessel.id}
        editingRemark={editingVesselRemark}
        suggestedRemarkNo={`RMK-${new Date().getUTCFullYear()}-${String(
          (vessel.remarks?.length || 0) + 1
        ).padStart(3, '0')}`}
        onSaved={() => {
          loadVessel();
          onFleetRefresh();
        }}
      />

      <DeficiencyPrintModal
        open={vesselDeficiencyPrintOpen}
        onClose={() => setVesselDeficiencyPrintOpen(false)}
        vessel={vessel}
        remarks={vessel.remarks || []}
      />
    </div>
  );
};
