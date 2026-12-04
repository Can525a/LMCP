import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDate } from './utils';
import { getExpiryTier } from './surveyWindow';

function addHeader(doc: jsPDF, title: string, subtitle: string) {
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('LEADSMAR MARITIME COMPLIANCE PLATFORM', 14, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${title}  ·  ${subtitle}`, 14, 18);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.text(`Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, 14, 33);
}

export function exportVesselProfilePdf(vessel: any, mode: 'profile' | 'certificates' | 'surveys' | 'full') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const titleMap = {
    profile: 'Vessel Profile Report',
    certificates: 'Vessel Certificate Status Report',
    surveys: 'Vessel Survey Schedule Report',
    full: 'Full Vessel Compliance Record',
  };
  addHeader(doc, titleMap[mode], `${vessel.vesselName} (IMO ${vessel.imoNumber})`);

  let y = 40;

  if (mode === 'profile' || mode === 'full') {
    autoTable(doc, {
      startY: y,
      head: [['Vessel Particulars', 'Value', 'Technical Dimensions', 'Value']],
      body: [
        ['Vessel Name', vessel.vesselName, 'LOA / Breadth', `${vessel.loa || '—'} / ${vessel.breadth || '—'}`],
        ['IMO / MMSI', `${vessel.imoNumber} / ${vessel.mmsi}`, 'Depth / Draft', `${vessel.depth || '—'} / ${vessel.draft || '—'}`],
        ['Call Sign / Flag', `${vessel.callSign} / ${vessel.flagState}`, 'GT / NT / DWT', `${vessel.gt || 0} / ${vessel.nt || 0} / ${vessel.dwt || 0}`],
        ['Class Society', vessel.classificationSociety, 'Main Engine', vessel.mainEngine || '—'],
        ['Type / Year Built', `${vessel.vesselType} (${vessel.yearBuilt})`, 'Aux Engines', vessel.auxiliaryEngines || '—'],
        ['Shipyard', vessel.shipyard, 'Propeller Type', vessel.propellerType || '—'],
        ['Owner Company', vessel.ownerCompany?.companyName || '—', 'Owner DOC', vessel.ownerCompany?.docCertificateNumber || '—'],
        ['Manager Company', vessel.managerCompany?.companyName || '—', 'Manager DOC', vessel.managerCompany?.docCertificateNumber || '—'],
      ],
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [30, 41, 59] },
    });
    y = (doc as any).lastAutoTable.finalY + 8;

    if (Array.isArray(vessel.customParticulars) && vessel.customParticulars.length > 0) {
      autoTable(doc, {
        startY: y,
        head: [['Additional Particular', 'Specification']],
        body: vessel.customParticulars.map((p: any) => [p.key, p.value]),
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [51, 65, 85] },
      });
      y = (doc as any).lastAutoTable.finalY + 8;
    }
  }

  if (mode === 'certificates' || mode === 'full') {
    const activeCerts = (vessel.certificates || []).filter((c: any) => !c.isArchived);
    autoTable(doc, {
      startY: y,
      head: [['Cat', 'Certificate Name', 'Number', 'Status', 'Issue', 'Expiry', 'Survey Window']],
      body: activeCerts.map((c: any) => [
        c.category === 'CATEGORY_A_FLAG' ? 'A (Flag)' : c.category === 'CATEGORY_B_CLASS' ? 'B (Class)' : 'C (Plan)',
        c.certificateName,
        c.certificateNumber,
        c.status,
        formatDate(c.issueDate),
        formatDate(c.expiryDate),
        c.surveyWindowStart ? `${formatDate(c.surveyWindowStart)} – ${formatDate(c.surveyWindowEnd)}` : 'N/A',
      ]),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [15, 23, 42] },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  if (mode === 'surveys' || mode === 'full') {
    autoTable(doc, {
      startY: y,
      head: [['Survey Name', 'Class', 'Location', 'Start', 'End', 'Surveyor', 'Status']],
      body: (vessel.surveys || []).map((s: any) => [
        s.surveyName,
        s.classificationSociety,
        s.surveyLocation,
        formatDate(s.surveyStartDate),
        formatDate(s.surveyEndDate),
        s.surveyorName,
        s.status,
      ]),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [30, 58, 138] },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  if (mode === 'full') {
    if ((vessel.dryDocks || []).length > 0) {
      autoTable(doc, {
        startY: y,
        head: [['Dry Dock Type', 'Shipyard', 'Location', 'Start', 'End', 'Scope']],
        body: vessel.dryDocks.map((d: any) => [
          d.recordType,
          d.shipyard,
          d.location || '—',
          formatDate(d.startDate),
          formatDate(d.endDate),
          d.scope,
        ]),
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [51, 65, 85] },
      });
      y = (doc as any).lastAutoTable.finalY + 8;
    }

    if ((vessel.remarks || []).length > 0) {
      autoTable(doc, {
        startY: y,
        head: [['Remark No', 'Reference', 'Status', 'Auditor Remark']],
        body: vessel.remarks.map((r: any) => [
          r.remarkNo,
          [r.conventionCode, r.referenceClause].filter(Boolean).join(' — ') || '—',
          r.status,
          r.auditorRemark || r.ncnDescription || r.description,
        ]),
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [127, 29, 29] },
      });
    }
  }

  doc.save(`${vessel.vesselName.replace(/[^a-z0-9]/gi, '_')}_${mode}.pdf`);
}

export function exportVesselDeficienciesPdf(
  vesselInfo: {
    vesselName: string;
    imoNumber?: string;
    callSign?: string;
    managerCompanyName?: string;
    gt?: number | string | null;
    nt?: number | string | null;
    flagState?: string;
    classificationSociety?: string;
  },
  remarksList: any[],
  inspectionMeta: {
    inspectionPort?: string;
    inspectionDate?: string;
  }
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const portText = inspectionMeta.inspectionPort?.trim() || '—';
  const dateText = inspectionMeta.inspectionDate?.trim()
    ? formatDate(inspectionMeta.inspectionDate.trim())
    : '—';

  addHeader(
    doc,
    'INSPECTION DEFICIENCY / REMARK REPORT',
    `${vesselInfo.vesselName} (IMO ${vesselInfo.imoNumber || '—'})`
  );

  autoTable(doc, {
    startY: 38,
    head: [['Vessel Particulars', 'Details', 'Technical & Inspection Info', 'Details']],
    body: [
      [
        'Vessel Name',
        vesselInfo.vesselName || '—',
        'IMO Number',
        vesselInfo.imoNumber || '—',
      ],
      [
        'Call Sign',
        vesselInfo.callSign || '—',
        'Manager Company',
        vesselInfo.managerCompanyName || '—',
      ],
      [
        'GRT / NT',
        `GRT: ${vesselInfo.gt ?? '—'}  /  NT: ${vesselInfo.nt ?? '—'}`,
        'Inspection Port & Date',
        `${portText}  ·  ${dateText}`,
      ],
      [
        'Flag State',
        vesselInfo.flagState || '—',
        'Class Society',
        vesselInfo.classificationSociety || '—',
      ],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 34 },
      1: { cellWidth: 57 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 40 },
      3: { cellWidth: 51 },
    },
  });

  const tableStartY = (doc as any).lastAutoTable.finalY + 8;

  autoTable(doc, {
    startY: tableStartY,
    head: [['No.', '1 - Auditor Remark', '2 - Reference', '3 - Status']],
    body:
      remarksList.length === 0
        ? [['—', 'No remarks / deficiencies recorded for this selection.', '—', '—']]
        : remarksList.map((r, idx) => [
            `${idx + 1}\n${r.remarkNo || ''}`.trim(),
            r.auditorRemark || r.ncnDescription || r.description || '—',
            [r.conventionCode, r.referenceClause].filter(Boolean).join('\n') || '—',
            (r.status || 'Open').toUpperCase(),
          ]),
    styles: { fontSize: 8.5, cellPadding: 3, valign: 'top' },
    headStyles: { fillColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold' },
      1: { cellWidth: 88 },
      2: { cellWidth: 42 },
      3: { cellWidth: 30, fontStyle: 'bold' },
    },
  });

  const safeName = (vesselInfo.vesselName || 'vessel').replace(/[^a-z0-9]/gi, '_');
  doc.save(`${safeName}_Deficiency_Report.pdf`);
}

