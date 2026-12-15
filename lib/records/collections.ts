import { z } from 'zod';
import { collection } from './collection';

/** Every collection in the record store, with its schema and index keys. */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-06-01');
const month = z.string().regex(/^\d{4}-\d{2}$/, 'Use a month like 2027-01');
const text = (max: number) => z.string().trim().min(1).max(max);
const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);

// ---------------------------------------------------------------- management / marketing

/** Ad spend per source and month — cost per lead and source ROI on the dashboard (§8). */
/**
 * Marketing campaigns. Leads are attributed to a campaign when their touchpoint carries the campaign code as
 * utm_campaign (website / ads links), or — for offline campaigns — when their first source matches `source`
 * and they were created between the campaign dates.
 */
export const CAMPAIGN_CHANNELS = ['social_media', 'google_ads', 'school_outreach', 'newspaper', 'hoardings', 'sms_whatsapp', 'referral', 'events', 'other'] as const;
export const marketingCampaigns = collection({
  name: 'marketing_campaigns',
  schema: z.object({
    name: text(120),
    code: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,60}$/, 'Use letters, numbers, - or _ for the campaign code (as in utm_campaign).'),
    channel: z.enum(CAMPAIGN_CHANNELS),
    source: z.string().max(40).nullable().default(null),
    startDate: isoDate,
    endDate: isoDate.nullable().default(null),
    budget: z.coerce.number().min(0).max(100_000_000).default(0),
    targetLeads: z.coerce.number().int().min(0).max(1_000_000).default(0),
    targetAdmissions: z.coerce.number().int().min(0).max(100_000).default(0),
    createdBy: z.string().min(1).max(80),
  }),
  k1: (d) => d.code,
  k2: (d) => d.channel,
});

export const marketingSpend = collection({
  name: 'marketing_spend',
  schema: z.object({ source: text(40), month, amount: z.coerce.number().int().min(0).max(100_000_000), note: optText(200), enteredBy: z.string() }),
  k1: (d) => d.month,
  k2: (d) => d.source,
});

/** Staff AI assistant: every question asked, by whom and when, and which students it returned (§8.2 ai_query_audit). */
export const aiQueryAudit = collection({
  name: 'ai_query_audit',
  schema: z.object({
    actorId: z.string().min(1).max(80),
    role: z.string().max(40),
    query: z.string().trim().min(1).max(500),
    intent: z.string().max(40),
    resultCount: z.coerce.number().int().min(0),
    studentIds: z.array(z.string().max(80)).max(200),
    at: z.string(),
  }),
  k1: (d) => d.actorId,
  k2: (d) => d.at,
});

// ---------------------------------------------------------------- campus (official brochure, page 7)

/**
 * Which of the three campuses a family wants (and, after admission, where the student studies). One record per
 * lead, id = leadId; the student record uses its lead's. Kept here (not as a lead column) so it works the same
 * on the local store and Supabase without a migration.
 */
export const CAMPUS_VALUES = ['girls_bairamalguda', 'boys_kuntloor', 'day_lb_nagar'] as const;
export const campusPreferences = collection({
  name: 'campus_preferences',
  schema: z.object({ leadId: z.string().min(1).max(80), campus: z.enum(CAMPUS_VALUES), source: z.enum(['visit', 'crm']), setBy: z.string().max(80).nullable() }),
  k1: (d) => d.campus,
  k2: (d) => d.leadId,
});

// ---------------------------------------------------------------- academics (§9, §9A rows 3, 10–12, 15)

