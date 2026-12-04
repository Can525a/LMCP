import { asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  certificates,
  companies,
  documents,
  dryDocks,
  emailLogs,
  remarks,
  surveys,
  users,
  vessels,
  CustomParticular,
} from './schema.ts';
import { calculateSurveyWindow, getExpiryTier } from '../lib/surveyWindow.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database query failed (${context}):`, error);
  throw new Error(`Database operation failed (${context}). Please try again.`, {
    cause: error,
  });
}

export async function logActivity(params: {
  userId?: number;
  userEmail: string;
  action: string;
  entityType: string;
  entityId?: number;
  details: string;
  ipAddress?: string;
}) {
  try {
    await db.insert(activityLogs).values({
      userId: params.userId,
      userEmail: params.userEmail,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      details: params.details,
      ipAddress: params.ipAddress || '',
    });
  } catch (error) {
    console.error('Failed to write activity log:', error);
  }
}

export async function getDashboardSummary() {
  try {
    const [allVessels, allCerts, allSurveys, allRemarks, allCompanies, allDryDocks, recentLogs] =
      await Promise.all([
        db.select().from(vessels).orderBy(asc(vessels.vesselName)),
        db.select().from(certificates).orderBy(asc(certificates.expiryDate)),
        db.select().from(surveys).orderBy(asc(surveys.surveyStartDate)),
        db.select().from(remarks).orderBy(desc(remarks.id)),
        db.select().from(companies).orderBy(asc(companies.companyName)),
        db.select().from(dryDocks).orderBy(asc(dryDocks.startDate)),
        db.select().from(activityLogs).orderBy(desc(activityLogs.id)).limit(12),
      ]);

    const vesselMap = new Map(allVessels.map((v) => [v.id, v]));
    const activeVessels = allVessels.filter((v) => !v.isArchived);
    const archivedVessels = allVessels.filter((v) => v.isArchived);
    const activeCerts = allCerts.filter((c) => !c.isArchived);

    const expiryCounts = {
      total: activeCerts.length,
      expiring180: 0,
      expiring90: 0,
      expiring60: 0,
      expiring30: 0,
      expiring15: 0,
      expiring7: 0,
      overdue: 0,
    };

    const alerts: Array<{
      id: string;
      type: 'certificate' | 'doc' | 'survey' | 'remark';
      severity: 'critical' | 'warning' | 'notice';
      title: string;
      subtitle: string;
      dueDate: string;
      days: number;
      vesselId?: number;
      bucket: string;
    }> = [];

    for (const cert of activeCerts) {
      const tier = getExpiryTier(cert.expiryDate);
      const vessel = vesselMap.get(cert.vesselId);
      if (tier.days < 0) {
        expiryCounts.overdue++;
      } else {
        if (tier.days <= 180) expiryCounts.expiring180++;
        if (tier.days <= 90) expiryCounts.expiring90++;
        if (tier.days <= 60) expiryCounts.expiring60++;
        if (tier.days <= 30) expiryCounts.expiring30++;
        if (tier.days <= 15) expiryCounts.expiring15++;
        if (tier.days <= 7) expiryCounts.expiring7++;
      }

      if (tier.days <= 180) {
        alerts.push({
          id: `cert-${cert.id}`,
          type: 'certificate',
          severity: tier.days <= 7 ? 'critical' : tier.days <= 30 ? 'warning' : 'notice',
          title: `${cert.certificateName}`,
          subtitle: `${vessel?.vesselName || 'Vessel'} · ${cert.certificateNumber}`,
          dueDate: cert.expiryDate,
          days: tier.days,
          vesselId: cert.vesselId,
          bucket: tier.bucket,
        });
      }
    }

    for (const comp of allCompanies) {
      const tier = getExpiryTier(comp.docExpiryDate);
      if (tier.days <= 180) {
        alerts.push({
          id: `doc-${comp.id}`,
          type: 'doc',
          severity: tier.days <= 15 ? 'critical' : tier.days <= 30 ? 'warning' : 'notice',
          title: `DOC Expiry: ${comp.companyName}`,
          subtitle: `${comp.companyType} DOC · ${comp.docCertificateNumber}`,
          dueDate: comp.docExpiryDate,
          days: tier.days,
          bucket: tier.bucket,
        });
      }
    }

    alerts.sort((a, b) => a.days - b.days);

    const activeSurveys = allSurveys.filter((s) => !s.isArchived);
    const surveyCounts = {
      upcoming: activeSurveys.filter((s) => s.status === 'Planned').length,
      overdue: activeSurveys.filter((s) => s.status === 'Overdue').length,
      inProgress: activeSurveys.filter((s) => s.status === 'In Progress').length,
      completed: activeSurveys.filter((s) => s.status === 'Completed').length,
    };

    const remarkCounts = {
      open: allRemarks.filter((r) => r.status !== 'Closed').length,
      closed: allRemarks.filter((r) => r.status === 'Closed').length,
    };

    return {
      fleet: {
        totalVessels: allVessels.length,
        activeVessels: activeVessels.length,
        archivedVessels: archivedVessels.length,
      },
      certificates: expiryCounts,
      surveys: surveyCounts,
      remarks: remarkCounts,
      alerts,
      vessels: activeVessels,
      upcomingSurveys: activeSurveys
        .filter((s) => s.status !== 'Completed')
        .map((s) => ({
          ...s,
          vesselName: vesselMap.get(s.vesselId)?.vesselName || 'Unknown',
          flagState: vesselMap.get(s.vesselId)?.flagState || '',
        })),
      plannedDryDocks: allDryDocks
        .filter((d) => d.recordType === 'Planned')
        .map((d) => ({
          ...d,
          vesselName: vesselMap.get(d.vesselId)?.vesselName || 'Unknown',
        })),
      recentActivity: recentLogs,
    };
  } catch (error) {
    wrapDbError('getDashboardSummary', error);
  }
}

