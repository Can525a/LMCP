import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { requireAuth, requireRole, AuthRequest } from './src/middleware/auth.ts';
import { ensureSeedData } from './src/db/seed.ts';
import {
  buildDocumentStorageKey,
  DB_FALLBACK_MAX_FILE_SIZE_BYTES,
  deleteGcsDocumentQuietly,
  GCS_MAX_FILE_SIZE_BYTES,
  isGcsConfigured,
  streamGcsDocumentToResponse,
  uploadFileToGcs,
} from './src/lib/gcs.ts';
import { generateMaritimeDeficiency } from './src/lib/gemini.ts';
import { ACTIVE_REMARK_STATUSES } from './src/lib/deficiencyConstants.ts';
import {
  createCertificate,
  createCompany,
  createDocument,
  createDryDock,
  createEmailLog,
  createOrInviteUser,
  createRemark,
  createSurvey,
  createVessel,
  deleteCompany,
  deleteDryDock,
  deleteVessel,
  getCalendarEvents,
  getDashboardSummary,
  getDocumentById,
  getVesselDetail,
  listAuditLogs,
  listCertificates,
  listCompanies,
  listDocuments,
  listDryDocks,
  listEmailLogs,
  listRemarks,
  listSurveys,
  listUsers,
  listVesselGcsDocuments,
  listVessels,
  logActivity,
  reorderCertificates,
  updateCertificate,
  updateCompany,
  updateDryDock,
  updateRemark,
  updateSurvey,
  updateUser,
  updateVessel,
} from './src/db/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_FILE_TYPES = new Set(['PDF', 'DOCX', 'XLSX', 'JPG', 'PNG']);
const ALLOWED_ROLES = new Set(['Administrator', 'Survey Manager', 'Surveyor', 'Viewer']);

