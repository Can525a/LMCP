import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  username: text('username').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('Administrator'), // 'Administrator' | 'Survey Manager' | 'Surveyor' | 'Viewer'
  jobTitle: text('job_title').default(''),
  phone: text('phone').default(''),
  department: text('department').default(''),
  officeLocation: text('office_location').default(''),
  bio: text('bio').default(''),
  avatarUrl: text('avatar_url').default(''),
  mfaEnabled: boolean('mfa_enabled').notNull().default(true),
  sessionTimeoutMinutes: integer('session_timeout_minutes').notNull().default(60),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const companies = pgTable('companies', {
  id: serial('id').primaryKey(),
  companyType: text('company_type').notNull(), // 'Owner' | 'Manager'
  companyName: text('company_name').notNull(),
  address: text('address').notNull(),
  contactPerson: text('contact_person').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  docCertificateNumber: text('doc_certificate_number').notNull(),
  docExpiryDate: text('doc_expiry_date').notNull(),
  docIssuingAuthority: text('doc_issuing_authority').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export interface CustomParticular {
  key: string;
  value: string;
}

export const vessels = pgTable('vessels', {
  id: serial('id').primaryKey(),
  vesselName: text('vessel_name').notNull(),
  imoNumber: text('imo_number').notNull().unique(),
  mmsi: text('mmsi').notNull(),
  callSign: text('call_sign').notNull(),
  flagState: text('flag_state').notNull(),
  classificationSociety: text('classification_society').notNull(),
  vesselType: text('vessel_type').notNull(),
  yearBuilt: integer('year_built').notNull(),
  shipyard: text('shipyard').notNull(),
  ownerCompanyId: integer('owner_company_id').references(() => companies.id),
  managerCompanyId: integer('manager_company_id').references(() => companies.id),
  loa: text('loa').default(''),
  breadth: text('breadth').default(''),
  depth: text('depth').default(''),
  draft: text('draft').default(''),
  gt: integer('gt').default(0),
  nt: integer('nt').default(0),
  dwt: integer('dwt').default(0),
  mainEngine: text('main_engine').default(''),
  auxiliaryEngines: text('auxiliary_engines').default(''),
  propellerType: text('propeller_type').default(''),
  customParticulars: jsonb('custom_particulars').$type<CustomParticular[]>().default([]),
  isArchived: boolean('is_archived').notNull().default(false),
  archivedAt: timestamp('archived_at'),
  archiveReason: text('archive_reason'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const certificates = pgTable('certificates', {
  id: serial('id').primaryKey(),
  vesselId: integer('vessel_id')
    .references(() => vessels.id)
    .notNull(),
  category: text('category').notNull(), // 'CATEGORY_A_FLAG' | 'CATEGORY_B_CLASS' | 'CATEGORY_C_MANUAL'
  certificateName: text('certificate_name').notNull(),
  certificateNumber: text('certificate_number').notNull(),
  classificationSociety: text('classification_society').notNull(),
  issuingAuthority: text('issuing_authority').notNull(),
  issueDate: text('issue_date').notNull(),
  expiryDate: text('expiry_date').notNull(),
  status: text('status').notNull(), // 'Full Term' | 'Short Term' | 'Interim'
  surveyType: text('survey_type').notNull(), // 'Annual' | 'Intermediate' | 'N/A'
  surveyWindowStart: text('survey_window_start'),
  surveyWindowEnd: text('survey_window_end'),
  intermediateDueDate: text('intermediate_due_date'),
  remarks: text('remarks').default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  isArchived: boolean('is_archived').notNull().default(false),
  archiveReason: text('archive_reason'),
  archivedAt: timestamp('archived_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const surveys = pgTable('surveys', {
  id: serial('id').primaryKey(),
  vesselId: integer('vessel_id')
    .references(() => vessels.id)
    .notNull(),
  certificateId: integer('certificate_id').references(() => certificates.id),
  surveyName: text('survey_name').notNull(),
  scopeOfSurvey: text('scope_of_survey').notNull(),
  surveyStartDate: text('survey_start_date').notNull(),
  surveyEndDate: text('survey_end_date').notNull(),
  surveyLocation: text('survey_location').notNull(),
  surveyorName: text('surveyor_name').notNull(),
  classificationSociety: text('classification_society').notNull(),
  status: text('status').notNull().default('Planned'), // 'Planned' | 'In Progress' | 'Completed' | 'Overdue'
  isArchived: boolean('is_archived').notNull().default(false),
  archiveReason: text('archive_reason'),
  archivedAt: timestamp('archived_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const dryDocks = pgTable('dry_docks', {
  id: serial('id').primaryKey(),
  vesselId: integer('vessel_id')
    .references(() => vessels.id)
    .notNull(),
  recordType: text('record_type').notNull(), // 'History' | 'Planned'
  shipyard: text('shipyard').notNull(),
  location: text('location').default(''),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  scope: text('scope').notNull(),
  performedSurveys: text('performed_surveys').default(''),
  remarks: text('remarks').default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const remarks = pgTable('remarks', {
  id: serial('id').primaryKey(),
  vesselId: integer('vessel_id')
    .references(() => vessels.id)
    .notNull(),
  remarkNo: text('remark_no').notNull(),
  remarkTitle: text('remark_title').default(''),
  conventionCode: text('convention_code').default('ISM'),
  referenceClause: text('reference_clause').default(''),
  requiredStandard: text('required_standard').default(''),
  ncnDescription: text('ncn_description').default(''),
  objectiveEvidence: text('objective_evidence').default(''),
  auditorRemark: text('auditor_remark').default(''),
  inspectionPort: text('inspection_port').default(''),
  inspectionDate: text('inspection_date').default(''),
  raisedDate: text('raised_date').notNull(),
  description: text('description').notNull(),
  rootCause: text('root_cause').notNull(),
  dueDate: text('due_date').notNull(),
  status: text('status').notNull().default('Open'), // 'Open' | 'Rectified within 30 days' | 'Rectify within 14 days' | 'Rectify before departure' | 'Next Port' | 'Closed'
  closureDate: text('closure_date'),
  evidence: text('evidence'),
  closingComments: text('closing_comments'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  vesselId: integer('vessel_id').references(() => vessels.id),
  certificateId: integer('certificate_id').references(() => certificates.id),
  remarkId: integer('remark_id').references(() => remarks.id),
  surveyId: integer('survey_id').references(() => surveys.id),
  fileName: text('file_name').notNull(),
  fileType: text('file_type').notNull(), // 'PDF' | 'DOCX' | 'XLSX' | 'JPG' | 'PNG'
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size').notNull(),
  storageProvider: text('storage_provider').notNull().default('postgres'), // 'gcs' | 'postgres'
  storageBucket: text('storage_bucket').default(''),
  storageKey: text('storage_key').default(''),
  dataBase64: text('data_base64'),
  uploadedBy: text('uploaded_by').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  userEmail: text('user_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id'),
  details: text('details').notNull(),
  ipAddress: text('ip_address').default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const emailLogs = pgTable('email_logs', {
  id: serial('id').primaryKey(),
  recipientEmail: text('recipient_email').notNull(),
  subject: text('subject').notNull(),
  reportType: text('report_type').notNull(),
  vesselId: integer('vessel_id').references(() => vessels.id),
  messageBody: text('message_body').notNull(),
  sentBy: text('sent_by').notNull(),
  sentAt: timestamp('sent_at').defaultNow(),
});

// Relations
export const vesselsRelations = relations(vessels, ({ one, many }) => ({
  ownerCompany: one(companies, {
    fields: [vessels.ownerCompanyId],
    references: [companies.id],
  }),
  managerCompany: one(companies, {
    fields: [vessels.managerCompanyId],
    references: [companies.id],
  }),
  certificates: many(certificates),
  surveys: many(surveys),
  dryDocks: many(dryDocks),
  remarks: many(remarks),
  documents: many(documents),
}));

export const certificatesRelations = relations(certificates, ({ one, many }) => ({
  vessel: one(vessels, {
    fields: [certificates.vesselId],
    references: [vessels.id],
  }),
  surveys: many(surveys),
  documents: many(documents),
}));

export const surveysRelations = relations(surveys, ({ one }) => ({
  vessel: one(vessels, {
    fields: [surveys.vesselId],
    references: [vessels.id],
  }),
  certificate: one(certificates, {
    fields: [surveys.certificateId],
    references: [certificates.id],
  }),
}));

export const dryDocksRelations = relations(dryDocks, ({ one }) => ({
  vessel: one(vessels, {
    fields: [dryDocks.vesselId],
    references: [vessels.id],
  }),
}));

export const remarksRelations = relations(remarks, ({ one }) => ({
  vessel: one(vessels, {
    fields: [remarks.vesselId],
    references: [vessels.id],
  }),
}));
