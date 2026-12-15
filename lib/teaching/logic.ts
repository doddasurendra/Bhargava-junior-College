import type { DppAnswer, DppQuestion, ItemStatus, Target } from './collections';

/** Pure rules (no I/O) for what a student sees and how a DPP is marked. Tested in teaching.test.ts. */

/** A form's "2026-12-16T21:00" (no zone) is India time; Vercel runs in UTC. */
export function istLocalToIso(local: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error('Use a date and time');
  return new Date(`${local}:00+05:30`).toISOString();
}
/** ISO instant → "2026-12-16T21:00" in India time (for a datetime-local input). */
export function isoToIstLocal(iso: string): string {
  return new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 16);
}
/** "16 Dec, 9:00 PM" in India time. */
export function istLabel(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export interface Publishable { status: ItemStatus; publishAt: string | null; hidden: boolean; target: Target }

/** Published, its time has come, and not hidden by the academic coordinator. Drafts and unpublished items never show. */
export function isLive(i: Publishable, now = new Date()): boolean {
  return i.status === 'published' && !i.hidden && (!i.publishAt || new Date(i.publishAt).getTime() <= now.getTime());
}
export function isScheduled(i: Publishable, now = new Date()): boolean {
  return i.status === 'published' && !!i.publishAt && new Date(i.publishAt).getTime() > now.getTime();
}
export function isTargeted(t: Target, studentId: string, batchId: string | null): boolean {
  return t.studentIds.includes(studentId) || (!!batchId && t.batchIds.includes(batchId));
}
/** The one check every student read path uses. */
export function visibleTo(i: Publishable, s: { studentId: string; batchId: string | null }, now = new Date()): boolean {
  return isLive(i, now) && isTargeted(i.target, s.studentId, s.batchId);
}

/** MPC for engineering batches, BiPC for medical ones. */
export function streamOf(program: string): 'MPC' | 'BiPC' {
  return /neet|bipc|medic|bio/i.test(program) ? 'BiPC' : 'MPC';
}

/** YouTube id from a watch / share / embed link (for the in-app player). */
export function youtubeId(url: string): string | null {
  const m = url.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

/** One question: marks for an answer. MCQ multiple = all and only the right options. Unanswered = 0. Short = null (teacher marks). */
export function scoreQuestion(q: DppQuestion, a: DppAnswer | undefined): number | null {
  if (q.type === 'short') return a?.text?.trim() ? null : 0;
  if (q.type === 'numerical') {
    if (a?.value === undefined || a.value === null || !Number.isFinite(a.value)) return 0;
    if (q.value === null) return null;
    return Math.abs(a.value - q.value) <= q.tolerance + 1e-9 ? q.marks : 0 - q.negative || 0;
  }
  const chosen = [...new Set(a?.choice ?? [])].sort();
  if (!chosen.length) return 0;
  const right = [...new Set(q.answer)].sort();
  const ok = chosen.length === right.length && chosen.every((c, i) => c === right[i]);
  return ok ? q.marks : 0 - q.negative || 0;
}

export function scoreDpp(questions: DppQuestion[], answers: Record<string, DppAnswer>, given: Record<string, number | null> = {}) {
  const scores: Record<string, number | null> = {};
  for (const q of questions) scores[q.id] = q.type === 'short' ? (given[q.id] ?? scoreQuestion(q, answers[q.id])) : scoreQuestion(q, answers[q.id]);
  const max = questions.reduce((s, q) => s + q.marks, 0);
  const score = Object.values(scores).reduce<number>((s, x) => s + (x ?? 0), 0);
  const pending = questions.filter((q) => scores[q.id] === null).length;
  return { scores, score: Math.round(score * 100) / 100, max, pending };
}

/** Solutions (and the answer key) open after the due time, or straight after the student submits. */
export function solutionsOpen(d: { solutionsWhen: 'after_due' | 'immediately'; dueAt: string }, submitted: boolean, now = new Date()): boolean {
  if (d.solutionsWhen === 'immediately') return submitted;
  return now.getTime() >= new Date(d.dueAt).getTime();
}

/** The marks a student may see: everything auto-marked at once; short answers only after "Publish marks". */
export function visibleScore(d: { questions: DppQuestion[]; marksPublished: boolean }, s: { score: number; max: number; scores: Record<string, number | null> }) {
  const hasShort = d.questions.some((q) => q.type === 'short');
  if (!hasShort || d.marksPublished) return { score: s.score, max: s.max, final: true };
  const auto = d.questions.filter((q) => q.type !== 'short');
  return { score: auto.reduce((x, q) => x + (s.scores[q.id] ?? 0), 0), max: auto.reduce((x, q) => x + q.marks, 0), final: false };
}

/** Questions most students got wrong or skipped (teacher view). */
export function mostMissed(questions: DppQuestion[], subs: { scores: Record<string, number | null> }[], top = 5) {
  if (!subs.length) return [];
  return questions
    .map((q, i) => ({ id: q.id, n: i + 1, text: q.text, missed: subs.filter((s) => (s.scores[q.id] ?? 0) < q.marks).length }))
    .filter((x) => x.missed > 0)
    .sort((a, b) => b.missed - a.missed || a.n - b.n)
    .slice(0, top)
    .map((x) => ({ ...x, pct: Math.round((x.missed / subs.length) * 100) }));
}

/** "AB" (or "ab", "A") in a marks grid = absent; blank = not entered; otherwise a number within 0…max. */
export function parseMark(raw: string, max: number): { absent: true } | { value: number } | null | { error: string } {
  const t = raw.trim();
  if (!t) return null;
  if (/^(ab|a|absent)$/i.test(t)) return { absent: true };
  const v = Number(t);
  if (!Number.isFinite(v)) return { error: `“${t}” is not a mark. Use a number or AB.` };
  if (v < -max) return { error: `Marks must be at least -${max}.` };
  if (v > max) return { error: `Marks must be at most ${max}.` };
  return { value: Math.round(v * 100) / 100 };
}

/** Labels for the material types (shared by the teacher form and lists). */
export const TYPE_LABEL: Record<string, string> = { notes: 'Notes', ppt: 'PPT', pdf: 'PDF', video: 'Video link', formula: 'Formula sheet', assignment: 'Assignment' };
