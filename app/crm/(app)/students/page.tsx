import Link from 'next/link';
import { redirect } from 'next/navigation';
import { StudentSearch } from '@/components/crm/StudentSearch';
import { ActionForm, Submit } from '@/components/crm/forms';
import { CheckAll } from '@/components/crm/records';
import { Empty } from '@/components/crm/ui';
import { approveFormAction, bulkClassAction, facultyAccessAction, saveViewAction } from '@/app/crm/records-actions';
import { LiveRefresh } from '@/components/LiveRefresh';
import { ApprovalBadge, ConcessionQueue } from '@/components/crm/recordBits';
import { canDecideConcession, concessionsFor, staleDocumentCount } from '@/lib/studentRecords/extras';
import { requireStaff } from '@/lib/crm/auth';
import { todayIST } from '@/lib/dates';
import { getRecordStore } from '@/lib/records';
import { canManageSignups } from '@/lib/app/pendingAdmin';
import { completeness, feeSummary, normPhone, withAutoFields } from '@/lib/studentRecords/calc';
import { srRecent, srViews } from '@/lib/studentRecords/collections';
import { CAMPUSES, CLASSES, SECTIONS, STREAM_SHORT, STUDENT_STATUSES, TRACKS } from '@/lib/studentRecords/fields';
import * as R from '@/lib/studentRecords/service';
import { SignupTools } from './SignupTools';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Students' };

type SP = Record<string, string | undefined>;
const COLUMNS = { app: 'Application No.', cls: 'Class', stream: 'Stream', section: 'Section', campus: 'Campus', track: 'Track', status: 'Status', stay: 'Stay', guardian: 'Guardian', phone: 'Guardian phone', fee: 'Fee status', pending: 'Pending', complete: 'Complete %' } as const;
type Col = keyof typeof COLUMNS;
const DEFAULT_COLS: Col[] = ['app', 'cls', 'stream', 'section', 'campus', 'status', 'stay', 'guardian', 'fee'];
const PAGE = 50;

