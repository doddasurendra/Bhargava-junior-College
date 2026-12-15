import { getStaffSession } from '@/lib/crm/auth';
import { can } from '@/lib/crm/permissions';
import { checkUpload, newKey, uploadTarget } from '@/lib/teaching/files';

export const dynamic = 'force-dynamic';

/** A teacher asks to upload one file: checked type and size, then a one-time URL the browser PUTs it to. */
export async function POST(req: Request) {
  const user = await getStaffSession();
  if (!user || !(can(user, 'materials.upload') || can(user, 'tests.manage'))) return Response.json({ error: 'Sign in as a teacher.' }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { name?: unknown; mime?: unknown; size?: unknown } | null;
  const name = typeof b?.name === 'string' ? b.name.slice(0, 200) : '';
  try {
    const mime = checkUpload(name, typeof b?.mime === 'string' ? b.mime : '', Number(b?.size));
    const key = newKey(user.id, name);
    const t = await uploadTarget(key);
    return Response.json({ key, mime, url: t.url, headers: t.headers });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