const id = z.string().min(1).max(80);
const time = z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM');
const url = z.union([z.string(), z.null()]).optional().transform((v, ctx) => {
  const t = typeof v === 'string' ? v.trim() : '';
  if (!t) return null;
  if (!/^(https:\/\/|\/)[^\s<>"']+$/.test(t)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Use an https:// link' });
    return z.NEVER;
  }
  return t;
});
export const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English', 'Sanskrit / Telugu', 'Mental Ability'] as const;

/** A batch / section. Capacity is capped by the CMS batch cap (max 40, §6.10). */
export const batches = collection({
  name: 'batches',
  schema: z.object({ name: text(40), program: text(40), year: z.coerce.number().int().min(1).max(2), section: text(4), capacity: z.coerce.number().int().min(1).max(40), classTeacherId: z.string().nullable(), studentIds: z.array(id).max(40), active: z.boolean() }),
  k1: (d) => d.program,
  k2: (d) => d.classTeacherId,
});

/** One timetable period. k1 = batch, k2 = faculty (so a teacher's own timetable is one lookup). */
export const timetable = collection({
  name: 'timetable',
  schema: z.object({ batchId: id, day: z.coerce.number().int().min(1).max(6), start: time, end: time, subject: text(40), facultyId: id, room: optText(20) }).refine((d) => d.start < d.end, 'The period must end after it starts'),
  k1: (d) => d.batchId,
  k2: (d) => d.facultyId,
});

export const EXAM_TYPES = ['unit_test', 'weekly', 'monthly', 'quarterly', 'half_yearly', 'pre_final', 'final', 'jee_main_practice', 'jee_advanced_practice', 'neet_practice', 'other'] as const;
export const EXAM_TYPE_LABEL: Record<(typeof EXAM_TYPES)[number], string> = { unit_test: 'Unit test', weekly: 'Weekly test', monthly: 'Monthly exam', quarterly: 'Quarterly exam', half_yearly: 'Half-yearly exam', pre_final: 'Pre-final exam', final: 'Final exam', jee_main_practice: 'JEE Main practice', jee_advanced_practice: 'JEE Advanced practice', neet_practice: 'NEET practice', other: 'Other test' };
/** half_day counts as half a day attended (Dec 2026, Teaching Staff attendance) */
export const ATTENDANCE = ['present', 'absent', 'late', 'leave', 'half_day'] as const;
/** One register per batch per day (per period if several are taken). */
export const attendance = collection({
  name: 'attendance',
  schema: z.object({
    batchId: id,
    date: isoDate,
    period: z.string().max(20).default('day'),
    marks: z.record(z.enum(ATTENDANCE)),
    /** optional per-student remark ("came at 9:40, bus late") */
    remarks: z.record(z.string().max(200)).default({}),
    markedBy: id,
    notifiedAbsent: z.array(id).default([]),
    /** every change to an already-saved register: who, when, which students from → to */
    corrections: z.array(z.object({ at: z.string(), by: id, changes: z.array(z.object({ studentId: id, from: z.string(), to: z.string() })) })).max(100).default([]),
  }),
  k1: (d) => d.batchId,
  k2: (d) => d.date,
});

/** Subject-wise (period) attendance: one register per batch, date and subject. Kept apart from the daily register so day totals never double-count. */
export const subjectAttendance = collection({
  name: 'subject_attendance',
  schema: z.object({
    batchId: id,
    date: isoDate,
    subject: text(40),
    marks: z.record(z.enum(ATTENDANCE)),
    remarks: z.record(z.string().max(200)).default({}),
    markedBy: id,
    corrections: z.array(z.object({ at: z.string(), by: id, changes: z.array(z.object({ studentId: id, from: z.string(), to: z.string() })) })).max(100).default([]),
  }),
  k1: (d) => d.batchId,
  k2: (d) => d.date,
});

/** A teacher's request to correct an older register (beyond the self-correction window); an academic head decides. */
export const attendanceCorrections = collection({
  name: 'attendance_corrections',
  schema: z.object({
    kind: z.enum(['day', 'subject']),
    batchId: id,
    date: isoDate,
    subject: z.string().max(40).nullable().default(null),
    changes: z.array(z.object({ studentId: id, from: z.string(), to: z.enum(ATTENDANCE) })).min(1).max(200),
    reason: z.string().trim().min(3).max(300),
    requestedBy: id,
    requestedAt: z.string(),
    status: z.enum(['pending', 'approved', 'rejected']),
    decidedBy: id.nullable().default(null),
    decidedAt: z.string().nullable().default(null),
    note: z.string().max(300).nullable().default(null),
  }),
  k1: (d) => d.status,
  k2: (d) => d.batchId,
});

/**
 * What a teacher sent to parents from a register or a test ("Send … to parents on WhatsApp"). The outbox row
 * carries the live delivery status (webhook); this links it to the batch/date or test. k1 = ref, k2 = student.
 */
export const parentNotifications = collection({
  name: 'parent_notifications',
  schema: z.object({ kind: z.enum(['attendance', 'marks']), ref: z.string().max(120), studentId: id, phone: z.string().max(20), outboxId: z.string().nullable(), result: z.string().max(20), reason: z.string().max(300).nullable().default(null), sentBy: id, at: z.string() }),
  k1: (d) => d.ref,
  k2: (d) => d.studentId,
});

export const MATERIAL_KINDS =['notes', 'dpp', 'assignment', 'recording', 'live'] as const;
export const materials = collection({
  name: 'materials',
  schema: z.object({ batchId: id, subject: text(40), title: text(140), kind: z.enum(MATERIAL_KINDS), url, dueDate: isoDate.nullable().optional().transform((v) => v ?? null), uploadedBy: id }),
  k1: (d) => d.batchId,
  k2: (d) => d.kind,
});

/** A JEE/NEET-pattern test (online with questions, or offline with marks entry). */
const question = z.object({ id: id, subject: text(40), chapter: text(80), topic: z.string().max(120).default(''), text: text(2000), options: z.array(text(500)).length(4), answer: z.coerce.number().int().min(0).max(3), marks: z.coerce.number().min(0).max(10), negative: z.coerce.number().min(0).max(5) });
export const tests = collection({
  name: 'tests',
  schema: z.object({
    batchId: id,
    title: text(140),
    date: isoDate,
    mode: z.enum(['online', 'offline']),
    durationMin: z.coerce.number().int().min(5).max(240),
    maxMarks: z.coerce.number().min(1).max(1000),
    subjects: z.array(text(40)).min(1).max(6),
    /** unit test, weekly, monthly, quarterly, half-yearly, pre-final, final, JEE / NEET practice */
    examType: z.enum(EXAM_TYPES).default('other'),
    questions: z.array(question).max(200).default([]),
    published: z.boolean(),
    /** subjects a teacher has published ("Publish results"); the whole test is published when all are */
    publishedSubjects: z.array(text(40)).max(6).default([]),
    createdBy: id,
  }),
  k1: (d) => d.batchId,
  k2: (d) => d.date,
});
export type Question = z.infer<typeof question>;

/** A student's result in a test (submitted online, or entered by faculty). */
export const testResults = collection({
  name: 'test_results',
  schema: z.object({
    testId: id,
    studentId: id,
    score: z.number().min(-1000).max(1000),
    max: z.number().min(1).max(1000),
    bySubject: z.record(z.number()),
    byChapter: z.record(z.object({ right: z.number(), wrong: z.number(), skipped: z.number() })).default({}),
    answers: z.record(z.number().int().min(-1).max(3)).default({}),
    secondsPerQuestion: z.record(z.number().min(0)).default({}),
    startedAt: z.string().nullable().default(null),
    submittedAt: z.string(),
    enteredBy: z.string().nullable().default(null),
    /** subjects the student was absent for ("AB" in the marks grid); left out of ranks */
    absentSubjects: z.array(z.string().max(40)).max(6).default([]),
  }),
  k1: (d) => d.testId,
  k2: (d) => d.studentId,
});

/** Where a doubt came in (multi-channel doubts). Older records without a channel are from the app. */
export const DOUBT_CHANNELS = ['app', 'whatsapp', 'phone', 'in_person', 'web_chat'] as const;
export const doubts = collection({
  name: 'doubts',
  schema: z.object({ studentId: id, batchId: id, subject: text(40), text: text(2000), imageUrl: url, status: z.enum(['open', 'answered']), answer: optText(4000), answeredBy: z.string().nullable(), answeredAt: z.string().nullable(), channel: z.enum(DOUBT_CHANNELS).default('app'), loggedBy: z.string().nullable().default(null) }),
  k1: (d) => d.studentId,
  k2: (d) => d.subject,
});

/** Notices and circulars. audience: all | students | parents | staff | batch:<id> */
export const notices = collection({
  name: 'notices',
  schema: z.object({ title: text(140), body: text(4000), audience: z.string().regex(/^(all|students|parents|staff|batch:.+)$/), date: isoDate, publishedBy: id, attachmentUrl: url }),
  k1: (d) => d.audience,
  k2: (d) => d.date,
});

/** Homework and assignments per batch (Gurukul back office). */
export const homework = collection({
  name: 'homework',
  schema: z.object({ batchId: id, subject: text(40), title: text(140), details: optText(2000), dueOn: isoDate, setBy: id, setOn: isoDate }),
  k1: (d) => d.batchId,
  k2: (d) => d.dueOn,
});

/** A student's submission for one homework / assignment. One per student per homework (resubmitting updates it until reviewed). */
export const homeworkSubmissions = collection({
  name: 'homework_submissions',
  schema: z.object({
    homeworkId: id,
    studentId: id,
    batchId: id,
    answer: text(4000),
    linkUrl: url,
    submittedAt: z.string(),
    late: z.boolean(),
    status: z.enum(['submitted', 'reviewed']),
    grade: optText(20),
    feedback: optText(1000),
    reviewedBy: z.string().nullable().default(null),
    reviewedAt: z.string().nullable().default(null),
  }),
  k1: (d) => d.homeworkId,
  k2: (d) => d.studentId,
});

// ---------------------------------------------------------------- practice (Eduten-style)

const difficulty = z.enum(['easy', 'medium', 'hard']);

/** One answered practice question. */
export const practiceAttempts = collection({
  name: 'practice_attempts',
  schema: z.object({ studentId: id, batchId: z.string().max(80).nullable(), questionId: text(40), chosen: z.number().int().min(0).max(3), correct: z.boolean(), subject: text(40), chapter: text(80), difficulty, misconception: z.string().max(200).nullable(), xp: z.number().int().min(0).max(100), date: isoDate, setId: z.string().max(80).nullable() }),
  k1: (d) => d.studentId,
  k2: (d) => d.batchId,
});

/** A student's weekly goal. */
export const practiceGoals = collection({
  name: 'practice_goals',
  schema: z.object({ studentId: id, weekStart: isoDate, questions: z.coerce.number().int().min(5).max(500), accuracy: z.coerce.number().int().min(10).max(100), chapters: z.array(text(80)).max(10).default([]) }),
  k1: (d) => d.studentId,
  k2: (d) => d.weekStart,
});

/** Weekly program item for a batch, optionally for a group of students at one difficulty (differentiation). */
export const practiceSets = collection({
  name: 'practice_sets',
  schema: z.object({ batchId: id, weekStart: isoDate, subject: text(40), chapter: text(80), difficulty, studentIds: z.array(id).max(40), count: z.coerce.number().int().min(3).max(30), createdBy: id }),
  k1: (d) => d.batchId,
  k2: (d) => d.weekStart,
});

/** Lesson plan rows per batch, with progress. */
export const lessonPlans = collection({
  name: 'lesson_plans',
  schema: z.object({ batchId: id, subject: text(40), topic: text(140), date: isoDate, status: z.enum(['planned', 'done']), notes: optText(500), createdBy: id }),
  k1: (d) => d.batchId,
  k2: (d) => d.date,
});

/** Progress report a teacher shared with the parent in one click. */
export const parentReports = collection({
  name: 'parent_reports',
  schema: z.object({ studentId: id, text: text(2000), sharedBy: id, at: z.string() }),
  k1: (d) => d.studentId,
  k2: (d) => d.at,
});

/** Syllabus coverage: one row per batch + subject + chapter (chapters come from the practice bank's map). */
export const syllabusProgress = collection({
  name: 'syllabus_progress',
  schema: z.object({ batchId: id, subject: text(40), chapter: text(80), status: z.enum(['not_started', 'in_progress', 'done']), updatedBy: id, date: isoDate }),
  k1: (d) => d.batchId,
  k2: (d) => `${d.subject}|${d.chapter}`,
});

/** Leave application a parent submits for their child (day scholars; hostellers use out-pass). */
export const studentLeave = collection({
  name: 'student_leave',
  schema: z.object({ studentId: id, from: isoDate, to: isoDate, reason: text(500), requestedBy: z.string().max(20), status: z.enum(['pending', 'approved', 'rejected']), decidedBy: z.string().nullable(), note: optText(300) }),
  k1: (d) => d.studentId,
  k2: (d) => d.status,
});

/** Events calendar: exams, PTMs, holidays, celebrations. */
export const events = collection({
  name: 'events',
  schema: z.object({ title: text(140), date: isoDate, endDate: z.union([isoDate, z.literal(''), z.null()]).optional().transform((v) => v || null), kind: z.enum(['exam', 'ptm', 'holiday', 'event', 'deadline']), audience: z.enum(['all', 'students', 'parents', 'staff']), location: optText(120), note: optText(1000), createdBy: id }),
  k1: (d) => d.kind,
  k2: (d) => d.date,
});

/** Library catalogue and loans. */
export const libraryBooks = collection({
  name: 'library_books',
  schema: z.object({ title: text(160), author: optText(120), subject: optText(60), isbn: optText(20), shelf: optText(20), copies: z.coerce.number().int().min(1).max(500) }),
  k1: (d) => d.subject,
  k2: (d) => d.isbn,
});

export const libraryLoans = collection({
  name: 'library_loans',
  schema: z.object({ bookId: id, studentId: id, issuedOn: isoDate, dueOn: isoDate, returnedOn: isoDate.nullable(), issuedBy: id }),
  k1: (d) => d.bookId,
  k2: (d) => d.studentId,
});

// ---------------------------------------------------------------- mentoring & wellbeing (§6.5, §9A row 12)

/** 1 mentor per 20 students. */
export const mentorships = collection({ name: 'mentorships', schema: z.object({ mentorId: id, studentId: id }), k1: (d) => d.mentorId, k2: (d) => d.studentId });

/**
 * One-to-one mentor meetings. Scheduled by the mentor, or requested by the student and then scheduled. The outcome is
 * private to mentoring staff unless the mentor shares it with the family.
 */
export const MEETING_MODES = ['in_person', 'online', 'phone'] as const;
export const mentorMeetings = collection({
  name: 'mentor_meetings',
  schema: z.object({
    studentId: id,
    mentorId: id,
    date: isoDate.nullable(),
    time: z.string().regex(/^\d{2}:\d{2}$/, 'Use a time like 16:30').nullable(),
    mode: z.enum(MEETING_MODES).default('in_person'),
    agenda: z.string().trim().max(300).default(''),
    status: z.enum(['requested', 'scheduled', 'held', 'missed', 'cancelled']),
    requestedBy: z.enum(['mentor', 'student']),
    outcome: z.string().trim().max(1000).nullable().default(null),
    shareWithParent: z.boolean().default(false),
  }),
  k1: (d) => d.mentorId,
  k2: (d) => d.studentId,
});

export const mentorNotes = collection({
  name: 'mentor_notes',
  schema: z.object({ studentId: id, mentorId: id, date: isoDate, kind: z.enum(['one_to_one', 'note', 'parent_call']), note: text(2000), shareWithParent: z.boolean(), /** default off = private to staff */ shareWithStudent: z.boolean().default(false) }),
  k1: (d) => d.studentId,
  k2: (d) => d.date,
});

/** Monthly check-in. 1 = very stressed … 5 = doing well. Low scores trigger a private parent call, never a public list. */
export const wellbeing = collection({
  name: 'wellbeing',
  schema: z.object({ studentId: id, month, stress: z.coerce.number().int().min(1).max(5), sleep: z.coerce.number().int().min(1).max(5), note: optText(1000), recordedBy: id, followUp: z.enum(['none', 'parent_call', 'counsellor']).default('none') }),
  k1: (d) => d.studentId,
  k2: (d) => d.month,
});

export const discipline = collection({
  name: 'discipline',
  schema: z.object({ studentId: id, date: isoDate, note: text(1000), action: optText(300), recordedBy: id }),
  k1: (d) => d.studentId,
  k2: (d) => d.date,
});

// ---------------------------------------------------------------- PTM & parent ↔ teacher messages (§6.11)

export const ptmSlots = collection({
  name: 'ptm_slots',
  schema: z.object({ staffId: id, date: isoDate, time, minutes: z.coerce.number().int().min(5).max(60), bookedBy: z.string().nullable(), studentId: z.string().nullable() }),
  k1: (d) => d.staffId,
  k2: (d) => d.date,
});

/** One message. Thread = student × staff member. */
export const messages = collection({
  name: 'messages',
  schema: z.object({ studentId: id, staffId: id, from: z.enum(['parent', 'staff']), fromPhone: z.string().nullable(), text: text(2000), readAt: z.string().nullable() }),
  k1: (d) => d.studentId,
  k2: (d) => d.staffId,
});

// ---------------------------------------------------------------- hostel (§3.4, §9A row 13)

export const hostelRooms = collection({
  name: 'hostel_rooms',
  schema: z.object({ block: z.enum(['boys', 'girls']), room: text(10), ac: z.boolean(), capacity: z.coerce.number().int().min(1).max(6), studentIds: z.array(id).max(6) }),
  k1: (d) => d.block,
  k2: (d) => d.room,
});

/** Student → parent → warden. */
export const outpasses = collection({
  name: 'outpasses',
  schema: z.object({ studentId: id, from: z.string(), to: z.string(), reason: text(300), status: z.enum(['requested', 'parent_approved', 'approved', 'rejected', 'returned']), parentPhone: z.string().nullable(), parentAt: z.string().nullable(), wardenId: z.string().nullable(), wardenAt: z.string().nullable(), note: optText(300) }),
  k1: (d) => d.studentId,
  k2: (d) => d.status,
});

export const sickRoom = collection({
  name: 'sick_room',
  schema: z.object({ studentId: id, at: z.string(), complaint: text(300), action: text(300), doctorCalled: z.boolean(), parentInformed: z.boolean(), recordedBy: id }),
  k1: (d) => d.studentId,
  k2: (d) => d.at.slice(0, 10),
});

export const nightAttendance = collection({
  name: 'night_attendance',
  schema: z.object({ block: z.enum(['boys', 'girls']), date: isoDate, present: z.array(id), absent: z.array(id), markedBy: id }),
  k1: (d) => d.block,
  k2: (d) => d.date,
});

export const hostelComplaints = collection({
  name: 'hostel_complaints',
  schema: z.object({ studentId: z.string().nullable(), category: z.enum(['food', 'room', 'cleanliness', 'safety', 'other']), text: text(1000), status: z.enum(['open', 'resolved']), resolution: optText(500), by: id }),
  k1: (d) => d.status,
  k2: (d) => d.category,
});

/** Visitors (front desk and hostel) and student gate passes. */
export const visitorLog = collection({
  name: 'visitor_log',
  schema: z.object({ date: isoDate, name: text(80), phone: optText(20), purpose: text(200), studentId: z.string().nullable(), place: z.enum(['front_desk', 'hostel']), inAt: z.string(), outAt: z.string().nullable(), recordedBy: id, kind: z.enum(['visitor', 'gate_pass', 'parcel']) }),
  k1: (d) => d.date,
  k2: (d) => d.place,
});

// ---------------------------------------------------------------- transport (§9A row 14)

export const buses = collection({
  name: 'buses',
  schema: z.object({ route: text(60), busNo: text(20), driverName: text(80), driverPhone: optText(20), studentIds: z.array(id).max(80), location: z.object({ lat: z.number(), lng: z.number(), at: z.string() }).nullable() }),
  k1: (d) => d.route,
  k2: (d) => d.busNo,
});

export const busAttendance = collection({
  name: 'bus_attendance',
  schema: z.object({ busId: id, date: isoDate, trip: z.enum(['pickup', 'drop']), present: z.array(id), markedBy: id }),
  k1: (d) => d.busId,
  k2: (d) => d.date,
});

// ---------------------------------------------------------------- accounts (§9A row 9)

/** Instalment plan for a student (amounts in ₹). */
export const feeSchedules = collection({
  name: 'fee_schedules',
  schema: z.object({ studentId: id, leadId: id, items: z.array(z.object({ due: isoDate, amount: z.coerce.number().int().min(1).max(10_000_000), label: text(60) })).min(1).max(24), createdBy: id }),
  k1: (d) => d.studentId,
  k2: (d) => d.leadId,
});

/** Concession or refund requests with the approval chain of §9A.3. */
export const feeRequests = collection({
  name: 'fee_requests',
  schema: z.object({ kind: z.enum(['concession', 'refund']), leadId: id, amount: z.coerce.number().int().min(1).max(10_000_000), percentOfTuition: z.number().min(0).max(100).nullable(), reason: text(500), status: z.enum(['pending', 'approved', 'rejected']), level: z.enum(['slab', 'above']), requestedBy: id, decidedBy: z.string().nullable(), decidedAt: z.string().nullable(), note: optText(300) }),
  k1: (d) => d.status,
  k2: (d) => d.leadId,
});

// ---------------------------------------------------------------- admin office (§9A row 10)

export const certificates = collection({
  name: 'certificates',
  schema: z.object({ studentId: id, kind: z.enum(['tc', 'bonafide', 'study', 'conduct']), number: text(30), issuedAt: z.string(), issuedBy: id, purpose: optText(200), conduct: optText(40) }),
  k1: (d) => d.studentId,
  k2: (d) => d.kind,
});

// ---------------------------------------------------------------- staff

export const leaveRequests = collection({
  name: 'leave_requests',
  schema: z.object({ staffId: id, from: isoDate, to: isoDate, reason: text(300), status: z.enum(['pending', 'approved', 'rejected']), decidedBy: z.string().nullable() }).refine((d) => d.from <= d.to, 'The leave must end on or after it starts'),
  k1: (d) => d.staffId,
  k2: (d) => d.status,
});

/**
 * Roles a teacher or staff member may ask for on the public registration form. Leadership, Super Admin and
 * Developer accounts are never self-service: they are created by a Super Admin (or a Developer).
 */
export const SELF_REGISTER_ROLES = ['teaching_staff', 'academic_coordinator', 'admission_manager', 'telecaller', 'admission_counsellor', 'front_desk', 'admission_office', 'accounts', 'admin_office', 'hostel_warden', 'transport_incharge', 'data_executive', 'sports_coach', 'student_counsellor'] as const;
export const DEPARTMENTS = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'Languages', 'Exam cell', 'Admissions', 'Accounts', 'Administration', 'Hostel', 'Transport', 'Marketing', 'Sports', 'Counselling'] as const;

