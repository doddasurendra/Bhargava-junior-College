import { recordPdf } from '@/lib/studentRecords/pdf';
import { file, isResp, staffForRecords } from '@/lib/studentRecords/routes';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';

/** The full record as a PDF on the letterhead, limited to the tabs the viewer may see. */
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  const s = await R.getStudentRec(params.id);
  if (!s || !(await R.canReadStudent(u, s))) return new Response('Not found', { status: 404 });
  await R.logAccess(u, s.id, 'export:pdf-record');
  return file(await recordPdf(await R.fullRecord(s), R.tabsFor(u)), `BJC_${s.collegeId}_record.pdf`, 'application/pdf', true);
}
