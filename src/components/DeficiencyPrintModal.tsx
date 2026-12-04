import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import { Button, FieldLabel, Input, Select } from './ui/Primitives';
import { formatDate } from '../lib/utils';
import { exportVesselDeficienciesPdf } from '../lib/pdfReports';

interface DeficiencyPrintModalProps {
  open: boolean;
  onClose: () => void;
  vessel: {
    id?: number;
    vesselName: string;
    imoNumber?: string;
    callSign?: string;
    managerCompanyName?: string;
    managerCompany?: { companyName?: string } | null;
    gt?: number | string | null;
    nt?: number | string | null;
    flagState?: string;
    classificationSociety?: string;
  } | null;
  remarks: any[];
}

export const DeficiencyPrintModal: React.FC<DeficiencyPrintModalProps> = ({
  open,
  onClose,
  vessel,
  remarks,
}) => {
  const [scope, setScope] = useState<'active' | 'all'>('active');
  const [inspectionPort, setInspectionPort] = useState('');
  const [inspectionDate, setInspectionDate] = useState('');

  useEffect(() => {
    if (!open) return;
    const withPort = remarks.find((r) => r.inspectionPort && r.inspectionPort.trim());
    const withDate = remarks.find((r) => r.inspectionDate && r.inspectionDate.trim());
    setInspectionPort(withPort?.inspectionPort || '');
    setInspectionDate(
      withDate?.inspectionDate ||
        remarks[0]?.raisedDate ||
        new Date().toISOString().slice(0, 10)
    );
  }, [open, remarks]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-deficiency-sheet');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  if (!open || !vessel) return null;

  const filteredRemarks =
    scope === 'active' ? remarks.filter((r) => r.status !== 'Closed') : remarks;

  const managerName =
    vessel.managerCompany?.companyName || vessel.managerCompanyName || '—';

  const handlePrint = () => {
    document.body.classList.add('printing-deficiency-sheet');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.classList.remove('printing-deficiency-sheet');
      }, 500);
    }, 50);
  };

  const handleDownloadPdf = () => {
    exportVesselDeficienciesPdf(
      {
        vesselName: vessel.vesselName,
        imoNumber: vessel.imoNumber,
        callSign: vessel.callSign,
        managerCompanyName: managerName,
        gt: vessel.gt,
        nt: vessel.nt,
        flagState: vessel.flagState,
        classificationSociety: vessel.classificationSociety,
      },
      filteredRemarks,
      { inspectionPort, inspectionDate }
    );
  };

  return createPortal(
    <div
      className="deficiency-print-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Vessel Deficiency Inspection Report"
    >
      <div className="relative w-full max-w-4xl rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900 my-auto">
        {/* Modal Header (Hidden on Print) */}
        <div className="deficiency-print-modal-chrome flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Vessel Inspection &amp; Deficiency Report
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Print-ready vessel particulars header and remark summary table
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Report Controls (Hidden on Print) */}
        <div className="deficiency-print-modal-chrome border-b border-slate-200 bg-slate-50 px-6 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div>
            <FieldLabel>Inspection Port</FieldLabel>
            <Input
              value={inspectionPort}
              onChange={(e) => setInspectionPort(e.target.value)}
              placeholder="e.g. Tuzla, Istanbul"
            />
          </div>
          <div>
            <FieldLabel>Inspection Date</FieldLabel>
            <Input
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Remarks Included</FieldLabel>
            <Select
              value={scope}
              onChange={(e) => setScope(e.target.value as 'active' | 'all')}
            >
              <option value="active">
                Active / Open Remarks ({remarks.filter((r) => r.status !== 'Closed').length})
              </option>
              <option value="all">All Remarks incl. Closed ({remarks.length})</option>
            </Select>
          </div>
        </div>

        {/* Printable Sheet */}
        <div className="deficiency-print-sheet p-6 sm:p-8 max-h-[68vh] overflow-y-auto bg-white text-slate-900">
          <div className="border-b-2 border-slate-900 pb-3 mb-5 flex items-end justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-widest uppercase text-slate-500">
                LeadsMar Marine Consultancy Services
              </p>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                INSPECTION DEFICIENCY / REMARK REPORT
              </h2>
            </div>
            <div className="text-right text-xs text-slate-600 font-mono">
              {inspectionPort || '—'} · {inspectionDate ? formatDate(inspectionDate) : '—'}
            </div>
          </div>

          {/* Vessel Main Information Table */}
          <table className="w-full border-collapse border border-slate-300 text-xs mb-6">
            <tbody>
              <tr>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-semibold w-[18%]">
                  Vessel Name
                </th>
                <td className="border border-slate-300 px-3 py-2 font-semibold w-[32%]">
                  {vessel.vesselName}
                </td>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-semibold w-[20%]">
                  IMO Number
                </th>
                <td className="border border-slate-300 px-3 py-2 font-mono w-[30%]">
                  {vessel.imoNumber || '—'}
                </td>
              </tr>
              <tr>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-semibold">
                  Call Sign
                </th>
                <td className="border border-slate-300 px-3 py-2 font-mono">
                  {vessel.callSign || '—'}
                </td>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-semibold">
                  Manager Company
                </th>
                <td className="border border-slate-300 px-3 py-2">{managerName}</td>
              </tr>
              <tr>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-semibold">
                  GRT / NT
                </th>
                <td className="border border-slate-300 px-3 py-2 font-mono">
                  GRT: {vessel.gt ?? '—'} / NT: {vessel.nt ?? '—'}
                </td>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-semibold">
                  Inspection Port &amp; Date
                </th>
                <td className="border border-slate-300 px-3 py-2">
                  {inspectionPort || '—'} · {inspectionDate ? formatDate(inspectionDate) : '—'}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Remarks / Deficiencies 3-Field Table */}
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="border border-slate-700 px-3 py-2 text-left w-[12%]">No.</th>
                <th className="border border-slate-700 px-3 py-2 text-left w-[48%]">
                  1 - Auditor Remark
                </th>
                <th className="border border-slate-700 px-3 py-2 text-left w-[22%]">
                  2 - Reference
                </th>
                <th className="border border-slate-700 px-3 py-2 text-left w-[18%]">
                  3 - Status
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRemarks.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="border border-slate-300 px-3 py-8 text-center text-slate-500"
                  >
                    No remarks recorded for this selection.
                  </td>
                </tr>
              ) : (
                filteredRemarks.map((r, idx) => (
                  <tr key={r.id || idx} className="align-top">
                    <td className="border border-slate-300 px-3 py-2.5 font-mono font-semibold">
                      <div>#{idx + 1}</div>
                      {r.remarkNo && (
                        <div className="text-[11px] font-normal text-slate-500">{r.remarkNo}</div>
                      )}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 leading-relaxed">
                      {r.auditorRemark || r.ncnDescription || r.description || '—'}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5">
                      <div className="font-semibold text-slate-900">{r.conventionCode || 'ISM'}</div>
                      {r.referenceClause && (
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {r.referenceClause}
                        </div>
                      )}
                    </td>
                    <td className="border border-slate-300 px-3 py-2.5 font-semibold uppercase">
                      {r.status || 'Open'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Actions (Hidden on Print) */}
        <div className="deficiency-print-modal-chrome flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button type="button" variant="outline" onClick={handleDownloadPdf}>
            <FileDown className="h-4 w-4" />
            Download PDF
          </Button>
          <Button type="button" onClick={handlePrint}>
            <Printer className="h-4 w-4" />
            Print Report
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};