/** A teacher or staff member's request for an account. The sign-in identity exists; access starts only when approved. */
export const staffRegistrations = collection({
  name: 'staff_registrations',
  schema: z.object({
    identityId: id,
    fullName: text(80),
    email: z.string().trim().toLowerCase().email().max(254),
    phone: z.string().regex(/^\+91[6-9]\d{9}$/),
    employeeId: z.string().trim().min(2).max(30),
    department: text(40),
    designation: text(60),
    // requests made before Dec 2026 may say faculty / class_teacher: read as Teaching Staff
    requestedRole: z.preprocess((v) => (v === 'faculty' || v === 'class_teacher' ? 'teaching_staff' : v), z.enum(SELF_REGISTER_ROLES)),
    status: z.enum(['pending', 'approved', 'rejected']),
    decidedBy: z.string().nullable().default(null),
    decidedAt: z.string().nullable().default(null),
    decisionNote: optText(300),
    approvedRoles: z.array(z.string()).default([]),
  }),
  k1: (d) => d.email,
  k2: (d) => d.status,
});

/** Employment details shown on My profile (k1 = staff id). Private: the person, their approvers and HR roles only. */
export const staffProfiles = collection({
  name: 'staff_profiles',
  schema: z.object({ staffId: id, employeeId: z.string().trim().min(2).max(30), department: text(40), designation: text(60), joinedOn: isoDate.nullable().default(null) }),
  k1: (d) => d.staffId,
  k2: (d) => d.employeeId.toUpperCase(),
});

