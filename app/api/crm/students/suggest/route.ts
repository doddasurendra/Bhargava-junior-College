import { normPhone } from '@/lib/studentRecords/calc';
import { isResp, staffForRecords } from '@/lib/studentRecords/routes';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';

/** Suggestions while typing in the Student 360 search box (3+ characters): Register No., Application No., name, phone. */
export async function GET(req: Request) {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 60);
  if (q.length < 3) return Response.json({ rows: [] });
  const term = q.toLowerCase(), cid = R.normCid(q), digits = normPhone(q);
  const ownOnly = await R.facultyOwnSectionsOnly();
  const out: { collegeId: string; name: string; cls: string; campus: string; viewOnly: boolean }[] = [];
  for (const s of await R.listStudents()) {
    const p = R.effectiveProfile(s);
    const phones = [p.student?.mobile, p.father?.mobile, p.mother?.mobile, p.guardian?.mobile].map((x) => normPhone(x));
    const hit = (s.collegeId ?? '').includes(cid) || (s.collegeId ?? '').toLowerCase().includes(term) || (s.applicationNo ?? '').toLowerCase().includes(term) || s.fullName.toLowerCase().includes(term) || (digits.length >= 4 && phones.some((x) => x.includes(digits)));
    if (!hit || !(await R.canReadStudent(u, s, ownOnly))) continue;
    out.push({ collegeId: s.collegeId ?? '', name: s.fullName, cls: [p.class?.cls, p.class?.stream, p.class?.section].filter(Boolean).join(' '), campus: String(p.class?.campus ?? p.admission?.campus ?? ''), viewOnly: !(await R.isOwnStudent(u, s)) });
    if (out.length >= 8) break;
  }
  return Response.json({ rows: out }, { headers: { 'Cache-Control': 'private, no-store' } });
}
