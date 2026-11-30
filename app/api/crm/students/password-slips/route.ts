import { officeSetStudentPassword } from '@/lib/app/studentAccount';
import { passwordSlipsPdf } from '@/lib/studentRecords/pdf';
import { file, isResp, readableRecords, staffForRecords } from '@/lib/studentRecords/routes';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Bulk "Generate passwords" → printable slips (POST only: it changes passwords). Each ticked student gets a new
 * temporary password that must be changed at first login. Test students are included only when ticked.
 */
export async function POST(req: Request) {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  if (!R.canDelete(u)) return new Response('Only the admin office generates student passwords.', { status: 403 });
  const fd = await req.formData();
  const ids = fd.getAll('ids').map(String).filter(Boolean);
  if (!ids.length) return new Response('Tick at least one student, then press Generate passwords.', { status: 400 });
  const list = (await readableRecords(u, ids.join(','))).slice(0, 200);
  const rows = [];
  for (const s of list) {
    const p = R.effectiveProfile(s);
    rows.push({ s, password: await officeSetStudentPassword(s.id, null, u.fullName), section: `${p.class?.cls ?? ''} ${p.class?.stream ?? ''} Sec ${p.class?.section ?? ''} · ${p.class?.campus ?? ''}` });
  }
  await R.logAccess(u, null, `passwords:generated:${rows.length}`);
  return file(await passwordSlipsPdf(rows), `BJC_password_slips_${rows.length}.pdf`, 'application/pdf', true);
}
