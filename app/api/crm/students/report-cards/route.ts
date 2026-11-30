import { reportCardsPdf } from '@/lib/studentRecords/pdf';
import { file, isResp, readableRecords, staffForRecords } from '@/lib/studentRecords/routes';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** Progress report card per student for one exam, with the trend across all exams of the same kind. */
export async function GET(req: Request) {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  if (!R.tabsFor(u).includes('ipe')) return new Response('Forbidden', { status: 403 });
  const q = new URL(req.url).searchParams;
  const exams = await R.examsList();
  const exam = exams.find((e) => e.examId === q.get('exam'));
  if (!exam) return new Response('Choose an exam', { status: 400 });
  const readable = new Set((await readableRecords(u, q.get('ids') ?? 'all')).map((s) => s.id));
  const all = await R.listStudents();
  const same = exams.filter((e) => e.kind === exam.kind);
  const tables = new Map(await Promise.all(same.map(async (e) => [e.examId, await R.examTable(e.examId, all)] as const)));
  const rows = (tables.get(exam.examId) ?? []).filter((r) => readable.has(r.studentId)).map((r) => ({ name: r.name, collegeId: r.collegeId, cls: r.cls, section: r.section, marks: Object.fromEntries((r.stream === 'MPC' ? ['Maths', 'Physics', 'Chemistry'] : ['Physics', 'Chemistry', 'Botany', 'Zoology']).map((s) => [s, r.marks[s as 'Maths']])), total: r.total, max: r.max, pct: r.pct, rank: r.rank, status: r.status, trend: same.map((e) => ({ label: e.name.replace(/^(Part|Cumulative) Test /, (m) => (m.startsWith('Part') ? 'PT ' : 'CT ')), v: tables.get(e.examId)?.find((x) => x.studentId === r.studentId)?.pct ?? null })) }));
  await R.logAccess(u, null, `export:report-cards:${exam.examId}`);
  return file(await reportCardsPdf(exam.name, rows), `BJC_report_cards_${exam.examId}.pdf`, 'application/pdf', true);
}
