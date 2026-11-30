import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';
import { college } from '@/content/college';
import { isNA } from './calc';
import { DOC_LABELS } from './collections';
import { SECTION } from './fields';
import type { fullRecord, PaymentRec, StudentRec } from './service';

/** PDFs on the college letterhead: full record, receipt, ID cards, password slips, progress report cards. */
const NAVY = rgb(0.114, 0.165, 0.369), GOLD = rgb(0.788, 0.635, 0.29), GREY = rgb(0.36, 0.38, 0.46);
/** Standard PDF fonts are WinAnsi: replace what they cannot draw (₹, dashes, non-Latin script). */
const safe = (t: unknown) => String(t ?? '').replace(/₹/g, 'Rs. ').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/•/g, '*').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '-' : isNA(v) ? String(v) : String(v));
const money = (n: number) => `Rs. ${n.toLocaleString('en-IN')}`;

async function setup() {
  const doc = await PDFDocument.create();
  const [reg, bold] = await Promise.all([doc.embedFont(StandardFonts.Helvetica), doc.embedFont(StandardFonts.HelveticaBold)]);
  const png = await readFile(path.join(process.cwd(), 'public', 'logo-192.png')).then((b) => new Uint8Array(b)).catch(() => null);
  const logo = png ? await doc.embedPng(png) : null;
  return { doc, reg, bold, logo };
}
type Kit = Awaited<ReturnType<typeof setup>>;

function letterhead(k: Kit, page: PDFPage, title: string) {
  const { width, height } = page.getSize();
  if (k.logo) page.drawImage(k.logo, { x: 40, y: height - 92, width: 52, height: 52 });
  page.drawText(safe(college.name ?? 'Bhargava Junior College').toUpperCase(), { x: 102, y: height - 60, size: 15, font: k.bold, color: NAVY });
  page.drawText(safe(title), { x: 102, y: height - 80, size: 11, font: k.reg, color: GREY });
  page.drawLine({ start: { x: 40, y: height - 102 }, end: { x: width - 40, y: height - 102 }, thickness: 1.5, color: GOLD });
  return height - 122;
}

/** Simple flowing writer with page breaks. */
class Writer {
  page: PDFPage; y: number;
  constructor(private k: Kit, private title: string) { this.page = k.doc.addPage([595, 842]); this.y = letterhead(k, this.page, title); }
  need(h: number) { if (this.y - h < 50) { this.page = this.k.doc.addPage([595, 842]); this.y = letterhead(this.k, this.page, this.title); } }
  heading(t: string) { this.need(30); this.y -= 8; this.page.drawText(safe(t), { x: 40, y: this.y, size: 12, font: this.k.bold, color: NAVY }); this.y -= 16; }
  text(t: string, o: { size?: number; bold?: boolean; x?: number; color?: ReturnType<typeof rgb> } = {}) { this.need(14); this.page.drawText(safe(t).slice(0, 110), { x: o.x ?? 40, y: this.y, size: o.size ?? 9, font: o.bold ? this.k.bold : this.k.reg, color: o.color ?? rgb(0.1, 0.1, 0.15) }); this.y -= (o.size ?? 9) + 5; }
  /** label/value pairs in 2 columns */
  pairs(rows: [string, string][]) {
    for (let i = 0; i < rows.length; i += 2) {
      this.need(13);
      rows.slice(i, i + 2).forEach(([l, v], j) => {
        const x = 40 + j * 260;
        this.page.drawText(safe(l).slice(0, 34), { x, y: this.y, size: 7.5, font: this.k.reg, color: GREY });
        this.page.drawText(safe(v).slice(0, 48), { x: x + 110, y: this.y, size: 8.5, font: this.k.bold });
      });
      this.y -= 13;
    }
  }
  table(head: string[], rows: string[][], widths: number[]) {
    const row = (cells: string[], f: PDFFont, bg?: ReturnType<typeof rgb>) => {
      this.need(14);
      if (bg) this.page.drawRectangle({ x: 38, y: this.y - 3, width: 519, height: 13, color: bg });
      let x = 40;
      cells.forEach((c, i) => { this.page.drawText(safe(c).slice(0, Math.floor(widths[i] / 4.3)), { x, y: this.y, size: 7.5, font: f, color: bg === NAVY ? rgb(1, 1, 1) : rgb(0.1, 0.1, 0.15) }); x += widths[i]; });
      this.y -= 13;
    };
    row(head, this.k.bold, NAVY);
    rows.forEach((r, i) => row(r, this.k.reg, i % 2 ? rgb(0.93, 0.94, 0.96) : undefined));
    this.y -= 4;
  }
}
function footer(k: Kit) {
  const pages = k.doc.getPages();
  pages.forEach((p, i) => p.drawText(safe(`${college.name ?? 'Bhargava Junior College'} · generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} · page ${i + 1} of ${pages.length}`), { x: 40, y: 24, size: 7, font: k.reg, color: GREY }));
}