export const STAFF_ATTENDANCE = ['present', 'absent', 'half_day', 'leave'] as const;
/**
 * A staff member's own attendance, one row per person per day (k1 = staff id, k2 = date). Self check-in /
 * check-out sets `present`; the principal or admin office can correct it, and every correction is kept.
 */
export const staffAttendance = collection({
  name: 'staff_attendance',
  schema: z.object({
    staffId: id,
    date: isoDate,
    status: z.enum(STAFF_ATTENDANCE),
    checkIn: z.string().nullable().default(null),
    checkOut: z.string().nullable().default(null),
    source: z.enum(['self', 'admin']),
    markedBy: id,
    history: z.array(z.object({ at: z.string(), by: id, from: z.string().nullable(), to: z.string(), reason: z.string().max(300) })).max(50).default([]),
  }),
  k1: (d) => d.staffId,
  k2: (d) => d.date,
});

/** Counselling session record (§7.1 step 7). */
export const counselling = collection({
  name: 'counselling',
  schema: z.object({ leadId: id, counsellorId: id, programDiscussed: text(40), feesExplained: z.boolean(), scholarshipExplained: z.boolean(), concerns: optText(1000), decision: z.enum(['confirmed', 'pending', 'lost']), notes: optText(2000) }),
  k1: (d) => d.leadId,
  k2: (d) => d.counsellorId,
});

