import { todayIST } from '@/lib/dates';
import { feeSummary } from '@/lib/studentRecords/calc';
import { receiptPdf } from '@/lib/studentRecords/pdf';
import { file, isResp, staffForRecords } from '@/lib/studentRecords/routes';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';

/** Receipt PDF for one payment (fee staff and Super Admin; parents download theirs from the parent app). */
export async function GET(_: Request, { params }: { params: { paymentId: string } }) {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  if (!R.canSeeFees(u)) return new Response('Forbidden', { status: 403 });
  const { data: pay } = await R.sb().from('payments').select('student_id, lead_id').eq('id', params.paymentId).maybeSingle();
  if (!pay?.student_id) return new Response('Not found', { status: 404 });
  const s = await R.getStudentRec(pay.student_id, true);
  if (!s) return new Response('Not found', { status: 404 });
  const pays = await R.paymentsFor(s);
  const p = pays.find((x) => x.id === params.paymentId);
  if (!p) return new Response('Not found', { status: 404 });
  const rec = await R.fullRecord(s);
  const sum = feeSummary(rec.profile, pays, rec.settings.termDates, todayIST());
  return file(await receiptPdf(s, p, sum), `Receipt_${(p.receiptNo ?? p.id).replace(/\//g, '-')}.pdf`, 'application/pdf', true);
}
