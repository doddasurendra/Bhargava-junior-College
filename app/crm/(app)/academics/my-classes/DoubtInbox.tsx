import { answerDoubtAction, logDoubtAction } from '@/app/crm/school-actions';
import { SUBJECTS } from '@/lib/records/collections';
import { QuickForm } from '@/components/crm/QuickForm';
import { Empty, Panel } from '@/components/crm/ui';
import { can } from '@/lib/crm/permissions';
import type { Staff } from '@/lib/crm/types';
import { formatDateTime } from '@/lib/dates';
import { doubtInbox, doubtStudents } from '@/lib/school/academics';
import { allBatches } from '@/lib/school/common';

const CHANNEL_LABEL: Record<string, string> = { app: 'App', whatsapp: 'WhatsApp', phone: 'Phone', in_person: 'In person', web_chat: 'Web chat' };

/** The doubt inbox (moved here unchanged from My classes so the Doubts page can show it too). */
export async function DoubtInbox({ user }: { user: Staff }) {
  if (!can(user, 'doubts.answer')) return null;
  const [doubts, doubtStudentList, all] = await Promise.all([doubtInbox(user), doubtStudents(user), allBatches()]);
  const batchName = new Map(all.map((b) => [b.id, b.data.name]));
  return (
    <Panel title={`Doubt inbox (${doubts.length}) · app, WhatsApp, phone, in person, web chat`}>
      {doubtStudentList.length > 0 && (
        <div className="mb-4 rounded-xl border border-line p-3">
          <p className="mb-2 text-xs text-muted">Log a doubt a student raised outside the app; it joins this inbox and the student sees your answer in the app.</p>
          <QuickForm action={logDoubtAction} submit="Log doubt" fields={[
            { name: 'studentId', label: 'Student', type: 'select', required: true, options: doubtStudentList.map((s) => ({ value: s.id, label: `${s.name} · ${s.batch}` })) },
            { name: 'channel', label: 'Came in via', type: 'select', options: [{ value: 'whatsapp', label: 'WhatsApp' }, { value: 'phone', label: 'Phone call' }, { value: 'in_person', label: 'In person' }, { value: 'web_chat', label: 'Website chat' }] },
            { name: 'subject', label: 'Subject', type: 'select', options: SUBJECTS.map((x) => ({ value: x, label: x })) },
            { name: 'text', label: 'Doubt', type: 'textarea', required: true, wide: true, maxLength: 2000 },
          ]} />
        </div>
      )}
      {doubts.length === 0 ? <Empty>No open doubts.</Empty> : (
        <ul className="space-y-4">
          {doubts.map((d) => (
            <li key={d.id} className="rounded-xl border border-line p-3">
              <p className="text-xs text-muted"><span className="chip mr-1 px-2 py-0.5 text-[10px] uppercase">{CHANNEL_LABEL[d.channel ?? 'app']}</span>{d.studentName} · {d.subject} · {batchName.get(d.batchId)} · {formatDateTime(d.createdAt)}</p>
              <p className="mt-1 whitespace-pre-line text-sm text-ink">{d.text}</p>
              {d.imageUrl && <a href={d.imageUrl} target="_blank" rel="noopener noreferrer" className="text-xs underline">Photo</a>}
              <div className="mt-2">
                <QuickForm action={answerDoubtAction} submit="Send answer" cols={1} fields={[{ name: 'doubtId', type: 'hidden', value: d.id }, { name: 'answer', label: 'Answer', type: 'textarea', required: true, maxLength: 4000 }]} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