export async function listCompanies() {
  try {
    return await db.select().from(companies).orderBy(asc(companies.companyName));
  } catch (error) {
    wrapDbError('listCompanies', error);
  }
}

export async function createCompany(data: typeof companies.$inferInsert) {
  try {
    const [row] = await db.insert(companies).values(data).returning();
    return row;
  } catch (error) {
    wrapDbError('createCompany', error);
  }
}

export async function updateCompany(id: number, data: Partial<typeof companies.$inferInsert>) {
  try {
    const [row] = await db.update(companies).set(data).where(eq(companies.id, id)).returning();
    return row;
  } catch (error) {
    wrapDbError('updateCompany', error);
  }
}

export async function deleteCompany(id: number) {
  try {
    return await db.transaction(async (tx) => {
      await tx
        .update(vessels)
        .set({ ownerCompanyId: null })
        .where(eq(vessels.ownerCompanyId, id));
      await tx
        .update(vessels)
        .set({ managerCompanyId: null })
        .where(eq(vessels.managerCompanyId, id));
      const [deleted] = await tx
        .delete(companies)
        .where(eq(companies.id, id))
        .returning();
      return deleted || null;
    });
  } catch (error) {
    wrapDbError('deleteCompany', error);
  }
}

export async function listVessels(includeArchived = true) {
  try {
    const [allVessels, allCompanies, allCerts, allRemarks, allSurveys] = await Promise.all([
      db.select().from(vessels).orderBy(asc(vessels.vesselName)),
      db.select().from(companies),
      db.select().from(certificates),
      db.select().from(remarks),
      db.select().from(surveys),
    ]);

    const companyMap = new Map(allCompanies.map((c) => [c.id, c]));
    return allVessels
      .filter((v) => includeArchived || !v.isArchived)
      .map((v) => {
        const vCerts = allCerts.filter((c) => c.vesselId === v.id && !c.isArchived);
        const vRemarks = allRemarks.filter((r) => r.vesselId === v.id && r.status !== 'Closed');
        const vSurveys = allSurveys.filter(
          (s) => s.vesselId === v.id && !s.isArchived && s.status !== 'Completed'
        );
        const overdueCerts = vCerts.filter((c) => getExpiryTier(c.expiryDate).days < 0).length;
        const expiring30 = vCerts.filter((c) => {
          const d = getExpiryTier(c.expiryDate).days;
          return d >= 0 && d <= 30;
        }).length;

        return {
          ...v,
          ownerCompany: v.ownerCompanyId ? companyMap.get(v.ownerCompanyId) || null : null,
          managerCompany: v.managerCompanyId ? companyMap.get(v.managerCompanyId) || null : null,
          stats: {
            activeCertificates: vCerts.length,
            overdueCertificates: overdueCerts,
            expiring30Days: expiring30,
            openRemarks: vRemarks.length,
            pendingSurveys: vSurveys.length,
          },
        };
      });
  } catch (error) {
    wrapDbError('listVessels', error);
  }
}