export default async function StudentsPage({ searchParams: sp }: { searchParams: SP }) {
  const user = await requireStaff();
  if (!R.canOpenRecords(user)) return <Empty>You do not have access to student records.</Empty>;
  const office = canManageSignups(user);
  if (!R.recordsAvailable()) return <Empty>Student Records needs the Supabase database.</Empty>;
  const all = await R.listStudents();
  const ownOnly = await R.facultyOwnSectionsOnly();
  const readable = (await Promise.all(all.map(async (s) => ((await R.canReadStudent(user, s, ownOnly)) ? s : null)))).filter(Boolean) as R.StudentRec[];
  const teacher = ['faculty', 'class_teacher'].includes(user.roles[0]);
  const mineIds = teacher ? new Set((await Promise.all(readable.map(async (s) => ((await R.isOwnStudent(user, s)) ? s.id : null)))).filter(Boolean) as string[]) : null;

  // ---- search: a Register Number / Application Number opens the student directly; filters never apply to a search
  const rawQ = (sp.q ?? '').trim().slice(0, 60);
  let notice: string | null = null;
  if (rawQ) {
    const cid = R.normCid(rawQ), app = rawQ.toUpperCase().replace(/\s+/g, '');
    const exact = all.find((s) => s.collegeId === cid) ?? all.find((s) => (s.applicationNo ?? '').toUpperCase() === app);
    await R.logAccess(user, exact?.id ?? null, `search:${rawQ}`);
    if (exact && readable.some((s) => s.id === exact.id)) redirect(`/crm/students/${exact.collegeId}`);
    if (exact) notice = `${exact.collegeId} is not in your sections. Ask the Academic Coordinator.`;
    else if (/^BJC/i.test(rawQ) && /\d{4}$/.test(cid)) notice = `No student found with register number ${cid}. Check the number.`;
  }
  const recent = (await srRecent.list(getRecordStore(), { k1: user.id, limit: 50 })).map((r) => r.data).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  const fees = R.canSeeFees(user);
  const [pays, settings, views] = await Promise.all([fees ? R.allPayments() : Promise.resolve([]), R.feeSettings(), srViews.list(getRecordStore(), { k1: user.id })]);
  const today = todayIST();
  const rows = readable.map((s) => {
    const p = withAutoFields(R.effectiveProfile(s));
    const f = fees ? feeSummary(p, pays.filter((x) => x.studentId === s.id || x.leadId === s.leadId), settings.termDates, today) : null;
    return { s, p, f };
  });
  const q = rawQ.toLowerCase();
  const qPhone = normPhone(q);
  const filtersOn = ['campus', 'cls', 'stream', 'section', 'track', 'status', 'stay', 'fee', 'test', 'approval'].some((k) => sp[k]);
  const filtered = notice ? [] : rows.filter(({ s, p, f }) => {
    const v = (x: unknown) => String(x ?? '');
    if (q) { // a search looks across every campus, class, stream, section, track and status
      const phones = [p.student?.mobile, p.father?.mobile, p.mother?.mobile, p.guardian?.mobile].map((x) => normPhone(x));
      return [s.fullName, s.collegeId ?? '', s.applicationNo ?? ''].some((x) => x.toLowerCase().includes(q)) || (s.collegeId ?? '').replace(/-/g, '').toLowerCase().includes(q.replace(/[-\s]/g, '')) || (qPhone.length >= 4 && phones.some((x) => x.includes(qPhone)));
    }
    // browsing: teachers start with their own sections; any filter widens to everything they can read
    if (mineIds && !sp.all && !filtersOn && !mineIds.has(s.id)) return false;
    if (sp.campus && v(p.class?.campus ?? p.admission?.campus) !== sp.campus) return false;
    if (sp.cls && v(p.class?.cls ?? p.admission?.admissionClass) !== sp.cls) return false;
    if (sp.stream && v(p.class?.stream) !== sp.stream && !v(p.admission?.stream).startsWith(sp.stream)) return false;
    if (sp.section && v(p.class?.section ?? p.admission?.section) !== sp.section) return false;
    if (sp.track && v(p.admission?.track) !== sp.track) return false;
    if (sp.status && v(p.admission?.studentStatus) !== sp.status) return false;
    if (sp.stay === 'hostel' && s.stay !== 'hostel') return false;
    if (sp.stay === 'day' && s.stay !== 'day') return false;
    if (sp.fee && f?.status !== sp.fee) return false;
    if (sp.test === '1' && !s.isTest) return false;
    if (sp.test === '0' && s.isTest) return false;
    if (sp.approval && s.approval !== sp.approval) return false;
    return true;
  });
  const colsel = sp.colsel as unknown as string | string[] | undefined;
  const cols = (colsel ? ([] as string[]).concat(colsel).flatMap((x) => x.split(',')) : DEFAULT_COLS).filter((c): c is Col => c in COLUMNS && (fees || !['fee', 'pending'].includes(c)));
  const page = Math.max(1, Number(sp.page) || 1);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE);
  const qs = (patch: SP) => { const u = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]); return `?${u}`; };
  const cell = (c: Col, r: (typeof rows)[number]) => {
    const { s, p, f } = r;
    switch (c) {
      case 'app': return <span className="font-mono">{s.applicationNo ?? '—'}</span>;
      case 'cls': return String(p.class?.cls ?? p.admission?.admissionClass ?? '—');
      case 'stream': return String(p.class?.stream ?? p.admission?.stream ?? '—');
      case 'section': return String(p.class?.section ?? p.admission?.section ?? '—');
      case 'campus': return String(p.class?.campus ?? p.admission?.campus ?? '—');
      case 'track': return String(p.admission?.track ?? '—');
      case 'status': return String(p.admission?.studentStatus ?? 'Active');
      case 'stay': return s.stay === 'hostel' ? 'Hostel' : 'Day';
      case 'guardian': return String(p.guardian?.name ?? s.guardianName);
      case 'phone': return <span className="font-mono">{R.maskPhone(user, p.guardian?.mobile ?? s.guardianPhone.replace('+91', ''))}</span>;
      case 'fee': return f ? <span className={f.status === 'Overdue' ? 'font-semibold text-maroon dark:text-gold' : ''}>{f.status}</span> : '—';
      case 'pending': return f ? <span className="font-mono">₹{f.pending.toLocaleString('en-IN')}</span> : '—';
      case 'complete': return `${completeness(p).pct}%`;
    }
  };
  const sel = 'input py-2 text-sm';
  const opts = (name: string, label: string, list: readonly string[]) => <select name={name} defaultValue={sp[name] ?? ''} aria-label={label} className={sel}><option value="">{label}: all</option>{list.map((x) => <option key={x}>{x}</option>)}</select>;
  const exportIds = filtered.map((r) => r.s.id).join(',');
  const approver = R.canApprove(user);
  const pendingCount = readable.filter((x) => x.approval === 'pending').length;
  const decider = canDecideConcession(user);
  const [staleDocs, concessions] = await Promise.all([R.canImport(user) ? staleDocumentCount() : Promise.resolve(0), decider ? concessionsFor() : Promise.resolve([])]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-heading">Students</h1>
          <p className="text-sm text-muted" data-testid="students-count">{rawQ ? `${filtered.length} match${filtered.length === 1 ? '' : 'es'} for “${rawQ}”` : `${filtered.length} of ${readable.length} students${mineIds && !filtersOn && !sp.all ? ' · showing your sections' : ''}`}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm" data-testid="students-toolbar">
          {R.canImport(user) && <Link href="/crm/students/new" className="btn-primary py-1.5">+ Add student</Link>}
          {R.canImport(user) && <Link href="/crm/students/import" className="btn-outline py-1.5">Import from Excel</Link>}
          <a href={`/api/crm/students/export?ids=${filtered.length === readable.length ? 'all' : exportIds}${sp.test ? '' : ''}`} className="btn-outline py-1.5">Export Excel</a>
          <a href={`/api/crm/students/export?format=pdf&ids=${filtered.length === readable.length ? 'all' : exportIds}`} className="btn-outline py-1.5">Export PDF</a>
          {R.canImport(user) && <a href="/api/crm/students/template" className="btn-outline py-1.5">Download template</a>}
          {R.canAttendance(user) && <Link href="/crm/students/attendance" className="btn-outline py-1.5">Attendance</Link>}
          {R.canMarks(user) && <Link href="/crm/students/marks" className="btn-outline py-1.5">Marks</Link>}
          {R.canImport(user) && <Link href="/crm/students/checks" className="btn-outline py-1.5">Data checks</Link>}
          {R.canDelete(user) && <Link href="/crm/students/bin" className="btn-outline py-1.5">Recycle Bin</Link>}
          <Link href="/crm/students/hostel" className="btn-outline py-1.5">Hostel beds</Link>
          {R.canDelete(user) && <Link href="/crm/students/logins" className="btn-outline py-1.5" data-testid="logins-link">Student logins</Link>}
        </div>
      </div>
      <LiveRefresh seconds={30} />
      {sp.msg && <p role="status" data-testid="list-msg" className="rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-green-900 dark:bg-green-950/40 dark:text-green-200">{sp.msg}</p>}
      {approver && pendingCount > 0 && <p className="rounded-xl border border-gold bg-gold-100/60 px-3 py-2 text-sm dark:bg-gold/10" data-testid="pending-banner"><b>{pendingCount}</b> student record{pendingCount === 1 ? '' : 's'} waiting for approval. <Link href="/crm/students?approval=pending" className="underline">Show them</Link></p>}
      {R.canImport(user) && staleDocs > 0 && <p className="rounded-xl border border-line bg-surface px-3 py-2 text-sm">{staleDocs} document{staleDocs === 1 ? '' : 's'} pending verification for more than 7 days. <Link href="/crm/students/checks" className="underline">Data checks</Link></p>}
      {decider && concessions.length > 0 && <ConcessionQueue rows={concessions} names={new Map(all.map((x) => [x.id, `${x.collegeId} · ${x.fullName}`]))} />}
      {office && <details open={!!sp.view} className="rounded-2xl border border-line bg-surface p-3" data-testid="signup-tools"><summary className="cursor-pointer text-sm font-semibold">Student sign-ups and older import tools</summary><SignupTools user={user} view={sp.view ?? 'pending'} /></details>}

      <section className="space-y-2 rounded-2xl border border-line bg-surface p-4">
        <StudentSearch initial={rawQ} />
        {notice && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-900 dark:bg-red-950/40 dark:text-red-200" data-testid="search-notice">{notice}</p>}
        {recent.length > 0 && (
          <p className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="recent-students"><span className="text-muted">Recently opened:</span>
            {recent.map((r) => <Link key={r.studentId} href={`/crm/students/${r.collegeId}`} className="rounded-full border border-line px-2 py-0.5 hover:bg-bg"><span className="font-mono">{r.collegeId}</span> {r.name}</Link>)}
          </p>
        )}
        {mineIds && !rawQ && <p className="text-xs text-muted">Type any Register Number to open that student. Students outside your sections open read-only.{!sp.all && !filtersOn && <> <Link href="/crm/students?all=1" className="underline">Browse all students</Link></>}</p>}
      </section>
      {(user.roles.includes('super_admin') || user.roles.includes('developer')) && (
        <ActionForm action={facultyAccessAction} reset={false} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2 text-sm">
          <span className="font-semibold">Teacher access:</span>
          <label className="flex items-center gap-1.5"><input type="checkbox" name="ownOnly" value="1" defaultChecked={ownOnly} className="h-4 w-4 accent-maroon" data-testid="own-only" /> Teachers see only their own sections</label>
          <Submit className="btn-outline py-1 text-xs">Save</Submit>
          <span className="text-xs text-muted">Off: teachers open any student by Register Number, read-only outside their sections.</span>
        </ActionForm>
      )}
      <details open={filtersOn} className="rounded-2xl border border-line bg-surface p-3" data-testid="more-filters">
        <summary className="cursor-pointer text-sm font-semibold">More filters {filtersOn ? '(on)' : '(for browsing lists; all set to “All”)'}</summary>
      <form method="get" className="mt-2 flex flex-wrap items-end gap-2">
        {opts('campus', 'Campus', CAMPUSES)}{opts('cls', 'Class', CLASSES)}{opts('stream', 'Stream', STREAM_SHORT)}{opts('section', 'Section', SECTIONS)}{opts('track', 'Track', TRACKS)}{opts('status', 'Status', STUDENT_STATUSES)}
        <select name="stay" defaultValue={sp.stay ?? ''} aria-label="Stay" className={sel}><option value="">Hostel / day: all</option><option value="hostel">Hostel</option><option value="day">Day scholar</option></select>
        {fees && <select name="fee" defaultValue={sp.fee ?? ''} aria-label="Fee status" className={sel}><option value="">Fee status: all</option>{['Paid', 'Partially Paid', 'Overdue', 'Not Paid'].map((x) => <option key={x}>{x}</option>)}</select>}
        <select name="test" defaultValue={sp.test ?? ''} aria-label="Test data" className={sel}><option value="">Real + test</option><option value="0">Real only</option><option value="1">Test only</option></select>
        <select name="approval" defaultValue={sp.approval ?? ''} aria-label="Approval" className={sel} data-testid="approval-filter"><option value="">Approval: all</option><option value="pending">Pending approval</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
        <details className="relative"><summary className="btn-outline cursor-pointer py-2 text-sm">Columns</summary>
          <div className="absolute z-20 mt-1 grid w-56 gap-1 rounded-xl border border-line bg-surface p-2 text-sm shadow">{(Object.keys(COLUMNS) as Col[]).filter((c) => fees || !['fee', 'pending'].includes(c)).map((c) => <label key={c} className="flex gap-2"><input type="checkbox" name="colsel" value={c} defaultChecked={cols.includes(c)} className="accent-maroon" />{COLUMNS[c]}</label>)}</div>
        </details>
        <button className="btn-primary py-2 text-sm">Apply filters</button>
        <Link href="/crm/students" className="pb-2 text-sm underline" data-testid="clear-filters">Clear filters</Link>
      </form>
      </details>
          <div className="flex flex-wrap items-center gap-2 text-xs">
        {views.length > 0 && <span className="text-muted">Saved views:</span>}
        {views.map((v) => <Link key={v.id} href={`/crm/students?${v.data.query}`} className="rounded-full border border-line px-2 py-0.5 hover:bg-bg">{v.data.name}</Link>)}
        <ActionForm action={saveViewAction} quiet className="flex items-center gap-1"><input type="hidden" name="query" value={new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== 'page') as [string, string][]).toString()} /><input name="name" placeholder="Save this view as…" className="input py-1 text-xs" /><Submit className="text-xs underline">Save</Submit></ActionForm>
      </div>

      {shown.length === 0 ? <Empty>No students match.</Empty> : (
        <ActionForm action={bulkClassAction} reset={false} className="space-y-2">
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="table-base min-w-[900px] text-[13px]" data-testid="students-table">
              <thead><tr><th><CheckAll /></th><th>Register No.</th><th>Student</th><th>Approval</th>{cols.map((c) => <th key={c}>{COLUMNS[c]}</th>)}<th>Actions</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.s.id}>
                    <td><input type="checkbox" name="ids" value={r.s.id} className="h-4 w-4 accent-maroon" aria-label={`Select ${r.s.fullName}`} /></td>
                    <td><Link href={`/crm/students/${r.s.collegeId}`} className="font-mono font-semibold text-heading underline-offset-2 hover:underline" data-testid="reg-link">{r.s.collegeId}</Link></td>
                    <td>{r.s.fullName}{r.s.isTest && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900">test</span>}</td>
                    <td><ApprovalBadge status={r.s.approval} /></td>
                    {cols.map((c) => <td key={c}>{cell(c, r)}</td>)}
                    <td className="whitespace-nowrap" data-testid="row-actions">
                      <Link href={`/crm/students/${r.s.collegeId}`} className="mr-1 rounded border border-line px-1.5 py-0.5 text-xs hover:bg-bg">View</Link>
                      {R.canEditSection(user, 'student') && <Link href={`/crm/students/${r.s.collegeId}?tab=personal&edit=student`} className="mr-1 rounded border border-line px-1.5 py-0.5 text-xs hover:bg-bg">Edit</Link>}
                      {approver && r.s.approval !== 'approved' && <button type="submit" formAction={approveFormAction.bind(null, { studentId: r.s.id, status: 'approved' })} className="mr-1 rounded bg-green-700 px-1.5 py-0.5 text-xs font-semibold text-white hover:bg-green-800" data-testid="row-approve">Approve</button>}
                      {R.canDelete(user) && <Link href={`/crm/students/${r.s.collegeId}#delete`} className="rounded border border-maroon px-1.5 py-0.5 text-xs text-maroon hover:bg-maroon hover:text-white dark:border-gold dark:text-gold">Delete</Link>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <input type="hidden" name="back" value={`/crm/students${qs({ msg: undefined })}`} />
          {approver && (
            <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-green-700/40 bg-green-50/60 p-3 text-sm dark:bg-green-950/20" data-testid="approval-bar">
              <span className="font-semibold">Approval:</span>
              <button type="submit" formAction={approveFormAction.bind(null, { status: 'approved' })} className="rounded-lg bg-green-700 px-3 py-1.5 font-semibold text-white hover:bg-green-800" data-testid="approve-ticked">Approve ticked</button>
              <label><span className="label">Reason (to reject)</span><input name="note" className="input py-1.5" /></label>
              <button type="submit" formAction={approveFormAction.bind(null, { status: 'rejected' })} className="btn-outline py-1.5 text-sm text-maroon">Reject ticked</button>
              {pendingCount > 0 && <button type="submit" formAction={approveFormAction.bind(null, { status: 'approved', all: true })} className="rounded-lg border-2 border-green-700 px-3 py-1.5 font-semibold text-green-800 hover:bg-green-700 hover:text-white dark:text-green-300" data-testid="approve-all">Approve all pending ({pendingCount})</button>}
            </div>
          )}
          {R.canEditSection(user, 'class') && (
            <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface p-3 text-sm">
              <span className="font-semibold">Bulk update ticked students:</span>
              <label><span className="label">Section</span><select name="section" className="input py-1.5"><option value="">—</option>{SECTIONS.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label><span className="label">Class teacher</span><input name="classTeacher" className="input py-1.5" /></label>
              <label className="flex items-center gap-1 pb-2"><input type="checkbox" name="promote" value="1" className="accent-maroon" /> Promote XI → XII</label>
              <label><span className="label">New academic year</span><input name="academicYear" placeholder="2027-28" className="input py-1.5" /></label>
              <Submit className="btn-outline py-1.5 text-sm">Apply</Submit>
              {R.tabsFor(user).includes('personal') && <a href={`/api/crm/students/id-cards?ids=${shown.map((r) => r.s.id).join(',')}`} className="btn-outline py-1.5 text-sm">ID cards (this page)</a>}
              {R.canDelete(user) && <button type="submit" formAction="/api/crm/students/password-slips" formMethod="post" formTarget="_blank" formEncType="multipart/form-data" className="btn-outline py-1.5 text-sm" data-testid="gen-passwords">Generate passwords → slips (ticked)</button>}
            </div>
          )}
        </ActionForm>
      )}
      {pages > 1 && (
        <nav className="flex items-center gap-2 text-sm" aria-label="Pages">
          {page > 1 && <Link href={qs({ page: String(page - 1) })} className="underline">← Previous</Link>}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages && <Link href={qs({ page: String(page + 1) })} className="underline">Next →</Link>}
        </nav>
      )}
    </div>
  );
}