// ---------------------------------------------------------------- app side (§9A rows 17–20)

/** DPDP Act 2023 consent at first login (parents, students, applicants). */
export const consents = collection({
  name: 'consents',
  schema: z.object({ phone: z.string(), version: z.string(), purposes: z.array(z.string()), at: z.string(), ip: z.string().nullable() }),
  k1: (d) => d.phone,
  k2: (d) => d.version,
});

/** College ID + password for students (optional; OTP stays available). */
export const studentCredentials = collection({
  name: 'student_credentials',
  schema: z.object({
    collegeId: z.string(),
    studentId: id,
    /** local development only; in production the password is held by Supabase Auth (authUserId) and this is '' */
    passwordHash: z.string().default(''),
    /** Supabase Auth user (internal login id <college-id>@students.bjc.internal, never shown or emailed) */
    authUserId: z.string().nullable().default(null),
    /** active · blocked (by a parent) · disabled (by the admin office) */
    status: z.enum(['active', 'blocked', 'disabled']).default('active'),
    statusBy: z.string().max(120).nullable().default(null),
    statusAt: z.string().nullable().default(null),
    createdAt: z.string().nullable().default(null),
    /** one-time password-reset code from a parent (30 min) or the admin office (24 h); hash only */
    resetCodeHash: z.string().nullable().default(null),
    resetCodeExp: z.string().nullable().default(null),
    resetCodeBy: z.enum(['parent', 'office']).nullable().default(null),
    resetFailed: z.number().int().min(0).default(0),
    failed: z.number().int().min(0),
    lockedUntil: z.string().nullable(),
    /** self-registration: sign-in email (also accepted instead of the College ID) and its verification */
    email: z.string().email().max(254).nullable().default(null),
    emailVerifiedAt: z.string().nullable().default(null),
    emailTokenHash: z.string().nullable().default(null),
    emailTokenExp: z.string().nullable().default(null),
    /** the mobile that received the registration code (the student's own, or a parent's) */
    verifiedPhone: z.string().nullable().default(null),
    source: z.enum(['app', 'self', 'signup', 'self-signup']).default('app'),
    /** self-sign-up still waiting for the admin office (pending_signups id); studentId is then 'pending-<id>' */
    pendingId: z.string().max(80).nullable().default(null),
    /** internal Supabase Auth login key when it differs from the College ID (pending sign-ups use their temporary id) */
    authLogin: z.string().max(120).nullable().default(null),
    isTest: z.boolean().default(false),
    /** a temporary password set by the admin office: the student must change it at first login */
    mustChange: z.boolean().default(false),
  }),
  k1: (d) => d.collegeId,
  k2: (d) => d.studentId,
});