export async function getVesselDetail(vesselId: number) {
  try {
    const [vessel] = await db.select().from(vessels).where(eq(vessels.id, vesselId)).limit(1);
    if (!vessel) return null;

    const [
      allCompanies,
      vesselCerts,
      vesselSurveys,
      vesselDryDocks,
      vesselRemarks,
      vesselDocs,
    ] = await Promise.all([
      db.select().from(companies),
      db
        .select()
        .from(certificates)
        .where(eq(certificates.vesselId, vesselId))
        .orderBy(asc(certificates.sortOrder), asc(certificates.id)),
      db
        .select()
        .from(surveys)
        .where(eq(surveys.vesselId, vesselId))
        .orderBy(asc(surveys.surveyStartDate)),
      db
        .select()
        .from(dryDocks)
        .where(eq(dryDocks.vesselId, vesselId))
        .orderBy(desc(dryDocks.startDate)),
      db
        .select()
        .from(remarks)
        .where(eq(remarks.vesselId, vesselId))
        .orderBy(desc(remarks.raisedDate)),
      db
        .select({
          id: documents.id,
          vesselId: documents.vesselId,
          certificateId: documents.certificateId,
          remarkId: documents.remarkId,
          surveyId: documents.surveyId,
          fileName: documents.fileName,
          fileType: documents.fileType,
          mimeType: documents.mimeType,
          fileSize: documents.fileSize,
          storageProvider: documents.storageProvider,
          storageBucket: documents.storageBucket,
          storageKey: documents.storageKey,
          uploadedBy: documents.uploadedBy,
          createdAt: documents.createdAt,
        })
        .from(documents)
        .where(eq(documents.vesselId, vesselId))
        .orderBy(desc(documents.createdAt)),
    ]);

    const companyMap = new Map(allCompanies.map((c) => [c.id, c]));

    return {
      ...vessel,
      ownerCompany: vessel.ownerCompanyId ? companyMap.get(vessel.ownerCompanyId) || null : null,
      managerCompany: vessel.managerCompanyId ? companyMap.get(vessel.managerCompanyId) || null : null,
      certificates: vesselCerts,
      surveys: vesselSurveys,
      dryDocks: vesselDryDocks,
      remarks: vesselRemarks,
      documents: vesselDocs,
    };
  } catch (error) {
    wrapDbError('getVesselDetail', error);
  }
}

export async function createVessel(data: {
  vesselName: string;
  imoNumber: string;
  mmsi: string;
  callSign: string;
  flagState: string;
  classificationSociety: string;
  vesselType: string;
  yearBuilt: number;
  shipyard: string;
  ownerCompanyId?: number | null;
  managerCompanyId?: number | null;
  loa?: string;
  breadth?: string;
  depth?: string;
  draft?: string;
  gt?: number;
  nt?: number;
  dwt?: number;
  mainEngine?: string;
  auxiliaryEngines?: string;
  propellerType?: string;
  customParticulars?: CustomParticular[];
}) {
  try {
    const [row] = await db.insert(vessels).values(data).returning();
    return row;
  } catch (error) {
    wrapDbError('createVessel', error);
  }
}

export async function updateVessel(
  id: number,
  data: Partial<typeof vessels.$inferInsert>
) {
  try {
    const [row] = await db.update(vessels).set(data).where(eq(vessels.id, id)).returning();
    return row;
  } catch (error) {
    wrapDbError('updateVessel', error);
  }
}