function parseNumericId(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

const upload = multer({
  dest: os.tmpdir(),
  limits: {
    fileSize: GCS_MAX_FILE_SIZE_BYTES,
  },
});

function handleDocumentMultipart(req: AuthRequest, res: express.Response, next: express.NextFunction) {
  if (req.is('multipart/form-data')) {
    upload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'File exceeds maximum 100 MB upload limit' });
        }
        return res.status(400).json({ error: err?.message || 'File upload failed' });
      }
      next();
    });
  } else {
    next();
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'LeadsMar Maritime Compliance Platform' });
  });

  // Auth & Profile
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      res.json({ user: req.dbUser });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load profile' });
    }
  });

  app.post('/api/auth/audit-event', requireAuth, async (req: AuthRequest, res) => {
    try {
      const action = typeof req.body?.action === 'string' ? req.body.action.slice(0, 64) : 'LOGIN_EVENT';
      const details = typeof req.body?.details === 'string' ? req.body.details.slice(0, 300) : 'Session event';
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action,
        entityType: 'Auth',
        entityId: req.dbUser!.id,
        details,
        ipAddress: req.ip || '',
      });
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to log auth event' });
    }
  });

  app.put('/api/auth/preferences', requireAuth, async (req: AuthRequest, res) => {
    try {
      const timeout = Number(req.body?.sessionTimeoutMinutes);
      const mfaEnabled = typeof req.body?.mfaEnabled === 'boolean' ? req.body.mfaEnabled : undefined;
      const updates: { sessionTimeoutMinutes?: number; mfaEnabled?: boolean } = {};
      if (Number.isInteger(timeout) && timeout >= 5 && timeout <= 480) {
        updates.sessionTimeoutMinutes = timeout;
      }
      if (mfaEnabled !== undefined) {
        updates.mfaEnabled = mfaEnabled;
      }
      const updated = await updateUser(req.dbUser!.id, updates);
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'SECURITY_PREFERENCES_UPDATED',
        entityType: 'Auth',
        entityId: req.dbUser!.id,
        details: `Updated MFA (${updates.mfaEnabled ?? req.dbUser!.mfaEnabled}) / Timeout (${updates.sessionTimeoutMinutes ?? req.dbUser!.sessionTimeoutMinutes}m)`,
      });
      res.json({ user: updated });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to update security preferences' });
    }
  });

  app.put('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const b = req.body || {};
      const updates: Record<string, unknown> = {};

      if (typeof b.fullName === 'string' && b.fullName.trim()) {
        updates.fullName = b.fullName.trim().slice(0, 120);
      }
      if (typeof b.username === 'string' && b.username.trim()) {
        updates.username = b.username.trim().slice(0, 80);
      }
      if (typeof b.jobTitle === 'string') {
        updates.jobTitle = b.jobTitle.trim().slice(0, 120);
      }
      if (typeof b.phone === 'string') {
        updates.phone = b.phone.trim().slice(0, 50);
      }
      if (typeof b.department === 'string') {
        updates.department = b.department.trim().slice(0, 120);
      }
      if (typeof b.officeLocation === 'string') {
        updates.officeLocation = b.officeLocation.trim().slice(0, 120);
      }
      if (typeof b.bio === 'string') {
        updates.bio = b.bio.trim().slice(0, 600);
      }
      if (typeof b.mfaEnabled === 'boolean') {
        updates.mfaEnabled = b.mfaEnabled;
      }
      if (Number.isInteger(Number(b.sessionTimeoutMinutes))) {
        const timeout = Number(b.sessionTimeoutMinutes);
        if (timeout >= 5 && timeout <= 480) {
          updates.sessionTimeoutMinutes = timeout;
        }
      }
      if (typeof b.avatarUrl === 'string') {
        const trimmed = b.avatarUrl.trim();
        if (trimmed === '') {
          updates.avatarUrl = '';
        } else if (
          /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
          trimmed.length <= 2_800_000
        ) {
          updates.avatarUrl = trimmed;
        } else {
          return res.status(400).json({
            error: 'Invalid profile image. Please upload a PNG, JPG, or WebP photo under 2 MB.',
          });
        }
      }

      const updated = await updateUser(req.dbUser!.id, updates as any);
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'PROFILE_UPDATED',
        entityType: 'User',
        entityId: req.dbUser!.id,
        details: `Updated personal profile details for ${req.dbUser!.email}`,
      });
      res.json({ user: updated });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to update profile' });
    }
  });

  // Dashboard
  app.get('/api/dashboard', requireAuth, async (_req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      const summary = await getDashboardSummary();
      res.json(summary);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load dashboard' });
    }
  });

  // Companies (Owner & Manager)
  app.get('/api/companies', requireAuth, async (_req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      const data = await listCompanies();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch companies' });
    }
  });

  app.post(
    '/api/companies',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const b = req.body || {};
        if (!b.companyName || !b.companyType || !b.docCertificateNumber || !b.docExpiryDate) {
          return res.status(400).json({ error: 'Missing required company or DOC fields' });
        }
        const created = await createCompany({
          companyType: b.companyType === 'Manager' ? 'Manager' : 'Owner',
          companyName: String(b.companyName),
          address: String(b.address || ''),
          contactPerson: String(b.contactPerson || ''),
          email: String(b.email || ''),
          phone: String(b.phone || ''),
          docCertificateNumber: String(b.docCertificateNumber),
          docExpiryDate: String(b.docExpiryDate),
          docIssuingAuthority: String(b.docIssuingAuthority || ''),
        });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'COMPANY_CREATED',
          entityType: 'Company',
          entityId: created.id,
          details: `Created ${created.companyType} company ${created.companyName}`,
        });
        res.status(201).json(created);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to create company' });
      }
    }
  );

  app.put(
    '/api/companies/:id',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid company ID' });
        const b = req.body || {};
        const updated = await updateCompany(id, {
          companyType: b.companyType === 'Manager' ? 'Manager' : 'Owner',
          companyName: b.companyName ? String(b.companyName) : undefined,
          address: b.address !== undefined ? String(b.address) : undefined,
          contactPerson: b.contactPerson !== undefined ? String(b.contactPerson) : undefined,
          email: b.email !== undefined ? String(b.email) : undefined,
          phone: b.phone !== undefined ? String(b.phone) : undefined,
          docCertificateNumber: b.docCertificateNumber ? String(b.docCertificateNumber) : undefined,
          docExpiryDate: b.docExpiryDate ? String(b.docExpiryDate) : undefined,
          docIssuingAuthority: b.docIssuingAuthority !== undefined ? String(b.docIssuingAuthority) : undefined,
        });
        if (!updated) return res.status(404).json({ error: 'Company not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'COMPANY_UPDATED',
          entityType: 'Company',
          entityId: updated.id,
          details: `Updated company ${updated.companyName}`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update company' });
      }
    }
  );

  app.delete(
    '/api/companies/:id',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid company ID' });
        const deleted = await deleteCompany(id);
        if (!deleted) return res.status(404).json({ error: 'Company not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'COMPANY_DELETED',
          entityType: 'Company',
          entityId: deleted.id,
          details: `Deleted ${deleted.companyType} company ${deleted.companyName}`,
        });
        res.json({ deleted });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to delete company' });
      }
    }
  );

  // Vessels
  app.get('/api/vessels', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      const includeArchived = req.query.includeArchived !== 'false';
      const data = await listVessels(includeArchived);
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch vessels' });
    }
  });

  app.get('/api/vessels/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = parseNumericId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid vessel ID' });
      const detail = await getVesselDetail(id);
      if (!detail) return res.status(404).json({ error: 'Vessel not found' });
      res.json(detail);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch vessel details' });
    }
  });

  app.post(
    '/api/vessels',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const b = req.body || {};
        if (!b.vesselName || !b.imoNumber || !b.flagState || !b.classificationSociety) {
          return res.status(400).json({ error: 'Missing mandatory vessel particulars' });
        }
        const created = await createVessel({
          vesselName: String(b.vesselName),
          imoNumber: String(b.imoNumber),
          mmsi: String(b.mmsi || ''),
          callSign: String(b.callSign || ''),
          flagState: String(b.flagState),
          classificationSociety: String(b.classificationSociety),
          vesselType: String(b.vesselType || 'Bulk Carrier'),
          yearBuilt: Number(b.yearBuilt) || new Date().getUTCFullYear(),
          shipyard: String(b.shipyard || ''),
          ownerCompanyId: b.ownerCompanyId ? Number(b.ownerCompanyId) : null,
          managerCompanyId: b.managerCompanyId ? Number(b.managerCompanyId) : null,
          loa: String(b.loa || ''),
          breadth: String(b.breadth || ''),
          depth: String(b.depth || ''),
          draft: String(b.draft || ''),
          gt: Number(b.gt) || 0,
          nt: Number(b.nt) || 0,
          dwt: Number(b.dwt) || 0,
          mainEngine: String(b.mainEngine || ''),
          auxiliaryEngines: String(b.auxiliaryEngines || ''),
          propellerType: String(b.propellerType || ''),
          customParticulars: Array.isArray(b.customParticulars)
            ? b.customParticulars
                .filter((p: any) => p && typeof p.key === 'string' && typeof p.value === 'string')
                .map((p: any) => ({ key: p.key, value: p.value }))
            : [],
        });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'VESSEL_CREATED',
          entityType: 'Vessel',
          entityId: created.id,
          details: `Registered vessel ${created.vesselName} (IMO ${created.imoNumber})`,
        });
        res.status(201).json(created);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to create vessel' });
      }
    }
  );

  app.put(
    '/api/vessels/:id',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid vessel ID' });
        const b = req.body || {};
        const updated = await updateVessel(id, {
          vesselName: b.vesselName ? String(b.vesselName) : undefined,
          imoNumber: b.imoNumber ? String(b.imoNumber) : undefined,
          mmsi: b.mmsi !== undefined ? String(b.mmsi) : undefined,
          callSign: b.callSign !== undefined ? String(b.callSign) : undefined,
          flagState: b.flagState ? String(b.flagState) : undefined,
          classificationSociety: b.classificationSociety ? String(b.classificationSociety) : undefined,
          vesselType: b.vesselType ? String(b.vesselType) : undefined,
          yearBuilt: b.yearBuilt ? Number(b.yearBuilt) : undefined,
          shipyard: b.shipyard !== undefined ? String(b.shipyard) : undefined,
          ownerCompanyId: b.ownerCompanyId !== undefined ? (b.ownerCompanyId ? Number(b.ownerCompanyId) : null) : undefined,
          managerCompanyId: b.managerCompanyId !== undefined ? (b.managerCompanyId ? Number(b.managerCompanyId) : null) : undefined,
          loa: b.loa !== undefined ? String(b.loa) : undefined,
          breadth: b.breadth !== undefined ? String(b.breadth) : undefined,
          depth: b.depth !== undefined ? String(b.depth) : undefined,
          draft: b.draft !== undefined ? String(b.draft) : undefined,
          gt: b.gt !== undefined ? Number(b.gt) : undefined,
          nt: b.nt !== undefined ? Number(b.nt) : undefined,
          dwt: b.dwt !== undefined ? Number(b.dwt) : undefined,
          mainEngine: b.mainEngine !== undefined ? String(b.mainEngine) : undefined,
          auxiliaryEngines: b.auxiliaryEngines !== undefined ? String(b.auxiliaryEngines) : undefined,
          propellerType: b.propellerType !== undefined ? String(b.propellerType) : undefined,
          customParticulars: Array.isArray(b.customParticulars)
            ? b.customParticulars
                .filter((p: any) => p && typeof p.key === 'string' && typeof p.value === 'string')
                .map((p: any) => ({ key: p.key, value: p.value }))
            : undefined,
        });
        if (!updated) return res.status(404).json({ error: 'Vessel not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'VESSEL_UPDATED',
          entityType: 'Vessel',
          entityId: updated.id,
          details: `Updated particulars for ${updated.vesselName}`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update vessel' });
      }
    }
  );

  app.post(
    '/api/vessels/:id/archive',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid vessel ID' });
        const reason = String(req.body?.reason || 'Decommissioned / Archived');
        const updated = await updateVessel(id, {
          isArchived: true,
          archivedAt: new Date(),
          archiveReason: reason,
        });
        if (!updated) return res.status(404).json({ error: 'Vessel not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'VESSEL_ARCHIVED',
          entityType: 'Vessel',
          entityId: updated.id,
          details: `Archived vessel ${updated.vesselName}: ${reason}`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to archive vessel' });
      }
    }
  );

  app.post(
    '/api/vessels/:id/restore',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid vessel ID' });
        const updated = await updateVessel(id, {
          isArchived: false,
          archivedAt: null,
          archiveReason: null,
        });
        if (!updated) return res.status(404).json({ error: 'Vessel not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'VESSEL_RESTORED',
          entityType: 'Vessel',
          entityId: updated.id,
          details: `Restored vessel ${updated.vesselName} from archive`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to restore vessel' });
      }
    }
  );

  app.delete(
    '/api/vessels/:id',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid vessel ID' });
        const gcsDocs = await listVesselGcsDocuments(id);
        const deleted = await deleteVessel(id);
        if (!deleted) return res.status(404).json({ error: 'Vessel not found' });
        await Promise.all(
          gcsDocs.map((d) => deleteGcsDocumentQuietly(d.storageBucket || '', d.storageKey || ''))
        );
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'VESSEL_DELETED',
          entityType: 'Vessel',
          entityId: deleted.id,
          details: `Deleted vessel ${deleted.vesselName} (IMO ${deleted.imoNumber})`,
        });
        res.json({ deleted });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to delete vessel' });
      }
    }
  );

  // Certificates
  app.get('/api/certificates', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      const includeArchived = req.query.includeArchived !== 'false';
      const data = await listCertificates(includeArchived);
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch certificates' });
    }
  });

  app.post(
    '/api/certificates',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const b = req.body || {};
        const vesselId = Number(b.vesselId);
        if (!vesselId || !b.certificateName || !b.certificateNumber || !b.issueDate || !b.expiryDate) {
          return res.status(400).json({ error: 'Missing required certificate fields' });
        }
        const created = await createCertificate({
          vesselId,
          category: String(b.category || 'CATEGORY_A_FLAG'),
          certificateName: String(b.certificateName),
          certificateNumber: String(b.certificateNumber),
          classificationSociety: String(b.classificationSociety || 'ABS'),
          issuingAuthority: String(b.issuingAuthority || ''),
          issueDate: String(b.issueDate),
          expiryDate: String(b.expiryDate),
          status: String(b.status || 'Full Term'),
          surveyType: String(b.surveyType || 'Annual'),
          remarks: String(b.remarks || ''),
          sortOrder: Number(b.sortOrder) || 0,
        });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'CERTIFICATE_CREATED',
          entityType: 'Certificate',
          entityId: created.id,
          details: `Issued ${created.certificateName} (${created.certificateNumber})`,
        });
        res.status(201).json(created);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to create certificate' });
      }
    }
  );

  app.put(
    '/api/certificates/reorder',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const orderedIds = Array.isArray(req.body?.orderedIds)
          ? req.body.orderedIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
          : [];
        if (orderedIds.length === 0) {
          return res.status(400).json({ error: 'orderedIds must be a non-empty array of certificate IDs' });
        }
        const result = await reorderCertificates(orderedIds);
        res.json(result);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to reorder certificates' });
      }
    }
  );

  app.put(
    '/api/certificates/:id',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid certificate ID' });
        const b = req.body || {};
        const updated = await updateCertificate(id, {
          category: b.category ? String(b.category) : undefined,
          certificateName: b.certificateName ? String(b.certificateName) : undefined,
          certificateNumber: b.certificateNumber ? String(b.certificateNumber) : undefined,
          classificationSociety: b.classificationSociety ? String(b.classificationSociety) : undefined,
          issuingAuthority: b.issuingAuthority !== undefined ? String(b.issuingAuthority) : undefined,
          issueDate: b.issueDate ? String(b.issueDate) : undefined,
          expiryDate: b.expiryDate ? String(b.expiryDate) : undefined,
          status: b.status ? String(b.status) : undefined,
          surveyType: b.surveyType ? String(b.surveyType) : undefined,
          remarks: b.remarks !== undefined ? String(b.remarks) : undefined,
        });
        if (!updated) return res.status(404).json({ error: 'Certificate not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'CERTIFICATE_UPDATED',
          entityType: 'Certificate',
          entityId: updated.id,
          details: `Updated ${updated.certificateName} (${updated.certificateNumber})`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update certificate' });
      }
    }
  );

  app.post(
    '/api/certificates/:id/archive',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid certificate ID' });
        const archiveReason = req.body?.archiveReason === 'Expired' ? 'Expired' : 'Replaced';
        const updated = await updateCertificate(id, {
          isArchived: true,
          archiveReason,
          archivedAt: new Date(),
        });
        if (!updated) return res.status(404).json({ error: 'Certificate not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'CERTIFICATE_ARCHIVED',
          entityType: 'Certificate',
          entityId: updated.id,
          details: `Archived certificate ${updated.certificateNumber} (${archiveReason})`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to archive certificate' });
      }
    }
  );

  // Surveys
  app.get('/api/surveys', requireAuth, async (_req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      const data = await listSurveys();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch surveys' });
    }
  });

  app.post(
    '/api/surveys',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager', 'Surveyor']),
    async (req: AuthRequest, res) => {
      try {
        const b = req.body || {};
        const vesselId = Number(b.vesselId);
        if (!vesselId || !b.surveyName || !b.surveyStartDate || !b.surveyEndDate) {
          return res.status(400).json({ error: 'Missing required survey fields' });
        }
        const created = await createSurvey({
          vesselId,
          certificateId: b.certificateId ? Number(b.certificateId) : null,
          surveyName: String(b.surveyName),
          scopeOfSurvey: String(b.scopeOfSurvey || ''),
          surveyStartDate: String(b.surveyStartDate),
          surveyEndDate: String(b.surveyEndDate),
          surveyLocation: String(b.surveyLocation || ''),
          surveyorName: String(b.surveyorName || ''),
          classificationSociety: String(b.classificationSociety || 'ABS'),
          status: String(b.status || 'Planned'),
        });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'SURVEY_CREATED',
          entityType: 'Survey',
          entityId: created.id,
          details: `Scheduled survey ${created.surveyName} (${created.status})`,
        });
        res.status(201).json(created);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to create survey' });
      }
    }
  );

  app.put(
    '/api/surveys/:id',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager', 'Surveyor']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid survey ID' });
        const b = req.body || {};
        const updated = await updateSurvey(id, {
          surveyName: b.surveyName ? String(b.surveyName) : undefined,
          scopeOfSurvey: b.scopeOfSurvey !== undefined ? String(b.scopeOfSurvey) : undefined,
          certificateId: b.certificateId !== undefined ? (b.certificateId ? Number(b.certificateId) : null) : undefined,
          surveyStartDate: b.surveyStartDate ? String(b.surveyStartDate) : undefined,
          surveyEndDate: b.surveyEndDate ? String(b.surveyEndDate) : undefined,
          surveyLocation: b.surveyLocation !== undefined ? String(b.surveyLocation) : undefined,
          surveyorName: b.surveyorName !== undefined ? String(b.surveyorName) : undefined,
          classificationSociety: b.classificationSociety ? String(b.classificationSociety) : undefined,
          status: b.status ? String(b.status) : undefined,
        });
        if (!updated) return res.status(404).json({ error: 'Survey not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'SURVEY_UPDATED',
          entityType: 'Survey',
          entityId: updated.id,
          details: `Updated survey ${updated.surveyName} -> ${updated.status}`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update survey' });
      }
    }
  );

  app.post(
    '/api/surveys/:id/archive',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager', 'Surveyor']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid survey ID' });
        const archiveReason =
          typeof req.body?.archiveReason === 'string' && req.body.archiveReason.trim()
            ? req.body.archiveReason.trim().slice(0, 200)
            : 'Archived';
        const updated = await updateSurvey(id, {
          isArchived: true,
          archiveReason,
          archivedAt: new Date(),
        });
        if (!updated) return res.status(404).json({ error: 'Survey not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'SURVEY_ARCHIVED',
          entityType: 'Survey',
          entityId: updated.id,
          details: `Archived survey ${updated.surveyName} (${archiveReason})`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to archive survey' });
      }
    }
  );

  app.post(
    '/api/surveys/:id/restore',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager', 'Surveyor']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid survey ID' });
        const updated = await updateSurvey(id, {
          isArchived: false,
          archiveReason: null,
          archivedAt: null,
        });
        if (!updated) return res.status(404).json({ error: 'Survey not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'SURVEY_RESTORED',
          entityType: 'Survey',
          entityId: updated.id,
          details: `Restored survey ${updated.surveyName} from archive`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to restore survey' });
      }
    }
  );

  // Dry Docks
  app.get('/api/dry-docks', requireAuth, async (_req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      const data = await listDryDocks();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch dry dock records' });
    }
  });

  app.post(
    '/api/dry-docks',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const b = req.body || {};
        const vesselId = Number(b.vesselId);
        if (!vesselId || !b.shipyard || !b.startDate || !b.endDate) {
          return res.status(400).json({ error: 'Missing required dry dock fields' });
        }
        const created = await createDryDock({
          vesselId,
          recordType: b.recordType === 'History' ? 'History' : 'Planned',
          shipyard: String(b.shipyard),
          location: String(b.location || ''),
          startDate: String(b.startDate),
          endDate: String(b.endDate),
          scope: String(b.scope || ''),
          performedSurveys: String(b.performedSurveys || ''),
          remarks: String(b.remarks || ''),
        });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'DRYDOCK_CREATED',
          entityType: 'DryDock',
          entityId: created.id,
          details: `Added ${created.recordType} dry dock at ${created.shipyard}`,
        });
        res.status(201).json(created);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to create dry dock entry' });
      }
    }
  );

  app.put(
    '/api/dry-docks/:id',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid dry dock ID' });
        const b = req.body || {};
        const updated = await updateDryDock(id, {
          recordType: b.recordType === 'History' ? 'History' : b.recordType === 'Planned' ? 'Planned' : undefined,
          shipyard: b.shipyard ? String(b.shipyard) : undefined,
          location: b.location !== undefined ? String(b.location) : undefined,
          startDate: b.startDate ? String(b.startDate) : undefined,
          endDate: b.endDate ? String(b.endDate) : undefined,
          scope: b.scope !== undefined ? String(b.scope) : undefined,
          performedSurveys: b.performedSurveys !== undefined ? String(b.performedSurveys) : undefined,
          remarks: b.remarks !== undefined ? String(b.remarks) : undefined,
        });
        if (!updated) return res.status(404).json({ error: 'Dry dock record not found' });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update dry dock entry' });
      }
    }
  );

  app.delete(
    '/api/dry-docks/:id',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid dry dock ID' });
        const deleted = await deleteDryDock(id);
        if (!deleted) return res.status(404).json({ error: 'Dry dock record not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'DRYDOCK_DELETED',
          entityType: 'DryDock',
          entityId: deleted.id,
          details: `Deleted ${deleted.recordType} dry dock at ${deleted.shipyard}`,
        });
        res.json({ deleted });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to delete dry dock entry' });
      }
    }
  );

  // Remarks
  app.get('/api/remarks', requireAuth, async (_req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      const data = await listRemarks();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch remarks' });
    }
  });

  app.post(
    '/api/remarks/generate-deficiency',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager', 'Surveyor']),
    async (req: AuthRequest, res) => {
      try {
        const b = req.body || {};
        const notes = typeof b.notes === 'string' ? b.notes.trim() : '';
        if (!notes) {
          return res.status(400).json({ error: 'Please write remark notes before generating with Gemini' });
        }
        const generated = await generateMaritimeDeficiency({
          notes,
          selectedConvention: typeof b.selectedConvention === 'string' ? b.selectedConvention : undefined,
          existingReference: typeof b.existingReference === 'string' ? b.existingReference : undefined,
          vesselName: typeof b.vesselName === 'string' ? b.vesselName : undefined,
          vesselType: typeof b.vesselType === 'string' ? b.vesselType : undefined,
          flagState: typeof b.flagState === 'string' ? b.flagState : undefined,
        });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'REMARK_AI_DRAFTED',
          entityType: 'Remark',
          details: `Generated structured ${generated.detectedConvention} deficiency draft (${generated.remarkTitle})`,
        });
        res.json(generated);
      } catch (err: any) {
        console.error('Gemini deficiency generation error:', err);
        res.status(500).json({ error: err.message || 'Failed to generate deficiency with Gemini' });
      }
    }
  );

  app.post(
    '/api/remarks',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager', 'Surveyor']),
    async (req: AuthRequest, res) => {
      try {
        const b = req.body || {};
        const vesselId = Number(b.vesselId);
        const remarkTitle = typeof b.remarkTitle === 'string' ? b.remarkTitle.trim() : '';
        const ncnDescription = typeof b.ncnDescription === 'string' ? b.ncnDescription.trim() : '';
        const auditorRemark = typeof b.auditorRemark === 'string' ? b.auditorRemark.trim() : '';
        const fallbackDescription =
          typeof b.description === 'string' && b.description.trim()
            ? b.description.trim()
            : ncnDescription || auditorRemark || remarkTitle;

        if (!vesselId || !b.remarkNo || !fallbackDescription || !b.dueDate) {
          return res.status(400).json({ error: 'Missing required remark fields' });
        }

        const allowedStatuses = new Set<string>([...ACTIVE_REMARK_STATUSES, 'Closed']);
        const requestedStatus = typeof b.status === 'string' && allowedStatuses.has(b.status) ? b.status : 'Open';

        const created = await createRemark({
          vesselId,
          remarkNo: String(b.remarkNo),
          remarkTitle,
          conventionCode: typeof b.conventionCode === 'string' && b.conventionCode.trim() ? b.conventionCode.trim() : 'ISM',
          referenceClause: typeof b.referenceClause === 'string' ? b.referenceClause.trim() : '',
          requiredStandard: typeof b.requiredStandard === 'string' ? b.requiredStandard.trim() : '',
          ncnDescription,
          objectiveEvidence: typeof b.objectiveEvidence === 'string' ? b.objectiveEvidence.trim() : '',
          auditorRemark,
          inspectionPort: typeof b.inspectionPort === 'string' ? b.inspectionPort.trim() : '',
          inspectionDate:
            typeof b.inspectionDate === 'string' && b.inspectionDate.trim()
              ? b.inspectionDate.trim()
              : String(b.raisedDate || new Date().toISOString().slice(0, 10)),
          raisedDate: String(b.raisedDate || new Date().toISOString().slice(0, 10)),
          description: fallbackDescription,
          rootCause: typeof b.rootCause === 'string' ? b.rootCause : '',
          dueDate: String(b.dueDate),
          status: requestedStatus,
        });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'REMARK_RAISED',
          entityType: 'Remark',
          entityId: created.id,
          details: `Raised remark ${created.remarkNo}${remarkTitle ? ` (${remarkTitle})` : ''}`,
        });
        res.status(201).json(created);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to create remark' });
      }
    }
  );

  app.put(
    '/api/remarks/:id',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager', 'Surveyor']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid remark ID' });
        const b = req.body || {};
        const allowedStatuses = new Set<string>([...ACTIVE_REMARK_STATUSES, 'Closed']);
        const nextStatus =
          typeof b.status === 'string' && allowedStatuses.has(b.status) ? b.status : undefined;

        const updated = await updateRemark(id, {
          remarkTitle: b.remarkTitle !== undefined ? String(b.remarkTitle) : undefined,
          conventionCode: b.conventionCode !== undefined ? String(b.conventionCode) : undefined,
          referenceClause: b.referenceClause !== undefined ? String(b.referenceClause) : undefined,
          requiredStandard: b.requiredStandard !== undefined ? String(b.requiredStandard) : undefined,
          ncnDescription: b.ncnDescription !== undefined ? String(b.ncnDescription) : undefined,
          objectiveEvidence: b.objectiveEvidence !== undefined ? String(b.objectiveEvidence) : undefined,
          auditorRemark: b.auditorRemark !== undefined ? String(b.auditorRemark) : undefined,
          inspectionPort: b.inspectionPort !== undefined ? String(b.inspectionPort) : undefined,
          inspectionDate: b.inspectionDate !== undefined ? String(b.inspectionDate) : undefined,
          raisedDate: b.raisedDate ? String(b.raisedDate) : undefined,
          description: b.description !== undefined ? String(b.description) : undefined,
          rootCause: b.rootCause !== undefined ? String(b.rootCause) : undefined,
          dueDate: b.dueDate ? String(b.dueDate) : undefined,
          status: nextStatus,
          closureDate: b.closureDate !== undefined ? (b.closureDate ? String(b.closureDate) : null) : undefined,
          evidence: b.evidence !== undefined ? (b.evidence ? String(b.evidence) : null) : undefined,
          closingComments:
            b.closingComments !== undefined
              ? b.closingComments
                ? String(b.closingComments)
                : null
              : undefined,
        });
        if (!updated) return res.status(404).json({ error: 'Remark not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: updated.status === 'Closed' ? 'REMARK_CLOSED' : 'REMARK_UPDATED',
          entityType: 'Remark',
          entityId: updated.id,
          details: `${updated.status} remark ${updated.remarkNo}`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update remark' });
      }
    }
  );

  // Storage & Documents (Google Cloud Storage + PostgreSQL fallback)
  app.get('/api/storage/config', requireAuth, (_req: AuthRequest, res) => {
    const gcsActive = isGcsConfigured();
    res.json({
      provider: gcsActive ? 'gcs' : 'postgres',
      maxFileSizeBytes: gcsActive ? GCS_MAX_FILE_SIZE_BYTES : DB_FALLBACK_MAX_FILE_SIZE_BYTES,
    });
  });

  app.get('/api/documents', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const data = await listDocuments();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch documents' });
    }
  });

  app.get('/api/documents/:id/download', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = parseNumericId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid document ID' });
      const doc = await getDocumentById(id);
      if (!doc) return res.status(404).json({ error: 'Document not found' });
      const { dataBase64: _omitted, ...metadata } = doc;
      res.json(req.query.meta === '1' ? metadata : doc);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load document' });
    }
  });

  app.get('/api/documents/:id/content', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = parseNumericId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid document ID' });
      const doc = await getDocumentById(id);
      if (!doc) return res.status(404).json({ error: 'Document not found' });

      const safeFileName = (doc.fileName || 'document').replace(/[\r\n"]/g, '_');
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `${disposition}; filename="${safeFileName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (doc.storageProvider === 'gcs' && doc.storageBucket && doc.storageKey) {
        await streamGcsDocumentToResponse({
          bucketName: doc.storageBucket,
          storageKey: doc.storageKey,
          res,
        });
        return;
      }

      if (doc.dataBase64) {
        const buffer = Buffer.from(doc.dataBase64, 'base64');
        res.setHeader('Content-Length', String(buffer.length));
        res.send(buffer);
        return;
      }

      res.status(404).json({ error: 'Stored document payload is missing' });
    } catch (err: any) {
      if (!res.headersSent) {
        res.status(500).json({ error: err.message || 'Failed to stream document content' });
      }
    }
  });

  app.post(
    '/api/documents',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager', 'Surveyor']),
    handleDocumentMultipart,
    async (req: AuthRequest, res) => {
      const uploadedFile = req.file;
      try {
        const b = req.body || {};
        const fileName = String(uploadedFile?.originalname || b.fileName || '').trim();
        const inferredExt = path.extname(fileName).replace('.', '').toUpperCase();
        const rawType = String(b.fileType || inferredExt || '').toUpperCase();
        const fileType = rawType === 'JPEG' ? 'JPG' : rawType;

        if (!ALLOWED_FILE_TYPES.has(fileType)) {
          return res.status(400).json({
            error: 'Unsupported file type. Allowed: PDF, DOCX, XLSX, JPG, PNG',
          });
        }
        if (!fileName) {
          return res.status(400).json({ error: 'Missing file name' });
        }

        const vesselId = b.vesselId ? Number(b.vesselId) : null;
        const certificateId = b.certificateId ? Number(b.certificateId) : null;
        const remarkId = b.remarkId ? Number(b.remarkId) : null;
        const surveyId = b.surveyId ? Number(b.surveyId) : null;
        const mimeType = String(
          uploadedFile?.mimetype || b.mimeType || 'application/octet-stream'
        );

        let storageProvider: 'gcs' | 'postgres' = 'postgres';
        let storageBucket = '';
        let storageKey = '';
        let dataBase64: string | null = null;
        let fileSize = Number(uploadedFile?.size ?? b.fileSize) || 0;

        if (uploadedFile) {
          if (isGcsConfigured()) {
            const destinationKey = buildDocumentStorageKey(vesselId, fileName);
            const gcsResult = await uploadFileToGcs({
              localFilePath: uploadedFile.path,
              destinationKey,
              mimeType,
            });
            storageProvider = 'gcs';
            storageBucket = gcsResult.bucket;
            storageKey = gcsResult.key;
          } else {
            if (uploadedFile.size > DB_FALLBACK_MAX_FILE_SIZE_BYTES) {
              return res.status(400).json({
                error:
                  'Files over 5 MB require Google Cloud Storage (configure GCS_BUCKET in Secrets).',
              });
            }
            const buffer = await fs.promises.readFile(uploadedFile.path);
            dataBase64 = buffer.toString('base64');
            fileSize = buffer.length;
          }
        } else if (b.dataBase64) {
          dataBase64 = String(b.dataBase64);
        } else {
          return res.status(400).json({ error: 'Missing file payload' });
        }

        const created = await createDocument({
          vesselId,
          certificateId,
          remarkId,
          surveyId,
          fileName,
          fileType,
          mimeType,
          fileSize,
          storageProvider,
          storageBucket,
          storageKey,
          dataBase64,
          uploadedBy: req.dbUser!.email,
        });

        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'DOCUMENT_UPLOADED',
          entityType: 'Document',
          entityId: created.id,
          details: `Uploaded ${created.fileName} (${created.fileType}) to ${storageProvider.toUpperCase()}`,
        });
        res.status(201).json(created);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to upload document' });
      } finally {
        if (uploadedFile?.path) {
          fs.promises.unlink(uploadedFile.path).catch(() => {});
        }
      }
    }
  );

  // Calendar
  app.get('/api/calendar', requireAuth, async (_req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      const events = await getCalendarEvents();
      res.json(events);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load fleet calendar' });
    }
  });

  // Users & RBAC (Administrator only)
  app.get(
    '/api/users',
    requireAuth,
    requireRole(['Administrator']),
    async (_req: AuthRequest, res) => {
      try {
        const data = await listUsers();
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to fetch users' });
      }
    }
  );

  app.post(
    '/api/users',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const b = req.body || {};
        if (!b.email || !b.fullName || !ALLOWED_ROLES.has(String(b.role))) {
          return res.status(400).json({ error: 'Valid email, full name, and role are required' });
        }
        const created = await createOrInviteUser({
          email: String(b.email),
          username: String(b.username || b.email.split('@')[0]),
          fullName: String(b.fullName),
          role: String(b.role),
        });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'USER_PROVISIONED',
          entityType: 'User',
          entityId: created.id,
          details: `Provisioned user ${created.email} with role ${created.role}`,
        });
        res.status(201).json(created);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to create user' });
      }
    }
  );

  app.put(
    '/api/users/:id',
    requireAuth,
    requireRole(['Administrator']),
    async (req: AuthRequest, res) => {
      try {
        const id = parseNumericId(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid user ID' });
        const b = req.body || {};
        const updates: Record<string, unknown> = {};
        if (b.role && ALLOWED_ROLES.has(String(b.role))) updates.role = String(b.role);
        if (typeof b.isActive === 'boolean') updates.isActive = b.isActive;
        if (typeof b.mfaEnabled === 'boolean') updates.mfaEnabled = b.mfaEnabled;
        if (typeof b.fullName === 'string' && b.fullName.trim()) {
          updates.fullName = b.fullName.trim().slice(0, 120);
        }
        if (typeof b.username === 'string' && b.username.trim()) {
          updates.username = b.username.trim().slice(0, 80);
        }
        if (typeof b.jobTitle === 'string') updates.jobTitle = b.jobTitle.trim().slice(0, 120);
        if (typeof b.phone === 'string') updates.phone = b.phone.trim().slice(0, 50);
        if (typeof b.department === 'string') updates.department = b.department.trim().slice(0, 120);
        if (typeof b.officeLocation === 'string') {
          updates.officeLocation = b.officeLocation.trim().slice(0, 120);
        }
        if (typeof b.bio === 'string') updates.bio = b.bio.trim().slice(0, 600);
        if (typeof b.avatarUrl === 'string') {
          const trimmed = b.avatarUrl.trim();
          if (trimmed === '') {
            updates.avatarUrl = '';
          } else if (
            /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
            trimmed.length <= 2_800_000
          ) {
            updates.avatarUrl = trimmed;
          }
        }
        if (Number.isInteger(Number(b.sessionTimeoutMinutes))) {
          updates.sessionTimeoutMinutes = Number(b.sessionTimeoutMinutes);
        }
        const updated = await updateUser(id, updates as any);
        if (!updated) return res.status(404).json({ error: 'User not found' });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'USER_UPDATED',
          entityType: 'User',
          entityId: updated.id,
          details: `Updated user ${updated.email} (role: ${updated.role}, active: ${updated.isActive})`,
        });
        res.json(updated);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update user' });
      }
    }
  );

  // Audit Logs
  app.get(
    '/api/audit-logs',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (_req: AuthRequest, res) => {
      try {
        const data = await listAuditLogs();
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to load audit logs' });
      }
    }
  );

  // Email Dispatch Log (Reports)
  app.get('/api/emails', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const data = await listEmailLogs();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load email log' });
    }
  });

  app.post(
    '/api/emails',
    requireAuth,
    requireRole(['Administrator', 'Survey Manager']),
    async (req: AuthRequest, res) => {
      try {
        const b = req.body || {};
        if (!b.recipientEmail || !b.subject || !b.reportType) {
          return res.status(400).json({ error: 'Recipient email, subject, and report type are required' });
        }
        const created = await createEmailLog({
          recipientEmail: String(b.recipientEmail),
          subject: String(b.subject),
          reportType: String(b.reportType),
          vesselId: b.vesselId ? Number(b.vesselId) : null,
          messageBody: String(b.messageBody || ''),
          sentBy: req.dbUser!.email,
        });
        await logActivity({
          userId: req.dbUser!.id,
          userEmail: req.dbUser!.email,
          action: 'REPORT_EMAILED',
          entityType: 'Report',
          entityId: created.id,
          details: `Dispatched ${created.reportType} to ${created.recipientEmail}`,
        });
        res.status(201).json(created);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to dispatch report email' });
      }
    }
  );

  // Vite / Static Serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LeadsMar Maritime Compliance Platform listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup failure:', err);
  process.exit(1);
});