/** Every student sign-up / sign-in / reset attempt (login audit, and the source of the persistent rate limits). */
export const studentAuthAudit = collection({
  name: 'student_auth_audit',
  schema: z.object({
    at: z.string(),
    action: z.enum(['signup', 'login', 'reset', 'block', 'disable', 'enable', 'reset_code', 'office_link', 'office_create', 'office_merge', 'office_reject', 'office_message', 'office_test', 'office_delete_test', 'office_import']),
    outcome: z.string().max(40),
    collegeId: z.string().max(40).nullable(),
    ip: z.string().max(64).nullable(),
    actor: z.string().max(120).nullable().default(null),
  }),
  k1: (d) => d.collegeId,
  k2: (d) => d.ip,
});

/**
 * A parent asking to link their (OTP-verified) mobile to a child they named by College ID + date of birth.
 * A number the college already has links straight away; a new number waits for the admin office.
 */
export const parentLinkRequests = collection({
  name: 'parent_link_requests',
  schema: z.object({
    phone: z.string().regex(/^\+91[6-9]\d{9}$/),
    name: text(80),
    relation: z.enum(['father', 'mother', 'guardian', 'other']),
    studentId: id,
    status: z.enum(['pending', 'approved', 'rejected']),
    decidedBy: z.string().nullable().default(null),
    decidedAt: z.string().nullable().default(null),
    note: optText(300),
  }),
  k1: (d) => d.phone,
  k2: (d) => d.status,
});

