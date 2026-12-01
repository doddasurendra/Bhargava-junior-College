import { getRecordStore } from '@/lib/records';
import { srDocuments } from '@/lib/studentRecords/collections';
import { idCardsPdf } from '@/lib/studentRecords/pdf';
import { file, isResp, readableRecords, staffForRecords } from '@/lib/studentRecords/routes';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** ID cards (single or bulk): photo, name, ID, class, campus, blood group, emergency number, QR to the verification page. */
export async function GET(req: Request) {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  // the card prints the emergency number: only roles that may see contact details (not teachers)
  if (!R.tabsFor(u).includes('personal')) return new Response('ID cards are printed by the admin office.', { status: 403 });
  const q = new URL(req.url);
  const list = (await readableRecords(u, q.searchParams.get('ids'))).slice(0, 400);
  const rows = await Promise.all(list.map(async (s) => {
    const doc = (await srDocuments.get(getRecordStore(), `${s.id}:photo`))?.data;
    let photo: Uint8Array | null = null;
    if (doc?.path) { const r = await R.sb().storage.from('student-documents').download(doc.path); if (r.data) photo = new Uint8Array(await r.data.arrayBuffer()); }
    return { s, p: R.effectiveProfile(s) as Record<string, Record<string, unknown>>, photo, photoType: doc?.mime ?? null };
  }));
  await R.logAccess(u, list.length === 1 ? list[0].id : null, `export:id-cards:${list.length}`);
  return file(await idCardsPdf(rows, q.origin), `BJC_ID_cards_${list.length}.pdf`, 'application/pdf', true);
}
