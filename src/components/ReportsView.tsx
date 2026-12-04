import React, { useState } from 'react';
import { FileDown, Mail, Send, CheckCircle2 } from 'lucide-react';
import { Button, FieldLabel, Input, Panel, Select, Textarea } from './ui/Primitives';
import { apiRequest } from '../lib/api';
import { exportFleetReportPdf, exportVesselProfilePdf } from '../lib/pdfReports';

interface ReportsViewProps {
  vessels: any[];
  certificates: any[];
  surveys: any[];
  dryDocks: any[];
  remarks: any[];
  emails: any[];
  canSendEmail: boolean;
  onRefresh: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  vessels,
  certificates,
  surveys,
  dryDocks,
  remarks,
  emails,
  canSendEmail,
  onRefresh,
}) => {
  const [selectedVesselId, setSelectedVesselId] = useState<string>(
    String(vessels.find((v) => !v.isArchived)?.id || '')
  );
  const [reportType, setReportType] = useState('Certificate Status Report');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [subject, setSubject] = useState('LeadsMar Fleet Compliance — Certificate Status Report');
  const [messageBody, setMessageBody] = useState(
    'Please find attached the latest fleet statutory compliance and expiry window summary generated via LeadsMar Maritime Compliance Platform.'
  );
  const [sending, setSending] = useState(false);
  const [sentNotice, setSentNotice] = useState(false);

  const handleVesselProfilePdf = async () => {
    if (!selectedVesselId) return;
    const fullVessel = await apiRequest(`/api/vessels/${selectedVesselId}`);
    exportVesselProfilePdf(fullVessel, 'full');
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setSentNotice(false);
    try {
      await apiRequest('/api/emails', {
        method: 'POST',
        body: JSON.stringify({
          recipientEmail,
          subject,
          reportType,
          vesselId: selectedVesselId ? Number(selectedVesselId) : null,
          messageBody,
        }),
      });
      setRecipientEmail('');
      setSentNotice(true);
      onRefresh();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* PDF Report Generators */}
        <Panel className="lg:col-span-6 p-6 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Statutory &amp; Fleet PDF Reports
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Generate audit-ready PDF documentation for Flag Administrations, Class Societies, and
              Shipowners.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  1. Vessel Profile Report
                </p>
                <p className="text-xs text-slate-500">
                  Particulars, Category A/B/C certificates, surveys, dry docks, and remarks
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={handleVesselProfilePdf}>
                <FileDown className="h-3.5 w-3.5" />
                PDF
              </Button>
            </div>
            <Select
              value={selectedVesselId}
              onChange={(e) => setSelectedVesselId(e.target.value)}
            >
              {vessels.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vesselName} (IMO {v.imoNumber})
                </option>
              ))}
            </Select>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {[
              {
                title: '2. Certificate Status Report',
                desc: 'All active fleet certificates with survey windows & expiry countdowns',
                action: () =>
                  exportFleetReportPdf('Certificate Status Report', {
                    certificates: certificates.filter((c) => !c.isArchived),
                  }),
              },
              {
                title: '3. Upcoming Survey Report',
                desc: 'Planned, in-progress, and overdue statutory & class survey schedule',
                action: () =>
                  exportFleetReportPdf('Upcoming Survey Report', { surveys }),
              },
              {
                title: '4. Dry Dock Report',
                desc: 'Historical dry dockings and planned shipyard docking schedules',
                action: () =>
                  exportFleetReportPdf('Dry Dock Report', { dryDocks }),
              },
              {
                title: '5. Fleet Compliance Report',
                desc: 'Executive overview across vessels, DOCs, certificates, and open remarks',
                action: () =>
                  exportFleetReportPdf('Fleet Compliance Report', {
                    vessels: vessels.filter((v) => !v.isArchived),
                    remarks,
                  }),
              },
            ].map((item) => (
              <div key={item.title} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500">{item.desc}</p>
                </div>
                <Button size="sm" variant="outline" onClick={item.action}>
                  <FileDown className="h-3.5 w-3.5" />
                  Export PDF
                </Button>
              </div>
            ))}
          </div>
        </Panel>

        {/* Direct Email Dispatch */}
        <Panel className="lg:col-span-6 p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Email Compliance Reports
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Dispatch Certificate, Survey, and Fleet Compliance reports directly to owners,
                masters, or superintendents.
              </p>
            </div>
            <Mail className="h-4 w-4 text-slate-400 shrink-0" />
          </div>

          {sentNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Report email queued and recorded in dispatch audit log.
            </div>
          )}

          {canSendEmail ? (
            <form onSubmit={handleSendEmail} className="space-y-3.5">
              <div>
                <FieldLabel required>Report Type</FieldLabel>
                <Select
                  value={reportType}
                  onChange={(e) => {
                    const val = e.target.value;
                    setReportType(val);
                    setSubject(`LeadsMar Fleet Compliance — ${val}`);
                  }}
                >
                  <option value="Certificate Reports">Certificate Reports</option>
                  <option value="Survey Reports">Survey Reports</option>
                  <option value="Compliance Reports">Compliance Reports</option>
                </Select>
              </div>
              <div>
                <FieldLabel required>Recipient Email</FieldLabel>
                <Input
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="technical@shipowner.com"
                />
              </div>
              <div>
                <FieldLabel required>Subject</FieldLabel>
                <Input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel required>Cover Message</FieldLabel>
                <Textarea
                  rows={3}
                  required
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={sending} className="w-full">
                <Send className="h-4 w-4" />
                {sending ? 'Dispatching...' : 'Send Report via Email'}
              </Button>
            </form>
          ) : (
            <p className="text-xs text-slate-500">
              Only Administrators and Survey Managers can dispatch outbound compliance emails.
            </p>
          )}

          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Recent Email Dispatches
            </h3>
            {emails.length === 0 ? (
              <p className="text-xs text-slate-500">No reports emailed yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto text-xs">
                {emails.map((em) => (
                  <div key={em.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {em.reportType} → {em.recipientEmail}
                      </p>
                      <p className="text-slate-500 truncate">{em.subject}</p>
                    </div>
                    <span className="font-mono text-slate-400 shrink-0">
                      {String(em.sentAt || '').slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
};