export const alumni = collection({
  name: 'alumni',
  schema: z.object({ studentId: z.string().nullable(), name: text(80), phone: z.string(), passedOut: z.coerce.number().int().min(2000).max(2100), nowAt: optText(120), course: optText(120), mentorWilling: z.boolean(), story: optText(2000), approved: z.boolean() }),
  k1: (d) => d.phone,
  k2: (d) => String(d.passedOut),
});

/** Applicant documents uploaded from the app before admission (verified by the Admission Office). */
export const applicantDocs = collection({
  name: 'applicant_docs',
  schema: z.object({ leadId: id, key: text(40), filename: text(200), contentType: text(100), size: z.number().int().min(1).max(5_000_000), storagePath: text(300), uploadedAt: z.string() }),
  k1: (d) => d.leadId,
  k2: (d) => d.key,
});

/** The online application form (§4.2 row 15, §9A row 19). */
export const applications = collection({
  name: 'applications',
  schema: z.object({
    leadId: id,
    studentName: text(80),
    dob: isoDate,
    gender: z.enum(['female', 'male', 'other']),
    program: text(40),
    stay: z.enum(['day', 'hostel']),
    school: text(120),
    board: text(40),
    sscMarks: optText(20),
    parentName: text(80),
    parentPhone: z.string(),
    address: text(400),
    submittedAt: z.string().nullable(),
  }),
  k1: (d) => d.leadId,
  k2: (d) => (d.submittedAt ? 'submitted' : 'draft'),
});

