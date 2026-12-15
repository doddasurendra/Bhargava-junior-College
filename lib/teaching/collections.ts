import { z } from 'zod';
import { collection } from '../records/collection';

/**
 * Teaching Staff publishing (notes & study material, Daily Practice Papers) and what reaches the student app.
 * Stored in the shared record store (production: the `records` table, RLS on with no policies, service role
 * only; local: the JSON file store), so every rule (who may publish to whom, who may see what) is enforced in
 * lib/teaching/service.ts on the server.
 */
const id = z.string().min(1).max(120);
const text = (max: number) => z.string().trim().min(1).max(max);
const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);
const iso = z.string().min(10).max(40);

/** A stored file in the private `study-material` bucket (or .data/uploads locally). */
export const fileRef = z.object({ key: z.string().min(1).max(300), name: z.string().min(1).max(200), mime: z.string().max(120), size: z.number().int().min(0).max(52_428_800) });
export type FileRef = z.infer<typeof fileRef>;

/** Who gets an item: concrete sections and/or individual students (a stream is resolved to sections when saved). */
export const target = z.object({ batchIds: z.array(id).max(40).default([]), studentIds: z.array(id).max(300).default([]), stream: z.enum(['MPC', 'BiPC']).nullable().default(null) });
export type Target = z.infer<typeof target>;

export const ITEM_STATUS = ['draft', 'published', 'unpublished'] as const;
export type ItemStatus = (typeof ITEM_STATUS)[number];

export const MATERIAL_TYPES = ['notes', 'ppt', 'pdf', 'video', 'formula', 'assignment'] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