type Full = Awaited<ReturnType<typeof fullRecord>>;
/** The full record (tabs the viewer may see). */
export async function recordPdf(r: Full, tabs: string[]): Promise<Uint8Array> {
  const k = await setup();
  const w = new Writer(k, `Student record · ${r.s.collegeId}`);
  w.text(`${r.s.fullName}  ·  ${r.s.collegeId}  ·  Application ${r.s.applicationNo ?? '-'}`, { size: 12, bold: true });
  const sec = (key: string) => { const d = SECTION[key]; w.heading(d.label); w.pairs(d.fields.map((f) => [f.label, show(r.profile[key]?.[f.key])])); };
  if (tabs.includes('personal')) ['student', 'father', 'mother', 'guardian', 'emergency'].forEach(sec);
  if (tabs.includes('address')) sec('address');
  if (tabs.includes('school')) sec('ssc');
  if (tabs.includes('admission')) { sec('admission'); sec('bsat'); }
  if (tabs.includes('class')) sec('class');
  if (tabs.includes('hostel')) sec('hostel');
  if (tabs.includes('fees')) {
    sec('fee');
    w.heading('Fee summary');
    const f = r.fees;
    w.pairs([['Total Fee', money(f.totalFee)], ['Total Concession', money(f.totalConcession)], ['Committed Fee', money(f.committed)], ['Total Fee Paid', money(f.paid)], ['Total Fee Pending', money(f.pending)], ['Status', f.status], ['Next Due Date', f.nextDue ?? '-'], ['Overdue Amount', money(f.overdue)]]);
    if (r.payments.length) w.table(['Date', 'Receipt', 'Amount', 'Mode', 'Component', 'Term'], r.payments.map((p) => [p.paidOn, p.receiptNo ?? '-', money(p.amount), p.mode, p.component ?? '-', p.term ?? '-']), [60, 110, 70, 110, 90, 70]);
  }
  if (tabs.includes('documents')) { w.heading('Documents'); w.table(['Document', 'Status', 'Verified by', 'Date'], r.documents.map((d) => [d.kind === 'other' ? d.title ?? 'Other' : DOC_LABELS[d.kind], d.status, d.verifiedBy ?? '-', d.verifiedAt ?? '-']), [150, 170, 120, 80]); }
  if (tabs.includes('attendance') && r.attendance.length) {
    const n = r.attendance.length, c = (s: string) => r.attendance.filter((a) => a.status === s).length;
    w.heading('Attendance');
    w.text(`${n} days · present ${c('Present')} · absent ${c('Absent')} · late ${c('Late')} · half day ${c('Half Day')} · ${Math.round(((c('Present') + c('Late') + c('Half Day') * 0.5) / n) * 1000) / 10}%`);
  }
  if (tabs.includes('ipe') || tabs.includes('competitive')) {
    w.heading('Exam results');
    w.table(['Exam', 'Maths', 'Phy', 'Chem', 'Bot', 'Zoo', 'Total', '%', 'Rank', 'Status'], r.results.sort((a, b) => (a.exam?.date ?? '').localeCompare(b.exam?.date ?? '')).map((x) => [x.exam?.name ?? x.r.examId, ...(['Maths', 'Physics', 'Chemistry', 'Botany', 'Zoology'] as const).map((s) => show(x.r.marks[s] ?? 'N/A')), show(x.row?.total), show(x.row?.pct), show(x.row?.rank), x.row?.status ?? '-']), [110, 38, 38, 38, 38, 38, 45, 40, 35, 100]);
  }
  if (tabs.includes('entrance')) sec('entrance');
  footer(k);
  return k.doc.save();
}