export async function deleteVessel(id: number) {
  try {
    return await db.transaction(async (tx) => {
      const [vCerts, vSurveys, vRemarks] = await Promise.all([
        tx.select({ id: certificates.id }).from(certificates).where(eq(certificates.vesselId, id)),
        tx.select({ id: surveys.id }).from(surveys).where(eq(surveys.vesselId, id)),
        tx.select({ id: remarks.id }).from(remarks).where(eq(remarks.vesselId, id)),
      ]);

      await tx.delete(documents).where(eq(documents.vesselId, id));
      if (vCerts.length > 0) {
        await tx
          .delete(documents)
          .where(inArray(documents.certificateId, vCerts.map((c) => c.id)));
      }
      if (vSurveys.length > 0) {
        await tx
          .delete(documents)
          .where(inArray(documents.surveyId, vSurveys.map((s) => s.id)));
      }
      if (vRemarks.length > 0) {
        await tx
          .delete(documents)
          .where(inArray(documents.remarkId, vRemarks.map((r) => r.id)));
      }

      await tx.update(emailLogs).set({ vesselId: null }).where(eq(emailLogs.vesselId, id));
      await tx.delete(surveys).where(eq(surveys.vesselId, id));
      await tx.delete(dryDocks).where(eq(dryDocks.vesselId, id));
      await tx.delete(remarks).where(eq(remarks.vesselId, id));
      await tx.delete(certificates).where(eq(certificates.vesselId, id));

      const [deleted] = await tx.delete(vessels).where(eq(vessels.id, id)).returning();
      return deleted || null;
    });
  } catch (error) {
    wrapDbError('deleteVessel', error);
  }
}

export async function listVesselGcsDocuments(vesselId: number) {
  try {
    const [vCerts, vSurveys, vRemarks] = await Promise.all([
      db.select({ id: certificates.id }).from(certificates).where(eq(certificates.vesselId, vesselId)),
      db.select({ id: surveys.id }).from(surveys).where(eq(surveys.vesselId, vesselId)),
      db.select({ id: remarks.id }).from(remarks).where(eq(remarks.vesselId, vesselId)),
    ]);

    const rows = await db
      .select({
        storageProvider: documents.storageProvider,
        storageBucket: documents.storageBucket,
        storageKey: documents.storageKey,
        vesselId: documents.vesselId,
        certificateId: documents.certificateId,
        surveyId: documents.surveyId,
        remarkId: documents.remarkId,
      })
      .from(documents)
      .where(eq(documents.storageProvider, 'gcs'));

    const certSet = new Set(vCerts.map((c) => c.id));
    const surveySet = new Set(vSurveys.map((s) => s.id));
    const remarkSet = new Set(vRemarks.map((r) => r.id));

    return rows.filter(
      (d) =>
        d.vesselId === vesselId ||
        (d.certificateId && certSet.has(d.certificateId)) ||
        (d.surveyId && surveySet.has(d.surveyId)) ||
        (d.remarkId && remarkSet.has(d.remarkId))
    );
  } catch (error) {
    wrapDbError('listVesselGcsDocuments', error);
  }
}

export async function listCertificates(includeArchived = true) {
  try {
    const [certs, allVessels] = await Promise.all([
      db
        .select()
        .from(certificates)
        .orderBy(asc(certificates.sortOrder), asc(certificates.expiryDate)),
      db.select().from(vessels),
    ]);
    const vesselMap = new Map(allVessels.map((v) => [v.id, v]));
    return certs
      .filter((c) => includeArchived || !c.isArchived)
      .map((c) => ({
        ...c,
        vesselName: vesselMap.get(c.vesselId)?.vesselName || 'Unknown',
        imoNumber: vesselMap.get(c.vesselId)?.imoNumber || '',
        flagState: vesselMap.get(c.vesselId)?.flagState || '',
      }));
  } catch (error) {
    wrapDbError('listCertificates', error);
  }
}