/** Notes & study material. Visible to a student only when published, due (publishAt), not hidden and targeted. */
export const studyItems = collection({
  name: 'study_items',
  schema: z.object({
    title: text(160),
    subject: text(40),
    chapter: z.string().trim().max(120).default(''),
    topic: z.string().trim().max(160).default(''),
    type: z.enum(MATERIAL_TYPES),
    files: z.array(fileRef).max(10).default([]),
    links: z.array(z.string().regex(/^https:\/\/[^\s<>"']+$/, 'Use an https:// link').max(500)).max(5).default([]),
    description: optText(2000),
    target,
    status: z.enum(ITEM_STATUS),
    /** ISO instant; null = when published. A future time = scheduled. */
    publishAt: iso.nullable().default(null),
    /** set when students were told (in-app notification, push, live refresh): once per publish */
    releasedAt: iso.nullable().default(null),
    hidden: z.boolean().default(false),
    hiddenBy: z.string().max(80).nullable().default(null),
    createdBy: id,
    updatedAt: iso,
  }),
  k1: (d) => d.createdBy,
  k2: (d) => d.status,
});

/** "Seen by 34 of 40": one row per student per item (id = itemId:studentId). */
export const studyItemViews = collection({
  name: 'study_item_views',
  schema: z.object({ itemId: id, studentId: id, at: iso }),
  k1: (d) => d.itemId,
  k2: (d) => d.studentId,
});

export const DPP_QTYPES = ['mcq_single', 'mcq_multi', 'numerical', 'short'] as const;
export type DppQType = (typeof DPP_QTYPES)[number];
export const dppQuestion = z.object({
  id: z.string().min(1).max(40),
  type: z.enum(DPP_QTYPES),
  /** may be empty for a paper DPP ("Question 3 in the paper") */
  text: z.string().trim().max(3000).default(''),
  options: z.array(z.string().trim().max(500)).max(6).default([]),
  /** correct option indexes (MCQ) */
  answer: z.array(z.number().int().min(0).max(5)).max(6).default([]),
  /** numerical answer and allowed difference */
  value: z.number().nullable().default(null),
  tolerance: z.number().min(0).max(1000).default(0),
  marks: z.number().min(0).max(100),
  negative: z.number().min(0).max(100).default(0),
  solution: z.string().trim().max(3000).default(''),
  /** short answer: what earns the marks (shown to the teacher while marking) */
  rubric: z.string().trim().max(1000).default(''),
  chapter: z.string().trim().max(120).default(''),
});
export type DppQuestion = z.infer<typeof dppQuestion>;

export const dpps = collection({
  name: 'dpps',
  schema: z.object({
    title: text(160),
    subject: text(40),
    chapter: z.string().trim().max(120).default(''),
    topic: z.string().trim().max(160).default(''),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    dueAt: iso,
    target,
    /** paper = uploaded PDF/image + answer key grid; built = questions written in the app */
    mode: z.enum(['paper', 'built']),
    paperFiles: z.array(fileRef).max(5).default([]),
    keyFiles: z.array(fileRef).max(5).default([]),
    questions: z.array(dppQuestion).max(100).default([]),
    timeLimitMin: z.number().int().min(1).max(300).nullable().default(null),
    solutionsWhen: z.enum(['after_due', 'immediately']).default('after_due'),
    status: z.enum(ITEM_STATUS),
    publishAt: iso.nullable().default(null),
    releasedAt: iso.nullable().default(null),
    hidden: z.boolean().default(false),
    hiddenBy: z.string().max(80).nullable().default(null),
    /** short answers marked and released ("Publish marks"); MCQ/numerical scores show at once */
    marksPublished: z.boolean().default(false),
    createdBy: id,
    updatedAt: iso,
  }),
  k1: (d) => d.createdBy,
  k2: (d) => d.status,
});

const answer = z.object({ choice: z.array(z.number().int().min(0).max(5)).max(6).optional(), value: z.number().nullable().optional(), text: z.string().max(3000).optional() });
export type DppAnswer = z.infer<typeof answer>;
export const dppSubmissions = collection({
  name: 'dpp_submissions',
  schema: z.object({
    dppId: id,
    studentId: id,
    batchId: z.string().max(120).nullable().default(null),
    startedAt: iso,
    submittedAt: iso.nullable().default(null),
    answers: z.record(answer).default({}),
    /** per question: marks given (auto for MCQ/numerical, teacher for short answers; null = not marked yet) */
    scores: z.record(z.number().nullable()).default({}),
    score: z.number().default(0),
    max: z.number().min(0).default(0),
    late: z.boolean().default(false),
    markedBy: z.string().max(80).nullable().default(null),
  }),
  k1: (d) => d.dppId,
  k2: (d) => d.studentId,
});

/**
 * In-app notifications ("New for you", the badge, and the text of each push). audience: the student, or the
 * parents of that student (parents only get results, absences and the DPP-missed summary).
 */
export const NOTE_KINDS = ['material', 'dpp', 'result', 'dpp_marks', 'attendance', 'dpp_missed', 'reminder', 'mentor'] as const;
export const appNotifications = collection({
  name: 'app_notifications',
  schema: z.object({
    audience: z.enum(['student', 'parent']),
    studentId: id,
    kind: z.enum(NOTE_KINDS),
    title: text(200),
    href: z.string().max(300),
    ref: z.string().max(200),
    at: iso,
    readAt: iso.nullable().default(null),
  }),
  k1: (d) => `${d.audience}:${d.studentId}`,
  k2: (d) => d.at,
});

/** Web Push subscriptions, per app profile (student or the parent of a student). id = hash of the endpoint. */
export const pushSubscriptions = collection({
  name: 'push_subscriptions',
  schema: z.object({
    audience: z.enum(['student', 'parent']),
    studentId: id,
    phone: z.string().max(20).nullable().default(null),
    endpoint: z.string().url().max(1000),
    keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
    at: iso,
  }),
  k1: (d) => `${d.audience}:${d.studentId}`,
  k2: (d) => d.at,
});

/** Who published, edited, unpublished, deleted or hid what, and to whom. */
export const teachingAudit = collection({
  name: 'teaching_audit',
  schema: z.object({
    actorId: z.string().max(80),
    role: z.string().max(40),
    action: z.enum(['create', 'edit', 'publish', 'schedule', 'unpublish', 'delete', 'hide', 'unhide', 'publish_results', 'publish_marks', 'remind', 'mark_attendance', 'enter_marks']),
    kind: z.enum(['material', 'dpp', 'test', 'attendance', 'note', 'remark']),
    itemId: z.string().max(120),
    title: z.string().max(240),
    to: z.string().max(500),
    at: iso,
  }),
  k1: (d) => d.itemId,
  k2: (d) => d.at,
});

/** Subject remark per student per exam, and the class teacher's overall remark (subject = '*'). id = testId:studentId:subject */
export const reportRemarks = collection({
  name: 'report_remarks',
  schema: z.object({ testId: id, studentId: id, subject: z.string().max(40), remark: z.string().trim().min(1).max(500), by: z.string().max(80), at: iso }),
  k1: (d) => d.testId,
  k2: (d) => d.studentId,
});
