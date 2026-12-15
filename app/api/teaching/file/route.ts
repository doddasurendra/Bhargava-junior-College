import { getStaffSession } from '@/lib/crm/auth';
import { getAppUser } from '@/lib/app/service';
import { readLocal, signedDownload } from '@/lib/teaching/files';
import { getDppForStaff, getMaterialForStaff, markSeen, studentDpp, studentMaterial } from '@/lib/teaching/service';

export const dynamic = 'force-dynamic';

/**
 * Opens a file of a material or DPP. Staff: the teacher who made it, or the principal / coordinator. Students:
 * only while the item is visible to them (published, its time come, targeted, not hidden). Parents: never.
 * Answer-key files only once solutions are open. Then a 2-minute signed URL (or the local file).
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const kind = u.searchParams.get('kind'), id = u.searchParams.get('id') ?? '', key = u.searchParams.get('key') ?? '';
  const download = u.searchParams.get('dl') === '1';
  let file: { key: string; name: string; mime: string } | undefined;
  const staff = await getStaffSession();
  if (staff) {
    if (kind === 'material') file = (await getMaterialForStaff(staff, id))?.data.files.find((f) => f.key === key);
    else if (kind === 'dpp') { const d = await getDppForStaff(staff, id); file = [...(d?.data.paperFiles ?? []), ...(d?.data.keyFiles ?? [])].find((f) => f.key === key); }
  }
  if (!file) {
    const app = await getAppUser();
    const p = app?.active;
    if (p?.kind !== 'student' || !p.studentId) return new Response('Not found', { status: 404 });
    if (kind === 'material') {
      const m = await studentMaterial(p.studentId, id);
      file = m?.data.files.find((f) => f.key === key);
      if (file) await markSeen(p.studentId, id);
    } else if (kind === 'dpp') {
      const d = await studentDpp(p.studentId, id);
      file = [...(d?.paperFiles ?? []), ...(d?.keyFiles ?? [])].find((f) => f.key === key);
    }
  }
  if (!file) return new Response('Not found', { status: 404 });
  const signed = await signedDownload(file.key, file.name, !download).catch(() => null);
  if (signed) return Response.redirect(signed, 302);
  const bytes = await readLocal(file.key);
  if (!bytes) return new Response('Not found', { status: 404 });
  return new Response(bytes, { headers: { 'Content-Type': file.mime, 'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${file.name.replace(/"/g, '')}"`, 'Cache-Control': 'private, no-store' } });
}