export { isoDate, month, text, optText };

// ---------------------------------------------------------------- student self-sign-up verification (Admin Office)
/**
 * A student sign-up that could not be linked to a college record automatically (case B: no record, C: record
 * details differ, E: the College ID already has an account). The account works with limited access until the
 * Admin Office links, creates, merges or rejects it. The conflicting record is referenced by id only.
 */
export const pendingSignups = collection({
  name: 'pending_signups',
  schema: z.object({
    fullName: z.string().trim().min(1).max(80),
    collegeId: z.string().max(40),
    dob: isoDate,
    tempId: z.string().max(20),
    case: z.enum(['B', 'C', 'E']),
    conflictType: z.enum(['record_mismatch', 'duplicate_account', 'duplicate_signup']).nullable().default(null),
    conflictStudentId: z.string().max(80).nullable().default(null),
    status: z.enum(['pending', 'linked', 'rejected']).default('pending'),
    linkedStudentId: z.string().max(80).nullable().default(null),
    resolution: z.enum(['linked', 'created', 'merged', 'rejected', 'imported']).nullable().default(null),
    decidedBy: z.string().max(120).nullable().default(null),
    decidedAt: z.string().nullable().default(null),
    isTest: z.boolean().default(false),
    source: z.literal('self-signup').default('self-signup'),
    createdAt: z.string(),
    messages: z.array(z.object({ at: z.string(), by: z.string().max(120), text: z.string().max(1000) })).max(50).default([]),
  }),
  k1: (d) => d.collegeId,
  k2: (d) => d.status,
});

/** Test flag for real student records (kept out of reports and dashboards; never deleted by the test clean-up). */
export const studentFlags = collection({
  name: 'student_flags',
  schema: z.object({ studentId: z.string().min(1).max(80), isTest: z.boolean(), by: z.string().max(120), at: z.string() }),
  k1: (d) => d.studentId,
  k2: () => null,
});

/** One report per Excel / CSV student import. */
export const studentImports = collection({
  name: 'student_imports',
  schema: z.object({
    at: z.string(),
    by: z.string().max(120),
    fileName: z.string().max(200),
    total: z.number().int(),
    created: z.number().int(),
    linked: z.number().int(),
    conflicts: z.number().int(),
    existing: z.number().int(),
    failed: z.number().int(),
    rows: z.array(z.object({ row: z.number().int(), collegeId: z.string().max(40), outcome: z.string().max(30), note: z.string().max(300) })).max(5000),
  }),
  k1: (d) => d.by,
  k2: (d) => d.at,
});