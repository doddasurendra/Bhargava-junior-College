import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/crm/forms';
import { FieldInputs, FieldView, fmtValue } from '@/components/crm/recordFields';
import { Empty, Panel } from '@/components/crm/ui';
import { addPaymentAction, decidePaymentDeleteAction, deleteDocumentAction, feeSettingsAction, markAttendanceAction, requestPaymentDeleteAction, saveSectionAction, setPasswordAction, softDeleteAction, uploadDocumentAction } from '@/app/crm/records-actions';
import { requireStaff } from '@/lib/crm/auth';
import { getLang } from '@/lib/i18n-server';
import { todayIST } from '@/lib/dates';
import { completeness } from '@/lib/studentRecords/calc';
import { DOC_KINDS, DOC_LABELS } from '@/lib/studentRecords/collections';
import { ATTENDANCE_STATUSES, DOC_STATUSES, FEE_COMPONENTS, labelOf, PAYMENT_MODES, SECTION, SECTION_DEFS, TERMS, type TabKey } from '@/lib/studentRecords/fields';
import * as R from '@/lib/studentRecords/service';
import { LegacyPanels } from './LegacyPanels';
import { getRecordStore } from '@/lib/records';
import { srRecent } from '@/lib/studentRecords/collections';
import { LiveRefresh } from '@/components/LiveRefresh';
import { ApprovalBadge } from '@/components/crm/recordBits';
import { approveAction, decideConcessionAction, requestConcessionAction } from '@/app/crm/records-actions';
import { canDecideConcession, canRequestConcession, concessionsFor } from '@/lib/studentRecords/extras';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Student 360°' };

const TAB_LABELS: Record<TabKey, string> = { overview: 'Overview', personal: 'Personal & Parents', address: 'Address', school: 'School / SSC', admission: 'Admission & BSAT', class: 'Class', hostel: 'Hostel & Transport', fees: 'Fees', documents: 'Documents', attendance: 'Attendance', ipe: 'IPE Results', competitive: 'Competitive Results', entrance: 'Entrance Scores', medical: 'Medical & Safety', history: 'Change history', notes: 'Notes & mentoring' };
const TAB_SECTIONS: Partial<Record<TabKey, string[]>> = { personal: ['student', 'father', 'mother', 'guardian', 'emergency', 'consent'], address: ['address'], school: ['ssc'], admission: ['admission', 'bsat'], class: ['class'], hostel: ['hostel'], entrance: ['entrance'], medical: ['medical'], fees: ['fee'] };
const money = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `₹${n.toLocaleString('en-IN')}`);