export async function createCertificate(data: {
  vesselId: number;
  category: string;
  certificateName: string;
  certificateNumber: string;
  classificationSociety: string;
  issuingAuthority: string;
  issueDate: string;
  expiryDate: string;
  status: string;
  surveyType: string;
  remarks?: string;
  sortOrder?: number;
}) {
  try {
    const win = calculateSurveyWindow(data.expiryDate, data.surveyType);
    const [row] = await db
      .insert(certificates)
      .values({
        ...data,
        surveyWindowStart: win.surveyWindowStart,
        surveyWindowEnd: win.surveyWindowEnd,
        intermediateDueDate: win.intermediateDueDate,
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createCertificate', error);
  }
}

export async function updateCertificate(
  id: number,
  data: Partial<typeof certificates.$inferInsert>
) {
  try {
    const existing = await db
      .select()
      .from(certificates)
      .where(eq(certificates.id, id))
      .limit(1);
    if (existing.length === 0) return null;

    const expiryDate = data.expiryDate ?? existing[0].expiryDate;
    const surveyType = data.surveyType ?? existing[0].surveyType;
    const win = calculateSurveyWindow(expiryDate, surveyType);

    const [row] = await db
      .update(certificates)
      .set({
        ...data,
        surveyWindowStart: win.surveyWindowStart,
        surveyWindowEnd: win.surveyWindowEnd,
        intermediateDueDate: win.intermediateDueDate,
      })
      .where(eq(certificates.id, id))
      .returning();
    return row;
  } catch (error) {
    wrapDbError('updateCertificate', error);
  }
}

export async function reorderCertificates(orderedIds: number[]) {
  try {
    for (let i = 0; i < orderedIds.length; i++) {
      await db
        .update(certificates)
        .set({ sortOrder: i + 1 })
        .where(eq(certificates.id, orderedIds[i]));
    }
    return { updated: orderedIds.length };
  } catch (error) {
    wrapDbError('reorderCertificates', error);
  }
}

export async function listSurveys() {
  try {
    const [allSurveys, allVessels, allCerts] = await Promise.all([
      db.select().from(surveys).orderBy(asc(surveys.surveyStartDate)),
      db.select().from(vessels),
      db.select().from(certificates),
    ]);
    const vesselMap = new Map(allVessels.map((v) => [v.id, v]));
    const certMap = new Map(allCerts.map((c) => [c.id, c]));
    return allSurveys.map((s) => ({
      ...s,
      vesselName: vesselMap.get(s.vesselId)?.vesselName || 'Unknown',
      flagState: vesselMap.get(s.vesselId)?.flagState || '',
      certificateName: s.certificateId ? certMap.get(s.certificateId)?.certificateName || null : null,
    }));
  } catch (error) {
    wrapDbError('listSurveys', error);
  }
}

export async function createSurvey(data: typeof surveys.$inferInsert) {
  try {
    const [row] = await db.insert(surveys).values(data).returning();
    return row;
  } catch (error) {
    wrapDbError('createSurvey', error);
  }
}

export async function updateSurvey(id: number, data: Partial<typeof surveys.$inferInsert>) {
  try {
    const [row] = await db.update(surveys).set(data).where(eq(surveys.id, id)).returning();
    return row;
  } catch (error) {
    wrapDbError('updateSurvey', error);
  }
}

export async function listDryDocks() {
  try {
    const [allDocks, allVessels] = await Promise.all([
      db.select().from(dryDocks).orderBy(desc(dryDocks.startDate)),
      db.select().from(vessels),
    ]);
    const vesselMap = new Map(allVessels.map((v) => [v.id, v]));
    return allDocks.map((d) => ({
      ...d,
      vesselName: vesselMap.get(d.vesselId)?.vesselName || 'Unknown',
      flagState: vesselMap.get(d.vesselId)?.flagState || '',
    }));
  } catch (error) {
    wrapDbError('listDryDocks', error);
  }
}

export async function createDryDock(data: typeof dryDocks.$inferInsert) {
  try {
    const [row] = await db.insert(dryDocks).values(data).returning();
    return row;
  } catch (error) {
    wrapDbError('createDryDock', error);
  }
}

export async function updateDryDock(id: number, data: Partial<typeof dryDocks.$inferInsert>) {
  try {
    const [row] = await db.update(dryDocks).set(data).where(eq(dryDocks.id, id)).returning();
    return row;
  } catch (error) {
    wrapDbError('updateDryDock', error);
  }
}

export async function deleteDryDock(id: number) {
  try {
    const [row] = await db.delete(dryDocks).where(eq(dryDocks.id, id)).returning();
    return row;
  } catch (error) {
    wrapDbError('deleteDryDock', error);
  }
}

export async function listRemarks() {
  try {
    const [allRemarks, allVessels, allCompanies] = await Promise.all([
      db.select().from(remarks).orderBy(desc(remarks.id)),
      db.select().from(vessels),
      db.select().from(companies),
    ]);
    const vesselMap = new Map(allVessels.map((v) => [v.id, v]));
    const companyMap = new Map(allCompanies.map((c) => [c.id, c]));
    return allRemarks.map((r) => {
      const v = vesselMap.get(r.vesselId);
      const mgr = v?.managerCompanyId ? companyMap.get(v.managerCompanyId) : null;
      return {
        ...r,
        vesselName: v?.vesselName || 'Unknown',
        imoNumber: v?.imoNumber || '',
        callSign: v?.callSign || '',
        flagState: v?.flagState || '',
        classificationSociety: v?.classificationSociety || '',
        gt: v?.gt ?? null,
        nt: v?.nt ?? null,
        managerCompanyName: mgr?.companyName || '',
      };
    });
  } catch (error) {
    wrapDbError('listRemarks', error);
  }
}

export async function createRemark(data: typeof remarks.$inferInsert) {
  try {
    const [row] = await db.insert(remarks).values(data).returning();
    return row;
  } catch (error) {
    wrapDbError('createRemark', error);
  }
}

export async function updateRemark(id: number, data: Partial<typeof remarks.$inferInsert>) {
  try {
    const [row] = await db.update(remarks).set(data).where(eq(remarks.id, id)).returning();
    return row;
  } catch (error) {
    wrapDbError('updateRemark', error);
  }
}

export async function listDocuments() {
  try {
    const [allDocs, allVessels] = await Promise.all([
      db
        .select({
          id: documents.id,
          vesselId: documents.vesselId,
          certificateId: documents.certificateId,
          remarkId: documents.remarkId,
          surveyId: documents.surveyId,
          fileName: documents.fileName,
          fileType: documents.fileType,
          mimeType: documents.mimeType,
          fileSize: documents.fileSize,
          storageProvider: documents.storageProvider,
          storageBucket: documents.storageBucket,
          storageKey: documents.storageKey,
          uploadedBy: documents.uploadedBy,
          createdAt: documents.createdAt,
        })
        .from(documents)
        .orderBy(desc(documents.createdAt)),
      db.select().from(vessels),
    ]);
    const vesselMap = new Map(allVessels.map((v) => [v.id, v]));
    return allDocs.map((d) => ({
      ...d,
      vesselName: d.vesselId ? vesselMap.get(d.vesselId)?.vesselName || 'Fleet' : 'Fleet',
    }));
  } catch (error) {
    wrapDbError('listDocuments', error);
  }
}

export async function createDocument(data: typeof documents.$inferInsert) {
  try {
    const [row] = await db
      .insert(documents)
      .values(data)
      .returning({
        id: documents.id,
        vesselId: documents.vesselId,
        certificateId: documents.certificateId,
        remarkId: documents.remarkId,
        surveyId: documents.surveyId,
        fileName: documents.fileName,
        fileType: documents.fileType,
        mimeType: documents.mimeType,
        fileSize: documents.fileSize,
        storageProvider: documents.storageProvider,
        storageBucket: documents.storageBucket,
        storageKey: documents.storageKey,
        uploadedBy: documents.uploadedBy,
        createdAt: documents.createdAt,
      });
    return row;
  } catch (error) {
    wrapDbError('createDocument', error);
  }
}

export async function getDocumentById(id: number) {
  try {
    const [row] = await db.select().from(documents).where(eq(documents.id, id)).limit(1);
    return row || null;
  } catch (error) {
    wrapDbError('getDocumentById', error);
  }
}

export async function getCalendarEvents() {
  try {
    const [allVessels, allCerts, allSurveys, allDryDocks, allCompanies] = await Promise.all([
      db.select().from(vessels),
      db.select().from(certificates),
      db.select().from(surveys),
      db.select().from(dryDocks),
      db.select().from(companies),
    ]);

    const vesselMap = new Map(allVessels.map((v) => [v.id, v]));
    const events: Array<{
      id: string;
      date: string;
      endDate?: string;
      type: 'Certificate Expiry' | 'Survey Window' | 'Dry Dock' | 'DOC Expiry';
      title: string;
      subtitle: string;
      vesselId?: number;
      flagState?: string;
    }> = [];

    for (const c of allCerts.filter((x) => !x.isArchived)) {
      const v = vesselMap.get(c.vesselId);
      events.push({
        id: `cert-${c.id}`,
        date: c.expiryDate,
        type: 'Certificate Expiry',
        title: c.certificateName,
        subtitle: `${v?.vesselName || 'Vessel'} · ${c.certificateNumber}`,
        vesselId: c.vesselId,
        flagState: v?.flagState,
      });
    }

    for (const s of allSurveys.filter((x) => !x.isArchived)) {
      const v = vesselMap.get(s.vesselId);
      events.push({
        id: `survey-${s.id}`,
        date: s.surveyStartDate,
        endDate: s.surveyEndDate,
        type: 'Survey Window',
        title: s.surveyName,
        subtitle: `${v?.vesselName || 'Vessel'} · ${s.surveyLocation} (${s.status})`,
        vesselId: s.vesselId,
        flagState: v?.flagState,
      });
    }

    for (const d of allDryDocks) {
      const v = vesselMap.get(d.vesselId);
      events.push({
        id: `dock-${d.id}`,
        date: d.startDate,
        endDate: d.endDate,
        type: 'Dry Dock',
        title: `${d.recordType} Dry Dock: ${d.shipyard}`,
        subtitle: `${v?.vesselName || 'Vessel'} · ${d.location || 'Yard'}`,
        vesselId: d.vesselId,
        flagState: v?.flagState,
      });
    }

    for (const comp of allCompanies) {
      events.push({
        id: `doc-${comp.id}`,
        date: comp.docExpiryDate,
        type: 'DOC Expiry',
        title: `DOC Expiry: ${comp.companyName}`,
        subtitle: `${comp.companyType} · ${comp.docCertificateNumber}`,
      });
    }

    events.sort((a, b) => a.date.localeCompare(b.date));
    return events;
  } catch (error) {
    wrapDbError('getCalendarEvents', error);
  }
}

export async function listUsers() {
  try {
    return await db.select().from(users).orderBy(asc(users.id));
  } catch (error) {
    wrapDbError('listUsers', error);
  }
}

export async function createOrInviteUser(data: {
  email: string;
  username: string;
  fullName: string;
  role: string;
}) {
  try {
    const placeholderUid = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const [row] = await db
      .insert(users)
      .values({
        uid: placeholderUid,
        email: data.email.trim().toLowerCase(),
        username: data.username.trim(),
        fullName: data.fullName.trim(),
        role: data.role,
        mfaEnabled: true,
        sessionTimeoutMinutes: 60,
        isActive: true,
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createOrInviteUser', error);
  }
}

export async function updateUser(
  id: number,
  data: Partial<{
    role: string;
    isActive: boolean;
    mfaEnabled: boolean;
    sessionTimeoutMinutes: number;
    fullName: string;
    username: string;
    jobTitle: string;
    phone: string;
    department: string;
    officeLocation: string;
    bio: string;
    avatarUrl: string;
  }>
) {
  try {
    const [row] = await db.update(users).set(data).where(eq(users.id, id)).returning();
    return row;
  } catch (error) {
    wrapDbError('updateUser', error);
  }
}

export async function listAuditLogs() {
  try {
    return await db.select().from(activityLogs).orderBy(desc(activityLogs.id)).limit(150);
  } catch (error) {
    wrapDbError('listAuditLogs', error);
  }
}

export async function listEmailLogs() {
  try {
    return await db.select().from(emailLogs).orderBy(desc(emailLogs.id)).limit(50);
  } catch (error) {
    wrapDbError('listEmailLogs', error);
  }
}

export async function createEmailLog(data: typeof emailLogs.$inferInsert) {
  try {
    const [row] = await db.insert(emailLogs).values(data).returning();
    return row;
  } catch (error) {
    wrapDbError('createEmailLog', error);
  }
}
