import { requireEnrolled } from '@/lib/app/portal';
import { todayIST } from '@/lib/dates';
import { feeSummary } from '@/lib/studentRecords/calc';
import { receiptPdf } from '@/lib/studentRecords/pdf';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';

/** Parent app: receipt for a payment of their own child. Students never see fees. */
export async function GET(_: Request, { params }: { params: { paymentId: string } }) {
  const { p } = await requireEnrolled();
  if (p.kind !== 'parent') return new Response('Not found', { status: 404 });
  const s = await R.getStudentRec(p.studentId);
  if (!s) return new Response('Not found', { status: 404 });
  const pays = await R.paymentsFor(s);
  const pay = pays.find((x) => x.id === params.paymentId);
  if (!pay) return new Response('Not found', { status: 404 });
  const rec = await R.fullRecord(s);
  const bytes = await receiptPdf(s, pay, feeSummary(rec.profile, pays, rec.settings.termDates, todayIST()));
  return new Response(bytes as unknown as BodyInit, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="Receipt_${(pay.receiptNo ?? pay.id).replace(/\//g, '-')}.pdf"`, 'Cache-Control': 'private, no-store' } });
}