export function exportFleetReportPdf(
  reportType:
    | 'Certificate Status Report'
    | 'Upcoming Survey Report'
    | 'Dry Dock Report'
    | 'Fleet Compliance Report',
  payload: {
    vessels?: any[];
    certificates?: any[];
    surveys?: any[];
    dryDocks?: any[];
    remarks?: any[];
  }
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 297, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('LEADSMAR MARITIME COMPLIANCE PLATFORM', 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${reportType}  ·  Generated ${new Date().toISOString().slice(0, 10)}`, 14, 17);

  let y = 30;

  if (reportType === 'Certificate Status Report' && payload.certificates) {
    autoTable(doc, {
      startY: y,
      head: [['Vessel', 'Category', 'Certificate Name', 'Number', 'Status', 'Expiry', 'Window Start – End', 'Compliance']],
      body: payload.certificates.map((c) => {
        const tier = getExpiryTier(c.expiryDate);
        return [
          c.vesselName,
          c.category === 'CATEGORY_A_FLAG' ? 'Flag (A)' : c.category === 'CATEGORY_B_CLASS' ? 'Class (B)' : 'Plan (C)',
          c.certificateName,
          c.certificateNumber,
          c.status,
          formatDate(c.expiryDate),
          c.surveyWindowStart ? `${formatDate(c.surveyWindowStart)} – ${formatDate(c.surveyWindowEnd)}` : 'N/A',
          tier.label,
        ];
      }),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [15, 23, 42] },
    });
  } else if (reportType === 'Upcoming Survey Report' && payload.surveys) {
    autoTable(doc, {
      startY: y,
      head: [['Vessel', 'Survey Name', 'Class', 'Location', 'Start Date', 'End Date', 'Surveyor', 'Status']],
      body: payload.surveys.map((s) => [
        s.vesselName,
        s.surveyName,
        s.classificationSociety,
        s.surveyLocation,
        formatDate(s.surveyStartDate),
        formatDate(s.surveyEndDate),
        s.surveyorName,
        s.status,
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [30, 58, 138] },
    });
  } else if (reportType === 'Dry Dock Report' && payload.dryDocks) {
    autoTable(doc, {
      startY: y,
      head: [['Vessel', 'Type', 'Shipyard', 'Location', 'Start', 'End', 'Scope / Planned Surveys']],
      body: payload.dryDocks.map((d) => [
        d.vesselName,
        d.recordType,
        d.shipyard,
        d.location || '—',
        formatDate(d.startDate),
        formatDate(d.endDate),
        d.scope,
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [51, 65, 85] },
    });
  } else if (reportType === 'Fleet Compliance Report' && payload.vessels) {
    autoTable(doc, {
      startY: y,
      head: [['Vessel', 'IMO', 'Flag', 'Class', 'Owner', 'Manager', 'Active Certs', 'Overdue', 'Open Remarks']],
      body: payload.vessels.map((v) => [
        v.vesselName,
        v.imoNumber,
        v.flagState,
        v.classificationSociety,
        v.ownerCompany?.companyName || '—',
        v.managerCompany?.companyName || '—',
        String(v.stats?.activeCertificates ?? 0),
        String(v.stats?.overdueCertificates ?? 0),
        String(v.stats?.openRemarks ?? 0),
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [15, 23, 42] },
    });
  }

  doc.save(`${reportType.toLowerCase().replace(/\s+/g, '_')}.pdf`);
}
