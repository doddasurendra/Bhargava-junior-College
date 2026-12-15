import { localUploadAllowed, MAX_FILE, writeLocal } from '@/lib/teaching/files';

export const dynamic = 'force-dynamic';

/** Local testing only (JSON store, no Supabase): the signed-URL stand-in. Refused whenever Supabase is configured. */
export async function PUT(req: Request) {
  const u = new URL(req.url);
  const key = u.searchParams.get('key') ?? '';
  if (!localUploadAllowed(key, Number(u.searchParams.get('exp')), u.searchParams.get('sig') ?? '')) return new Response('Forbidden', { status: 403 });
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > MAX_FILE) return new Response('Too large', { status: 413 });
  await writeLocal(key, bytes);
  return Response.json({ ok: true });
}