export async function receiptPdf(s: StudentRec, p: PaymentRec, summary: { paid: number; pending: number }): Promise<Uint8Array> {
  const k = await setup();
  const w = new Writer(k, 'Fee receipt');
  w.text(`Receipt No. ${p.receiptNo ?? '-'}`, { size: 14, bold: true });
  w.pairs([['Student', s.fullName], ['Register No.', s.collegeId ?? '-'], ['Application No.', s.applicationNo ?? '-'], ['Payment date', p.paidOn], ['Amount', money(p.amount)], ['Mode', p.mode], ['Reference', p.reference ?? '-'], ['Transaction ID', p.txnId ?? '-'], ['Fee component', p.component ?? '-'], ['Term / instalment', p.term ?? '-'], ['Collected by', p.collectedBy ?? '-'], ['Remarks', p.remarks ?? '-']]);
  w.y -= 8;
  w.text(`Total paid to date: ${money(summary.paid)}  ·  Pending: ${money(summary.pending)}`, { bold: true });
  w.y -= 30;
  w.text('This is a computer-generated receipt.', { color: GREY });
  footer(k);
  return k.doc.save();
}

/** CR80-style cards, 8 per A4 page: photo box, name, ID, class, campus, blood group, emergency number, QR. */
export async function idCardsPdf(rows: { s: StudentRec; p: Record<string, Record<string, unknown>>; photo: Uint8Array | null; photoType: string | null }[], verifyBase: string): Promise<Uint8Array> {
  const k = await setup();
  const W = 243, H = 153;
  let page: PDFPage | null = null;
  for (let i = 0; i < rows.length; i++) {
    if (i % 8 === 0) page = k.doc.addPage([595, 842]);
    const col = i % 2, row = Math.floor((i % 8) / 2);
    const x = 40 + col * (W + 30), y = 842 - 60 - (row + 1) * (H + 30);
    const { s, p } = rows[i];
    page!.drawRectangle({ x, y, width: W, height: H, borderColor: NAVY, borderWidth: 1.2, color: rgb(1, 1, 1) });
    page!.drawRectangle({ x, y: y + H - 30, width: W, height: 30, color: NAVY });
    if (k.logo) page!.drawImage(k.logo, { x: x + 6, y: y + H - 27, width: 24, height: 24 });
    page!.drawText(safe('BHARGAVA JUNIOR COLLEGE'), { x: x + 36, y: y + H - 19, size: 9.5, font: k.bold, color: rgb(1, 1, 1) });
    const ph = rows[i].photo;
    if (ph) { try { const img = rows[i].photoType === 'image/png' ? await k.doc.embedPng(ph) : await k.doc.embedJpg(ph); page!.drawImage(img, { x: x + 8, y: y + 30, width: 60, height: 75 }); } catch { /* unreadable photo: box only */ } }
    if (!ph) page!.drawRectangle({ x: x + 8, y: y + 30, width: 60, height: 75, borderColor: GREY, borderWidth: 0.5 });
    const t = (txt: string, dy: number, f: PDFFont, sz: number) => page!.drawText(safe(txt).slice(0, 30), { x: x + 76, y: y + H - 30 - dy, size: sz, font: f, color: rgb(0.1, 0.1, 0.15) });
    t(s.fullName, 16, k.bold, 10);
    t(s.collegeId ?? '', 30, k.bold, 9);
    t(`${show(p.class?.cls)} ${show(p.class?.stream)} · Sec ${show(p.class?.section)}`, 43, k.reg, 8);
    t(`Campus: ${show(p.class?.campus ?? p.admission?.campus)}`, 55, k.reg, 8);
    t(`Blood group: ${show(p.student?.bloodGroup)}`, 67, k.reg, 8);
    t(`Emergency: ${show(p.emergency?.number)}`, 79, k.reg, 8);
    const qr = await QRCode.toBuffer(`${verifyBase}/verify-student/${encodeURIComponent(s.collegeId ?? '')}`, { margin: 0, width: 120 });
    page!.drawImage(await k.doc.embedPng(qr), { x: x + W - 50, y: y + 8, width: 42, height: 42 });
    page!.drawText(safe(`Valid ${show(p.class?.academicYear ?? p.admission?.academicYear)}`), { x: x + 8, y: y + 12, size: 7, font: k.reg, color: GREY });
  }
  if (!rows.length) k.doc.addPage([595, 842]);
  return k.doc.save();
}

