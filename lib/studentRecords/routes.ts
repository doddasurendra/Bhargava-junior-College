import 'server-only';
import { requireStaff } from '../crm/auth';
import type { Staff } from '../crm/types';
import * as R from './service';

/** Shared bits for the /api/crm/students/* routes. */
export async function staffForRecords(): Promise<Staff | Response> {
  const u = await requireStaff();
  if (!R.canOpenRecords(u)) return new Response('Forbidden', { status: 403 });
  if (!R.recordsAvailable()) return new Response('Student Records needs the database.', { status: 503 });
  return u;
}
export const isResp = (x: unknown): x is Response => x instanceof Response;
export function file(bytes: Uint8Array | Buffer, name: string, type: string, inline = false) {
  return new Response(bytes as unknown as BodyInit, { headers: { 'Content-Type': type, 'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${name.replace(/[^\w.\-]/g, '_')}"`, 'Cache-Control': 'private, no-store' } });
}
export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** ids=all | comma list of student uuids → the records this user may read. */
export async function readableRecords(u: Staff, ids: string | null) {
  const all = await R.listStudents();
  const want = !ids || ids === 'all' ? all : all.filter((s) => ids.split(',').includes(s.id));
  const ok = await Promise.all(want.map(async (s) => ((await R.canReadStudent(u, s)) ? s : null)));
  return ok.filter(Boolean) as R.StudentRec[];
}
