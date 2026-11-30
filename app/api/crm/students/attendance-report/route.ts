import { writeXlsx } from '@/lib/crm/xlsxWrite';
import { getRecordStore } from '@/lib/records';
import { srAttendance } from '@/lib/studentRecords/collections';
import { file, isResp, readableRecords, staffForRecords, XLSX } from '@/lib/studentRecords/routes';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';

/** Monthly attendance report (Excel): one row per student, one column per day, %, and the shortage flag (< 75 %). */
export async function GET(req: Request) {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  if (!R.canAttendance(u) && !R.tabsFor(u).includes('attendance')) return new Response('Forbidden', { status: 403 });
  const q = new URL(req.url).searchParams;
  const month = /^\d{4}-\d{2}$/.test(q.get('month') ?? '') ? q.get('month')! : new Date().toISOString().slice(0, 7);
  const list = (await readableRecords(u, 'all')).filter((s) => { const p = R.effectiveProfile(s); return ['campus', 'cls', 'stream', 'section'].every((k) => !q.get(k) || p.class?.[k] === q.get(k)); });
  const rows = (await srAttendance.list(getRecordStore(), { k2From: `${month}-01`, k2To: `${month}-31`, limit: 50000 })).map((r) => r.data);
  const days = [...new Set(rows.map((r) => r.date))].sort();
  const code: Record<string, string> = { Present: 'P', Absent: 'A', Late: 'L', 'Half Day': 'H' };
  const body = list.map((s) => {
    const mine = new Map(rows.filter((r) => r.studentId === s.id).map((r) => [r.date, r.status]));
    const vals = [...mine.values()];
    const pct = vals.length ? Math.round(((vals.filter((v) => v === 'Present' || v === 'Late').length + vals.filter((v) => v === 'Half Day').length * 0.5) / vals.length) * 1000) / 10 : null;
    const p = R.effectiveProfile(s);
    return [s.collegeId, s.fullName, String(p.class?.cls ?? ''), String(p.class?.section ?? ''), ...days.map((d) => code[mine.get(d) ?? ''] ?? ''), pct, pct !== null && pct < 75 ? 'SHORTAGE' : ''];
  });
  await R.logAccess(u, null, `export:attendance:${month}`);
  return file(writeXlsx([{ name: `Attendance ${month}`, rows: [['Register No.', 'Name', 'Class', 'Section', ...days.map((d) => d.slice(8)), '%', 'Below 75%'], ...body] }]), `BJC_Attendance_${month}.xlsx`, XLSX);
}
