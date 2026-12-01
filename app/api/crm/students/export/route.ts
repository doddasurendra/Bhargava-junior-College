import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { feeSummary, withAutoFields } from '@/lib/studentRecords/calc';
import { file, isResp, readableRecords, staffForRecords, XLSX } from '@/lib/studentRecords/routes';
import * as R from '@/lib/studentRecords/service';
import { buildWorkbook } from '@/lib/studentRecords/workbook';
import { todayIST } from '@/lib/dates';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** Export a filtered list (or one student) to Excel (full record, same sheets as the import) or PDF (the list). Logged. */
export async function GET(req: Request) {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  const q = new URL(req.url).searchParams;
  const list = await readableRecords(u, q.get('ids'));
  const fees = R.canSeeFees(u);
  await R.logAccess(u, list.length === 1 ? list[0].id : null, `export:${q.get('format') ?? 'xlsx'}:${list.length}`);
  if (q.get('format') === 'pdf') {
    const [pays, settings] = await Promise.all([fees ? R.allPayments() : Promise.resolve([]), R.feeSettings()]);
    const doc = await PDFDocument.create();
    const [reg, bold] = await Promise.all([doc.embedFont(StandardFonts.Helvetica), doc.embedFont(StandardFonts.HelveticaBold)]);
    const safe = (t: unknown) => String(t ?? '-').replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, '?');
    const head = ['Register No.', 'Name', 'Class', 'Stream', 'Sec', 'Campus', 'Stay', ...(fees ? ['Fee status', 'Pending'] : [])];
    const widths = fees ? [95, 120, 30, 45, 25, 70, 40, 60, 60] : [100, 150, 40, 60, 30, 90, 60];
    let page = doc.addPage([595, 842]), y = 800;
    page.drawText(`Bhargava Junior College · Students (${list.length}) · ${todayIST()}`, { x: 30, y, size: 12, font: bold });
    y -= 22;
    const row = (cells: string[], f = reg) => { if (y < 40) { page = doc.addPage([595, 842]); y = 800; } let x = 30; cells.forEach((c, i) => { page.drawText(safe(c).slice(0, Math.floor(widths[i] / 4.2)), { x, y, size: 7.5, font: f, color: rgb(0.1, 0.1, 0.15) }); x += widths[i]; }); y -= 12; };
    row(head, bold);
    for (const s of list) {
      const p = withAutoFields(R.effectiveProfile(s));
      const f = fees ? feeSummary(p, pays.filter((x) => x.studentId === s.id || x.leadId === s.leadId), settings.termDates, todayIST()) : null;
      row([s.collegeId ?? '', s.fullName, String(p.class?.cls ?? ''), String(p.class?.stream ?? ''), String(p.class?.section ?? ''), String(p.class?.campus ?? p.admission?.campus ?? ''), s.stay, ...(f ? [f.status, `Rs. ${f.pending}`] : [])]);
    }
    return file(await doc.save(), `BJC_Students_${todayIST()}.pdf`, 'application/pdf');
  }
  const exams = await R.examsList();
  const all = await R.listStudents();
  // rank lists and BSAT ranks once for the whole export (not once per student)
  const [tables, ranks] = await Promise.all([Promise.all(exams.map(async (e) => [e.examId, await R.examTable(e.examId, all)] as const)).then((x) => new Map(x)), R.bsatRanks()]);
  const full: Awaited<ReturnType<typeof R.fullRecord>>[] = [];
  for (let i = 0; i < list.length; i += 20) full.push(...(await Promise.all(list.slice(i, i + 20).map((s) => R.fullRecord(s, { tables, ranks })))));
  const tabs = R.tabsFor(u);
  // only the parts this role may see
  const visible = full.map((r) => ({ ...r, attendance: tabs.includes('attendance') ? r.attendance : [], documents: tabs.includes('documents') ? r.documents : [], profile: tabs.includes('personal') ? r.profile : { student: { name: r.s.fullName, collegeId: r.s.collegeId }, class: r.profile.class, admission: tabs.includes('admission') ? r.profile.admission : {} } }));
  const name = list.length === 1 ? `BJC_${list[0].collegeId}.xlsx` : `BJC_Students_${todayIST()}.xlsx`;
  return file(buildWorkbook(visible, { fees, exams, examTables: tabs.includes('ipe') ? tables : new Map() }), name, XLSX);
}
