import { z } from 'zod';
import { collection } from '../records/collection';
import { ATTENDANCE_STATUSES, DOC_STATUSES } from './fields';

/**
 * Many-valued parts of the student record, in the existing `records` table (RLS on, service role only).
 * Ids are deterministic (student + date / exam / kind) so imports upsert instead of duplicating.
 */
const sid = z.string().min(1).max(80);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const t = (n: number) => z.string().max(n).nullable().default(null);

/** 1.16: one row per student per day. id = `${studentId}:${date}` */
export const srAttendance = collection({
  name: 'sr_attendance',
  schema: z.object({
    attId: t(40), studentId: sid, date: isoDate, academicYear: t(20), campus: t(40), cls: t(10), section: t(10),
    status: z.enum(ATTENDANCE_STATUSES), type: t(60), checkIn: t(10), checkOut: t(10), markedBy: t(120), remarks: t(300),
    alerted: z.boolean().default(false), isTest: z.boolean().default(false),
  }),
  k1: (d) => d.studentId,
  k2: (d) => d.date,
});

/** 1.20: exams master. id = examId */
export const srExams = collection({
  name: 'sr_exams',
  schema: z.object({
    examId: z.string().min(2).max(40), name: z.string().min(2).max(120), kind: z.enum(['IPE', 'Competitive']), date: isoDate,
    maxPerSubject: z.number().min(1).max(1000), subjectsMPC: z.array(z.string().max(30)).max(6), subjectsBiPC: z.array(z.string().max(30)).max(6),
    published: z.boolean().default(true), isTest: z.boolean().default(false),
  }),
  k1: (d) => d.kind,
  k2: (d) => d.date,
});

/** 1.17 / 1.18: one row per student per exam. id = `${studentId}:${examId}`. Totals, %, status and rank are computed. */
export const srResults = collection({
  name: 'sr_results',
  schema: z.object({
    resultId: t(40), examId: z.string().max(40), studentId: sid,
    marks: z.object({ Maths: z.number().min(0).max(1000).nullable(), Physics: z.number().min(0).max(1000).nullable(), Chemistry: z.number().min(0).max(1000).nullable(), Botany: z.number().min(0).max(1000).nullable(), Zoology: z.number().min(0).max(1000).nullable() }).partial(),
    absent: z.boolean().default(false), remarks: t(300), enteredBy: t(120), isTest: z.boolean().default(false),
  }),
  k1: (d) => d.studentId,
  k2: (d) => d.examId,
});

export const DOC_KINDS = ['ssc_memo', 'ssc_tc', 'aadhaar', 'photo', 'birth', 'study', 'other'] as const;
export const DOC_LABELS: Record<(typeof DOC_KINDS)[number], string> = { ssc_memo: 'SSC Marks Memo', ssc_tc: 'SSC Transfer Certificate', aadhaar: 'Aadhaar', photo: 'Student Photo', birth: 'Birth Certificate', study: 'Study Certificate', other: 'Other Documents' };
/** 1.15: id = `${studentId}:${kind}` (other documents: `${studentId}:other:<n>`). Aadhaar: file + last 4 digits only. */
export const srDocuments = collection({
  name: 'sr_documents',
  schema: z.object({
    studentId: sid, kind: z.enum(DOC_KINDS), title: t(160), status: z.enum(DOC_STATUSES), path: t(300), fileName: t(200), mime: t(60),
    aadhaarLast4: z.string().regex(/^\d{4}$/).nullable().default(null), verifiedBy: t(120), verifiedAt: t(30), note: t(300),
    uploadedAt: t(30), uploadedBy: t(120), isTest: z.boolean().default(false),
  }),
  k1: (d) => d.studentId,
  k2: (d) => d.kind,
});

/** Change history, field by field (old → new, who, when), plus create / delete / restore / payment events. */
export const srHistory = collection({
  name: 'sr_history',
  schema: z.object({
    studentId: sid, section: z.string().max(40), field: z.string().max(60), action: z.enum(['create', 'update', 'delete', 'restore', 'purge', 'import', 'payment', 'payment_delete', 'document', 'attendance', 'marks', 'password', 'correction_request', 'view']),
    old: z.string().max(2000).nullable(), new: z.string().max(2000).nullable(), by: z.string().max(120), byId: z.string().max(80).nullable(), at: z.string(),
  }),
  k1: (d) => d.studentId,
  k2: (d) => d.at,
});

/** Accounts settings: term due dates; "as of" for fee calculations is today. id = 'fees' */
export const srSettings = collection({
  name: 'sr_settings',
  schema: z.object({ termDates: z.tuple([isoDate, isoDate, isoDate]), receiptPrefix: z.string().max(30).default('BJC/RCPT'), updatedBy: t(120) }),
});

/** Who opened sensitive tabs (fees, documents, medical) and every export. */
export const srAccessLog = collection({
  name: 'sr_access_log',
  schema: z.object({ studentId: z.string().max(80).nullable(), what: z.string().max(80), by: z.string().max(120), byId: z.string().max(80).nullable(), role: z.string().max(40), at: z.string() }),
  k1: (d) => d.studentId,
  k2: (d) => d.what,
});

/** Student "request a correction" → admin office queue. */
export const srCorrections = collection({
  name: 'sr_corrections',
  schema: z.object({ studentId: sid, field: z.string().max(120), message: z.string().min(5).max(1000), status: z.enum(['open', 'done', 'rejected']), by: z.string().max(120), at: z.string(), decidedBy: t(120), decidedAt: t(30), reply: t(500) }),
  k1: (d) => d.studentId,
  k2: (d) => d.status,
});

/** Saved list views (filters + columns) per staff member. */
export const srViews = collection({
  name: 'sr_views',
  schema: z.object({ staffId: z.string().max(80), name: z.string().min(1).max(60), query: z.string().max(1000) }),
  k1: (d) => d.staffId,
});

/** Access settings set by the Super Admin. id = 'access' */
export const srAccess = collection({
  name: 'sr_access_settings',
  schema: z.object({ facultyOwnSectionsOnly: z.boolean().default(false), updatedBy: z.string().max(120).nullable().default(null), updatedAt: z.string().nullable().default(null) }),
});

/** The last students each staff member opened (Students page → "Recently opened"). id = `${staffId}:${studentId}` */
export const srRecent = collection({
  name: 'sr_recent',
  schema: z.object({ staffId: z.string().max(80), studentId: z.string().max(80), collegeId: z.string().max(40), name: z.string().max(120), at: z.string() }),
  k1: (d) => d.staffId,
  k2: (d) => d.at,
});