export async function passwordSlipsPdf(rows: { s: StudentRec; password: string; section: string }[]): Promise<Uint8Array> {
  const k = await setup();
  const w = new Writer(k, 'Student login slips (confidential; hand each slip to the student)');
  for (const r of rows) {
    w.need(70);
    w.page.drawRectangle({ x: 40, y: w.y - 52, width: 515, height: 62, borderColor: GREY, borderWidth: 0.6, borderDashArray: [3, 3] });
    w.text(`${r.s.fullName}  ·  ${r.section}`, { bold: true, x: 50 });
    w.text(`Register Number: ${r.s.collegeId}`, { x: 50, size: 10 });
    w.text(`Temporary password: ${r.password}`, { x: 50, size: 11, bold: true });
    w.text('Sign in at bhargava-junior-college.vercel.app/app with Register Number + your name + this password. You must change it at first login.', { x: 50, size: 7, color: GREY });
    w.y -= 10;
  }
  footer(k);
  return k.doc.save();
}

export async function reportCardsPdf(examName: string, rows: { name: string; collegeId: string; cls: string; section: string; marks: Record<string, number | null | undefined>; total: number | null; max: number | null; pct: number | null; rank: number | null; status: string; trend: { label: string; v: number | null }[] }[]): Promise<Uint8Array> {
  const k = await setup();
  for (const r of rows) {
    const w = new Writer(k, `Progress report · ${examName}`);
    w.text(`${r.name} · ${r.collegeId} · ${r.cls} Sec ${r.section}`, { size: 12, bold: true });
    w.table(['Subject', 'Marks'], Object.entries(r.marks).map(([s, v]) => [s, v === null || v === undefined ? 'N/A' : String(v)]), [200, 100]);
    w.pairs([['Total', `${show(r.total)} / ${show(r.max)}`], ['Percentage', `${show(r.pct)}%`], ['Rank', show(r.rank)], ['Result', r.status]]);
    const pts = r.trend.filter((t) => t.v !== null) as { label: string; v: number }[];
    if (pts.length >= 2) {
      w.heading('Trend across exams (%)');
      const x0 = 60, y0 = w.y - 110, W = 470, H = 100;
      w.page.drawLine({ start: { x: x0, y: y0 }, end: { x: x0 + W, y: y0 }, thickness: 0.5, color: GREY });
      pts.forEach((p, i) => {
        const x = x0 + (i * W) / (pts.length - 1), y = y0 + (p.v / 100) * H;
        if (i) { const q = pts[i - 1]; w.page.drawLine({ start: { x: x0 + ((i - 1) * W) / (pts.length - 1), y: y0 + (q.v / 100) * H }, end: { x, y }, thickness: 1.5, color: NAVY }); }
        w.page.drawCircle({ x, y, size: 2.5, color: GOLD });
        w.page.drawText(safe(`${p.v}`), { x: x - 6, y: y + 5, size: 7, font: k.reg });
        w.page.drawText(safe(p.label).slice(0, 14), { x: x - 18, y: y0 - 10, size: 6.5, font: k.reg, color: GREY });
      });
      w.y = y0 - 24;
    }
  }
  if (!rows.length) k.doc.addPage([595, 842]);
  footer(k);
  return k.doc.save();
}