export default async function Student360({ params, searchParams }: { params: { id: string }; searchParams: { tab?: string; edit?: string } }) {
  const user = await requireStaff();
  if (!R.canOpenRecords(user)) notFound();
  if (!R.recordsAvailable()) return <Empty>Student Records needs the Supabase database.</Empty>;
  const s = await R.getStudentRec(params.id);
  if (!s || !(await R.canReadStudent(user, s))) notFound();
  const own = await R.isOwnStudent(user, s);
  // "Recently opened" on the Students page
  await srRecent.put(getRecordStore(), { staffId: user.id, studentId: s.id, collegeId: s.collegeId ?? '', name: s.fullName, at: new Date().toISOString() }, `${user.id}:${s.id}`).catch(() => undefined);
  const tabs = R.tabsFor(user);
  const tab = (tabs.includes(searchParams.tab as TabKey) ? searchParams.tab : 'overview') as TabKey;
  const lang = getLang();
  const rec = await R.fullRecord(s);
  const p = rec.profile;
  if (['fees', 'documents', 'medical'].includes(tab)) await R.logAccess(user, s.id, `view:${tab}`);
  const mask = (v: unknown) => R.maskPhone(user, v);
  const base = `/crm/students/${s.collegeId}`;
  const comp = completeness(p);
  const att = rec.attendance;
  const present = att.filter((a) => a.status === 'Present' || a.status === 'Late').length + att.filter((a) => a.status === 'Half Day').length * 0.5;
  const attPct = att.length ? Math.round((present / att.length) * 1000) / 10 : null;
  const ipe = rec.results.filter((r) => r.exam?.kind === 'IPE'), comp2 = rec.results.filter((r) => r.exam?.kind !== 'IPE');
  const photo = rec.documents.find((d) => d.kind === 'photo' && d.path);
  const concessions = tab === 'fees' ? await concessionsFor(s.id) : [];

  return (
    <div className="space-y-4">
      <Link href="/crm/students" className="text-sm text-muted underline">← Students</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {photo ? <img src={`/api/crm/students/doc/${encodeURIComponent(photo.id)}`} alt="" className="h-16 w-16 rounded-xl object-cover" /> : <div className="grid h-16 w-16 place-items-center rounded-xl bg-navy text-xl font-semibold text-white">{s.fullName.split(' ').map((w) => w[0]).slice(0, 2).join('')}</div>}
          <div>
            <h1 className="font-display text-3xl text-heading" data-testid="s360-name">{s.fullName}{s.isTest && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 align-middle text-[11px] font-semibold uppercase text-amber-900">test</span>}</h1>
            <p className="text-sm text-muted"><span className="font-mono" data-testid="s360-id">{s.collegeId}</span> · App. {s.applicationNo ?? '—'} · {fmtValue(undefined, p.class?.cls)} {fmtValue(undefined, p.class?.stream)} · Sec {fmtValue(undefined, p.class?.section)} · {fmtValue(undefined, p.class?.campus ?? p.admission?.campus)} · {fmtValue(undefined, p.admission?.studentStatus)}</p>
            <p className="mt-1"><ApprovalBadge status={s.approval} />{s.approvedAt && <span className="ml-2 text-xs text-muted">{s.approval === 'approved' ? 'approved' : s.approval} {new Date(s.approvedAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}{s.approvalNote ? ` · ${s.approvalNote}` : ''}</span>}</p>
            <p className="text-xs text-muted">Last updated {new Date(s.updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} · record {comp.pct}% complete</p>
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2" data-testid="s360-actions">
          {R.canApprove(user) && s.approval !== 'approved' && <ActionForm action={approveAction} quiet className="inline"><input type="hidden" name="studentId" value={s.id} /><input type="hidden" name="status" value="approved" /><Submit className="rounded-lg bg-green-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-800">Approve</Submit></ActionForm>}
          {R.canApprove(user) && s.approval !== 'rejected' && <details className="relative"><summary className="btn-outline cursor-pointer py-1.5 text-sm text-maroon">Reject…</summary><ActionForm action={approveAction} className="absolute right-0 z-20 mt-1 w-64 space-y-2 rounded-xl border border-line bg-surface p-3 shadow"><input type="hidden" name="studentId" value={s.id} /><input type="hidden" name="status" value="rejected" /><input name="note" required placeholder="Reason" className="input py-1 text-sm" /><Submit className="btn-outline py-1 text-sm text-maroon">Reject record</Submit></ActionForm></details>}
          {R.canEditSection(user, 'student') && <Link href={`${base}?tab=personal&edit=student`} className="btn-primary py-1.5 text-sm" data-testid="s360-edit">Edit / Update</Link>}
          {R.canDelete(user) && <Link href={`${base}#delete`} className="btn-outline py-1.5 text-sm text-maroon">Delete</Link>}
          <a href={`/api/crm/students/${s.collegeId}/pdf`} className="btn-outline py-1.5 text-sm">Print record (PDF)</a>
          {tabs.includes('personal') && <a href={`/api/crm/students/id-cards?ids=${s.id}`} className="btn-outline py-1.5 text-sm">ID card</a>}
          <a href={`/api/crm/students/export?ids=${s.id}`} className="btn-outline py-1.5 text-sm">Excel</a>
        </div>
      </div>

      {!searchParams.edit && <LiveRefresh seconds={30} />}
      {!own && <p role="status" data-testid="view-only" className="rounded-xl border border-line bg-bg px-3 py-2 text-sm">Not in your sections – view only. You can see academics and attendance; marking attendance and entering marks is for the student's own teachers.</p>}
      <nav role="tablist" aria-label="Student record" className="flex flex-wrap gap-1 border-b border-line" data-testid="s360-tabs">
        {tabs.map((t) => <Link key={t} role="tab" aria-selected={t === tab} href={`${base}?tab=${t}`} className={`rounded-t-lg px-3 py-1.5 text-sm ${t === tab ? 'bg-navy text-white dark:bg-gold dark:text-navy' : 'text-muted hover:text-heading'}`}>{TAB_LABELS[t]}</Link>)}
      </nav>

      {tab === 'overview' && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Panel title="Student">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted">Register No.</dt><dd className="font-mono">{s.collegeId}</dd>
              <dt className="text-muted">Gender · DOB</dt><dd>{fmtValue(undefined, p.student?.gender)} · {fmtValue(SECTION.student.fields[4], p.student?.dob)}</dd>
              <dt className="text-muted">Class</dt><dd>{fmtValue(undefined, p.class?.cls)} · {fmtValue(undefined, p.class?.stream)} · {fmtValue(undefined, p.class?.section)}</dd>
              <dt className="text-muted">Campus</dt><dd>{fmtValue(undefined, p.class?.campus ?? p.admission?.campus)}</dd>
              <dt className="text-muted">Track</dt><dd>{fmtValue(undefined, p.admission?.track)}</dd>
              <dt className="text-muted">Stay</dt><dd>{fmtValue(undefined, p.hostel?.residential)}</dd>
              <dt className="text-muted">Blood group</dt><dd>{fmtValue(undefined, p.student?.bloodGroup)}</dd>
              <dt className="text-muted">Class teacher</dt><dd>{fmtValue(undefined, p.class?.classTeacher)}</dd>
            </dl>
          </Panel>
          <Panel title="Contacts">
            <ul className="space-y-1 text-sm">
              {(['father', 'mother', 'guardian'] as const).map((k) => <li key={k} className="flex justify-between gap-2"><span>{fmtValue(undefined, p[k]?.name)} <span className="text-xs capitalize text-muted">{k === 'guardian' ? fmtValue(undefined, p.guardian?.relationship) : k}</span></span><span className="font-mono text-xs">{mask(p[k]?.mobile) || '—'}</span></li>)}
              <li className="flex justify-between gap-2 border-t border-line pt-1"><span>Emergency: {fmtValue(undefined, p.emergency?.name)}</span><span className="font-mono text-xs">{mask(p.emergency?.number) || '—'}</span></li>
            </ul>
          </Panel>
          <Panel title="At a glance">
            <ul className="space-y-1 text-sm">
              <li>Attendance: <b data-testid="s360-att">{attPct === null ? 'not recorded' : `${attPct}%`}</b>{att.length ? ` over ${att.length} days` : ''}</li>
              {ipe.length > 0 && <li>Last IPE: <b>{ipe.at(-1)!.row?.pct ?? '—'}%</b> (rank {ipe.at(-1)!.row?.rank ?? '—'})</li>}
              {comp2.length > 0 && <li>Last competitive: <b>{comp2.at(-1)!.row?.pct ?? '—'}%</b> (rank {comp2.at(-1)!.row?.rank ?? '—'})</li>}
              {R.canSeeFees(user) && <li>Fees: <b data-testid="s360-fee-status">{rec.fees.status}</b> · paid {money(rec.fees.paid)} · pending {money(rec.fees.pending)}</li>}
              <li>Documents verified: {rec.documents.filter((d) => d.status === 'Verified').length}/{rec.documents.length || 6}</li>
              {comp.missing.length > 0 && <li className="text-xs text-maroon dark:text-gold">Missing: {comp.missing.slice(0, 4).join('; ')}{comp.missing.length > 4 ? '…' : ''}</li>}
            </ul>
          </Panel>
          {R.canDelete(user) && (
            <Panel title="Student login">
              <p className="mb-2 text-xs text-muted">Sign-in is Register Number + Name + Password. Set or generate a temporary password; it is shown once and the student must change it at first login.</p>
              <ActionForm action={setPasswordAction} reset={false} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="studentId" value={s.id} />
                <label className="block"><span className="label">Password (blank = generate)</span><input name="password" type="text" autoComplete="off" className="input py-1.5" data-testid="set-password" /></label>
                <label className="flex items-center gap-1.5 pb-2 text-sm"><input type="checkbox" name="mustChange" value="1" defaultChecked className="h-4 w-4 accent-maroon" data-testid="must-change" /> Student must change it at first sign-in</label>
                <Submit className="btn-outline py-1.5 text-sm">Set / reset password</Submit>
              </ActionForm>
            </Panel>
          )}
          {R.canDelete(user) && (
            <div id="delete"><Panel title="Delete student">
              <p className="mb-2 text-xs text-muted">Moves the record to the Recycle Bin for 30 days (restore any time). Type the Student ID to confirm.</p>
              <ActionForm action={softDeleteAction} className="space-y-2">
                <input type="hidden" name="studentId" value={s.id} />
                <input name="typed" required placeholder={s.collegeId ?? ''} className="input font-mono" aria-label="Type the Student ID" />
                <input name="reason" placeholder="Reason (optional)" className="input" />
                <Submit className="btn-outline py-1.5 text-sm text-maroon">Move to Recycle Bin</Submit>
              </ActionForm>
            </Panel></div>
          )}
        </div>
      )}

      {TAB_SECTIONS[tab]?.map((sec) => {
        const editable = R.canEditSection(user, sec) || (sec === 'hostel' && R.canEditSection(user, 'hostel', 'transportRoute'));
        const editing = searchParams.edit === sec && editable;
        const locked = sec === 'hostel' ? SECTION.hostel.fields.filter((f) => !R.canEditSection(user, 'hostel', f.key)).map((f) => f.key) : [];
        return (
          <Panel key={sec} title={labelOf(SECTION[sec], lang)} actions={editable && !editing ? <Link href={`${base}?tab=${tab}&edit=${sec}`} className="rounded-lg border border-navy px-2.5 py-1 text-sm font-semibold text-navy hover:bg-navy hover:text-white dark:border-gold dark:text-gold" data-testid={`edit-${sec}`}>Edit</Link> : undefined}>
            {editing ? (
              <ActionForm action={saveSectionAction} reset={false} className="space-y-3">
                <input type="hidden" name="studentId" value={s.id} /><input type="hidden" name="section" value={sec} />
                <FieldInputs section={sec} values={p[sec] ?? {}} lang={lang} locked={[...(sec === 'student' ? ['collegeId', 'photo'] : []), ...locked]} />
                <div className="flex gap-2"><Submit className="btn-primary py-1.5 text-sm">Save changes</Submit><Link href={`${base}?tab=${tab}`} className="btn-outline py-1.5 text-sm">Cancel</Link></div>
              </ActionForm>
            ) : <FieldView section={sec} values={p[sec] ?? {}} lang={lang} mask={mask} />}
          </Panel>
        );
      })}

      {tab === 'fees' && (
        <>
          <Panel title="Fee summary (calculated)">
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4" data-testid="fee-summary">
              {[['Total Fee', money(rec.fees.totalFee)], ['Total Concession', money(rec.fees.totalConcession)], ['Committed Fee', money(rec.fees.committed)], ['Total Fee Paid', money(rec.fees.paid)], ['Total Fee Pending', money(rec.fees.pending)], ['Fee Payment Status', rec.fees.status], ['Next Due Date', rec.fees.nextDue ?? '—'], ['Overdue Amount', money(rec.fees.overdue)]].map(([k, v]) => <div key={k}><dt className="text-[11px] uppercase text-muted">{k}</dt><dd className="font-mono" data-testid={`fee-${k.replace(/\s+/g, '-').toLowerCase()}`}>{v}</dd></div>)}
            </dl>
            <p className="mt-2 text-xs text-muted">Paid and pending are against the committed (course) fee. Overdue = terms due by today minus paid. Term due dates: {rec.settings.termDates.join(' · ')}.{rec.fees.otherPaid ? ` Other components paid: ${money(rec.fees.otherPaid)}.` : ''}</p>
          </Panel>
          <Panel title={`Payments (${rec.payments.length})`}>
            {rec.payments.length === 0 ? <Empty>No payments yet.</Empty> : (
              <div className="overflow-x-auto"><table className="table-base text-xs" data-testid="payments">
                <thead><tr><th>Date</th><th>Receipt</th><th className="text-right">Amount</th><th>Mode</th><th>Reference</th><th>Component</th><th>Term</th><th>Collected by</th><th>Remarks</th><th></th></tr></thead>
                <tbody>{rec.payments.map((x) => (
                  <tr key={x.id}><td>{x.paidOn}</td><td className="font-mono">{x.receiptNo ? <a className="underline" href={`/api/crm/students/receipt/${x.id}`}>{x.receiptNo}</a> : x.status}</td><td className="text-right font-mono">{money(x.amount)}</td><td>{x.mode}</td><td className="font-mono">{x.reference ?? '—'}</td><td>{x.component ?? '—'}</td><td>{x.term ?? '—'}</td><td>{x.collectedBy ?? '—'}</td><td>{x.remarks ?? ''}</td>
                    <td>{x.deleteRequestedAt ? (R.canApprovePayment(user) ? <span className="flex gap-1"><ActionForm action={decidePaymentDeleteAction} quiet><input type="hidden" name="paymentId" value={x.id} /><input type="hidden" name="approve" value="1" /><Submit className="text-xs underline text-maroon">Approve delete</Submit></ActionForm><ActionForm action={decidePaymentDeleteAction} quiet><input type="hidden" name="paymentId" value={x.id} /><input type="hidden" name="approve" value="0" /><Submit className="text-xs underline">Keep</Submit></ActionForm></span> : <span className="text-maroon">delete requested</span>)
                      : (R.canPayments(user) || R.canDelete(user)) && <details><summary className="cursor-pointer text-xs underline">Delete…</summary><ActionForm action={requestPaymentDeleteAction} className="mt-1 space-y-1"><input type="hidden" name="paymentId" value={x.id} /><input name="reason" required minLength={5} placeholder="Reason" className="input py-1 text-xs" /><Submit className="text-xs underline">Request deletion</Submit></ActionForm></details>}</td></tr>
                ))}</tbody>
              </table></div>
            )}
            {R.canPayments(user) && (
              <ActionForm action={addPaymentAction} className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-4">
                <input type="hidden" name="studentId" value={s.id} />
                <label><span className="label">Date</span><input name="paidOn" type="date" defaultValue={todayIST()} max={todayIST()} required className="input" /></label>
                <label><span className="label">Amount (₹)</span><input name="amount" inputMode="numeric" required className="input font-mono" data-testid="pay-amount" /></label>
                <label><span className="label">Mode</span><select name="mode" className="input">{PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}</select></label>
                <label><span className="label">Transaction reference</span><input name="reference" className="input font-mono" /></label>
                <label><span className="label">Fee component</span><select name="component" className="input">{FEE_COMPONENTS.map((m) => <option key={m}>{m}</option>)}</select></label>
                <label><span className="label">Term / instalment</span><select name="term" className="input">{TERMS.map((m) => <option key={m}>{m}</option>)}</select></label>
                <label className="sm:col-span-2"><span className="label">Remarks</span><input name="remarks" className="input" /></label>
                <div className="sm:col-span-4"><Submit className="btn-primary py-1.5 text-sm">Add payment + receipt</Submit></div>
              </ActionForm>
            )}
          </Panel>
          <Panel title="Concessions">
            {concessions.length === 0 ? <Empty>No concession requests.</Empty> : <ul className="mb-2 space-y-1 text-sm" data-testid="concessions">{concessions.map((c) => <li key={c.id} className="flex flex-wrap justify-between gap-2"><span>₹{c.amount.toLocaleString('en-IN')} · {c.reason} <span className="text-xs text-muted">({c.requestedBy}, {c.at.slice(0, 10)})</span></span><span className="flex items-center gap-2"><b className="capitalize">{c.status}</b>{c.decidedBy && <span className="text-xs text-muted">by {c.decidedBy}</span>}{c.status === 'pending' && canDecideConcession(user) && <><ActionForm action={decideConcessionAction} quiet><input type="hidden" name="id" value={c.id} /><input type="hidden" name="approve" value="1" /><Submit className="rounded bg-green-700 px-2 py-0.5 text-xs font-semibold text-white">Approve</Submit></ActionForm><ActionForm action={decideConcessionAction} quiet><input type="hidden" name="id" value={c.id} /><input type="hidden" name="approve" value="0" /><Submit className="text-xs text-maroon underline">Reject</Submit></ActionForm></>}</span></li>)}</ul>}
            {canRequestConcession(user) && (
              <ActionForm action={requestConcessionAction} className="flex flex-wrap items-end gap-2 border-t border-line pt-2">
                <input type="hidden" name="studentId" value={s.id} />
                <label><span className="label">Concession (₹)</span><input name="amount" inputMode="numeric" required className="input py-1.5 font-mono" /></label>
                <label className="min-w-[16rem] flex-1"><span className="label">Reason</span><input name="reason" required minLength={5} placeholder="BSAT rank, sibling, financial need…" className="input py-1.5" /></label>
                <Submit className="btn-outline py-1.5 text-sm">Request concession</Submit>
              </ActionForm>
            )}
            <p className="mt-1 text-xs text-muted">Requests go to the Principal or Management (Chairman / Director). On approval the concession is added to the fee structure and the fee summary updates.</p>
          </Panel>
          {(user.roles.includes('accounts') || user.roles.includes('super_admin')) && (
            <Panel title="Term due dates (Accounts settings)">
              <ActionForm action={feeSettingsAction} reset={false} className="flex flex-wrap items-end gap-2">
                {rec.settings.termDates.map((d, i) => <label key={i}><span className="label">Term {i + 1}</span><input type="date" name={`t${i + 1}`} defaultValue={d} className="input" /></label>)}
                <Submit className="btn-outline py-1.5 text-sm">Save dates</Submit>
              </ActionForm>
            </Panel>
          )}
        </>
      )}

      {tab === 'documents' && (
        <Panel title="Documents">
          <table className="table-base text-sm" data-testid="documents">
            <thead><tr><th>Document</th><th>Status</th><th>File</th><th>Verified</th><th>Note</th>{R.canEditSection(user, 'student') && <th>Update</th>}</tr></thead>
            <tbody>{[...DOC_KINDS.filter((k) => k !== 'other').map((k) => rec.documents.find((d) => d.kind === k) ?? { id: '', kind: k, status: 'Pending', path: null, fileName: null, verifiedBy: null, verifiedAt: null, note: null, aadhaarLast4: null, title: null }), ...rec.documents.filter((d) => d.kind === 'other')].map((d, i) => (
              <tr key={`${d.kind}-${i}`}>
                <td>{d.kind === 'other' ? d.title ?? 'Other document' : DOC_LABELS[d.kind]}{d.kind === 'aadhaar' && <span className="block text-[11px] text-muted">{d.aadhaarLast4 ? `XXXX XXXX ${d.aadhaarLast4}` : 'number not stored'}</span>}</td>
                <td>{d.status}</td>
                <td>{d.path ? <a href={`/api/crm/students/doc/${encodeURIComponent(d.id)}`} target="_blank" rel="noopener noreferrer" className="underline">{d.fileName ?? 'open'}</a> : '—'}</td>
                <td className="text-xs">{d.verifiedBy ? `${d.verifiedBy}, ${d.verifiedAt ?? ''}` : '—'}</td>
                <td className="text-xs">{d.note ?? ''}</td>
                {R.canEditSection(user, 'student') && <td>
                  <details><summary className="cursor-pointer text-xs underline">Upload / status</summary>
                    <ActionForm action={uploadDocumentAction} className="mt-1 space-y-1">
                      <input type="hidden" name="studentId" value={s.id} /><input type="hidden" name="kind" value={d.kind} />{d.kind === 'other' && d.id && <input type="hidden" name="slot" value={d.id.split(':').slice(2).join(':')} />}
                      <input type="file" name="file" accept="application/pdf,image/jpeg,image/png" className="text-xs" />
                      <select name="status" defaultValue={d.status} className="input py-1 text-xs">{DOC_STATUSES.map((x) => <option key={x}>{x}</option>)}</select>
                      {d.kind === 'aadhaar' && <input name="aadhaarLast4" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="Last 4 digits only" className="input py-1 text-xs" />}
                      <Submit className="text-xs underline">Save</Submit>
                    </ActionForm>
                    {d.id && <ActionForm action={deleteDocumentAction} quiet><input type="hidden" name="docId" value={d.id} /><Submit className="text-xs text-maroon underline">Delete</Submit></ActionForm>}
                  </details>
                </td>}
              </tr>
            ))}</tbody>
          </table>
          {R.canEditSection(user, 'student') && (
            <ActionForm action={uploadDocumentAction} className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
              <input type="hidden" name="studentId" value={s.id} /><input type="hidden" name="kind" value="other" />
              <label><span className="label">Add another document</span><input name="title" required placeholder="e.g. Caste certificate" className="input py-1.5" /></label>
              <input type="file" name="file" accept="application/pdf,image/jpeg,image/png" className="text-xs" />
              <select name="status" className="input py-1.5 text-sm">{DOC_STATUSES.map((x) => <option key={x}>{x}</option>)}</select>
              <Submit className="btn-outline py-1.5 text-sm">Add</Submit>
            </ActionForm>
          )}
          <p className="mt-2 text-xs text-muted">Files are kept in a private store and open through a 2-minute link. Aadhaar: only the uploaded copy and the last 4 digits; never the full number.</p>
        </Panel>
      )}

      {tab === 'attendance' && <AttendanceTab att={att} attPct={attPct} studentId={s.id} canMark={R.canAttendance(user)} />}

      {(tab === 'ipe' || tab === 'competitive') && (
        <Panel title={tab === 'ipe' ? 'IPE results' : 'Competitive exam results'}>
          {(tab === 'ipe' ? ipe : comp2).length === 0 ? <Empty>No results yet.</Empty> : (
            <>
              {tab === 'competitive' && <Trend points={comp2.map((r) => ({ label: r.exam?.name ?? r.r.examId, v: r.row?.pct ?? null }))} />}
              <div className="overflow-x-auto"><table className="table-base text-xs" data-testid={`results-${tab}`}>
                <thead><tr><th>Exam</th><th>Date</th><th>Maths</th><th>Physics</th><th>Chemistry</th><th>Botany</th><th>Zoology</th><th>Total</th><th>Max</th><th>%</th><th>Status</th><th>Rank</th><th>Remarks</th></tr></thead>
                <tbody>{(tab === 'ipe' ? ipe : comp2).sort((a, b) => (a.exam?.date ?? '').localeCompare(b.exam?.date ?? '')).map((r) => <tr key={r.r.examId}><td>{r.exam?.name ?? r.r.examId}</td><td>{r.exam?.date ?? ''}</td>{(['Maths', 'Physics', 'Chemistry', 'Botany', 'Zoology'] as const).map((sub) => <td key={sub} className="font-mono">{r.r.marks[sub] ?? 'N/A'}</td>)}<td className="font-mono">{r.row?.total ?? '—'}</td><td className="font-mono">{r.row?.max ?? '—'}</td><td className="font-mono" data-testid={`pct-${r.r.examId}`}>{r.row?.pct ?? '—'}</td><td>{r.row?.status ?? ''}</td><td className="font-mono">{r.row?.rank ?? '—'}</td><td>{r.r.remarks ?? ''}</td></tr>)}</tbody>
              </table></div>
            </>
          )}
          {R.canMarks(user) && <p className="mt-2 text-xs"><Link href="/crm/students/marks" className="underline">Enter or change marks (marks grid)</Link></p>}
        </Panel>
      )}

      {tab === 'history' && (
        <Panel title="Change history">
          {(await R.historyFor(s.id)).slice(0, 400).map((h, i) => (
            <p key={i} className="border-b border-line py-1 text-xs"><span className="text-muted">{new Date(h.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} · {h.by}</span> · <b>{h.action}</b> {h.section}.{h.field}: <span className="line-through opacity-60">{h.old ?? '—'}</span> → {h.new ?? '—'}</p>
          ))}
        </Panel>
      )}

      {tab === 'notes' && <LegacyPanels params={{ id: s.id }} />}
      {tab === 'overview' && SECTION_DEFS.length === 0 && null}
      {tab === 'attendance' && R.canAttendance(user) && own && (
        <Panel title="Mark one day">
          <ActionForm action={markAttendanceAction} className="flex flex-wrap items-end gap-2">
            <label><span className="label">Date</span><input type="date" name="date" defaultValue={todayIST()} max={todayIST()} className="input" /></label>
            <label><span className="label">Status</span><select name={`st:${s.id}`} className="input">{ATTENDANCE_STATUSES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label><span className="label">Check-in</span><input type="time" name={`in:${s.id}`} className="input" /></label>
            <label><span className="label">Check-out</span><input type="time" name={`out:${s.id}`} className="input" /></label>
            <label><span className="label">Remarks</span><input name={`rm:${s.id}`} className="input" /></label>
            <Submit className="btn-primary py-1.5 text-sm">Save</Submit>
          </ActionForm>
        </Panel>
      )}
    </div>
  );
}

function AttendanceTab({ att, attPct }: { att: { date: string; status: string; checkIn: string | null; checkOut: string | null; remarks: string | null; markedBy: string | null }[]; attPct: number | null; studentId: string; canMark: boolean }) {
  const months = [...new Set(att.map((a) => a.date.slice(0, 7)))].sort().reverse();
  const tone: Record<string, string> = { Present: 'bg-green-100 text-green-900', Absent: 'bg-maroon text-white', Late: 'bg-amber-100 text-amber-900', 'Half Day': 'bg-sky-100 text-sky-900' };
  return (
    <Panel title={`Attendance ${attPct === null ? '' : `· ${attPct}%`}`}>
      {att.length === 0 ? <Empty>No attendance recorded yet.</Empty> : months.map((m) => {
        const rows = att.filter((a) => a.date.startsWith(m));
        const c = (st: string) => rows.filter((r) => r.status === st).length;
        const pct = Math.round(((c('Present') + c('Late') + c('Half Day') * 0.5) / rows.length) * 1000) / 10;
        return (
          <div key={m} className="mb-3">
            <p className="text-sm font-semibold">{new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })} · {pct}% · {c('Present')} present · {c('Absent')} absent · {c('Late')} late · {c('Half Day')} half day</p>
            <ul className="mt-1 grid grid-cols-7 gap-1 text-[11px] sm:grid-cols-10 lg:grid-cols-[repeat(16,minmax(0,1fr))]" aria-label={`Attendance ${m}`}>
              {rows.map((r) => <li key={r.date} title={`${r.date}: ${r.status}${r.checkIn ? ` ${r.checkIn}–${r.checkOut ?? ''}` : ''}${r.remarks ? ` · ${r.remarks}` : ''}`} className={`rounded px-1 py-0.5 text-center ${tone[r.status] ?? 'bg-bg'}`}>{r.date.slice(8)} {r.status === 'Half Day' ? '½' : r.status[0]}</li>)}
            </ul>
          </div>
        );
      })}
    </Panel>
  );
}

/** Small inline SVG trend (percentage per exam). */
function Trend({ points }: { points: { label: string; v: number | null }[] }) {
  const pts = points.filter((p) => p.v !== null) as { label: string; v: number }[];
  if (pts.length < 2) return null;
  const W = 560, H = 140, pad = 24;
  const x = (i: number) => pad + (i * (W - 2 * pad)) / (pts.length - 1), y = (v: number) => H - pad - (v / 100) * (H - 2 * pad);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mb-3 w-full max-w-xl" role="img" aria-label="Percentage trend across exams">
      {[0, 50, 100].map((g) => <g key={g}><line x1={pad} x2={W - pad} y1={y(g)} y2={y(g)} stroke="currentColor" strokeOpacity="0.12" /><text x={2} y={y(g) + 4} fontSize="9" fill="currentColor" opacity="0.6">{g}%</text></g>)}
      <polyline fill="none" stroke="#1D2A5E" strokeWidth="2" points={pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')} className="dark:stroke-[#C9A24A]" />
      {pts.map((p, i) => <g key={i}><circle cx={x(i)} cy={y(p.v)} r="3" fill="#C9A24A" /><text x={x(i)} y={y(p.v) - 7} fontSize="9" textAnchor="middle" fill="currentColor">{p.v}</text><text x={x(i)} y={H - 6} fontSize="8" textAnchor="middle" fill="currentColor" opacity="0.7">{p.label.replace(/^(Part|Cumulative) Test /, (m) => (m.startsWith('Part') ? 'PT ' : 'CT '))}</text></g>)}
    </svg>
  );
}
