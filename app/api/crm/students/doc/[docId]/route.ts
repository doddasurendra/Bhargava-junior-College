import { getRecordStore } from '@/lib/records';
import { srDocuments } from '@/lib/studentRecords/collections';
import { isResp, staffForRecords } from '@/lib/studentRecords/routes';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';

/** Opens a document from the private bucket through a 2-minute signed URL. Photos are visible to anyone who may open the record; other documents need the Documents tab. Logged. */
export async function GET(_: Request, { params }: { params: { docId: string } }) {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  const d = await srDocuments.get(getRecordStore(), decodeURIComponent(params.docId));
  if (!d?.data.path) return new Response('Not found', { status: 404 });
  const s = await R.getStudentRec(d.data.studentId, true);
  if (!s || !(await R.canReadStudent(u, s))) return new Response('Not found', { status: 404 });
  if (d.data.kind !== 'photo' && !R.tabsFor(u).includes('documents')) return new Response('Forbidden', { status: 403 });
  if (d.data.kind !== 'photo') await R.logAccess(u, s.id, `document:${d.data.kind}`);
  return Response.redirect(await R.documentUrl(d.data.path), 302);
}
