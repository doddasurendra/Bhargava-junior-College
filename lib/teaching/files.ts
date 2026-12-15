import 'server-only';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { usingSupabase } from '../crm/repo';

/**
 * Notes, PPTs, DPP papers and videos: the private Supabase Storage bucket `study-material` (no public access,
 * 50 MB per file, only the types below; see migration 20261215120000). The browser uploads straight to the bucket
 * through a one-time signed upload URL (Vercel can't carry 50 MB through a function), and every download goes
 * through /api/teaching/file, which checks who is asking and then redirects to a 2-minute signed URL.
 * Locally (JSON store): .data/uploads/study-material via an HMAC-signed upload route.
 */
export const BUCKET = 'study-material';
export const MAX_FILE = 50 * 1024 * 1024;
export const FILE_TYPES: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'video/mp4': 'MP4',
};
const EXT: Record<string, string> = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4' };

/** The type is decided from the file name's extension and must match what the browser says. */
export function checkUpload(name: string, mime: string, size: number): string {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  const want = EXT[ext];
  if (!want) throw new Error('Only PDF, DOCX, PPTX, JPG/PNG or MP4 files can be uploaded.');
  if (mime && mime !== want && !(want === 'image/jpeg' && mime === 'image/jpg')) throw new Error(`“${name}” doesn’t look like a ${ext.toUpperCase()} file.`);
  if (!Number.isFinite(size) || size <= 0) throw new Error(`“${name}” is empty.`);
  if (size > MAX_FILE) throw new Error(`“${name}” is larger than 50 MB.`);
  return want;
}

const sb = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const localDir = () => path.join(process.cwd(), '.data', 'uploads', BUCKET);
const sig = (key: string, exp: number) => createHmac('sha256', process.env.SESSION_SECRET || 'local-dev-upload-key').update(`${key}|${exp}`).digest('hex');

export function newKey(ownerId: string, name: string) {
  const safe = name.normalize('NFKD').replace(/[^\w.\-]+/g, '_').replace(/_+/g, '_').slice(-80) || 'file';
  return `${ownerId}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}-${safe}`;
}

/** Where the browser PUTs the file. */
export async function uploadTarget(key: string): Promise<{ url: string; headers: Record<string, string> }> {
  if (usingSupabase()) {
    const { data, error } = await sb().storage.from(BUCKET).createSignedUploadUrl(key);
    if (error || !data) throw new Error(`Upload could not start: ${error?.message ?? 'no URL'}`);
    return { url: data.signedUrl, headers: {} };
  }
  const exp = Date.now() + 15 * 60_000;
  return { url: `/api/teaching/local-upload?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig(key, exp)}`, headers: {} };
}

export function localUploadAllowed(key: string, exp: number, given: string) {
  if (usingSupabase() || !Number.isFinite(exp) || exp < Date.now()) return false;
  const want = Buffer.from(sig(key, exp));
  const got = Buffer.from(given);
  return want.length === got.length && timingSafeEqual(want, got) && !key.includes('..');
}
export async function writeLocal(key: string, bytes: Uint8Array) {
  const file = path.join(localDir(), key);
  if (!file.startsWith(localDir())) throw new Error('bad key');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, bytes);
}
export async function readLocal(key: string) {
  const file = path.join(localDir(), key);
  if (!file.startsWith(localDir())) return null;
  return fs.readFile(file).catch(() => null);
}

/** A short-lived link to the file (Supabase), or null locally (the route streams the file itself). */
export async function signedDownload(key: string, name: string, inline: boolean): Promise<string | null> {
  if (!usingSupabase()) return null;
  const { data, error } = await sb().storage.from(BUCKET).createSignedUrl(key, 120, inline ? undefined : { download: name });
  if (error || !data) throw new Error('File not found');
  return data.signedUrl;
}

export async function removeFiles(keys: string[]) {
  if (!keys.length) return;
  try {
    if (usingSupabase()) await sb().storage.from(BUCKET).remove(keys);
    else for (const k of keys) await fs.rm(path.join(localDir(), k), { force: true });
  } catch (e) {
    console.error('[teaching] file remove failed', (e as Error).message);
  }
}
