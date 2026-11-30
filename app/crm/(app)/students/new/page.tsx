import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/crm/forms';
import { FieldInputs } from '@/components/crm/recordFields';
import { Tabs } from '@/components/crm/records';
import { addStudentAction } from '@/app/crm/records-actions';
import { requireStaff } from '@/lib/crm/auth';
import { getLang } from '@/lib/i18n-server';
import { labelOf, SECTION } from '@/lib/studentRecords/fields';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Add student' };

const TABS: { key: string; label: string; sections: string[] }[] = [
  { key: 'student', label: 'Student details', sections: ['student'] },
  { key: 'parents', label: 'Parents & guardian', sections: ['father', 'mother', 'guardian', 'emergency'] },
  { key: 'address', label: 'Address', sections: ['address'] },
  { key: 'school', label: 'School / SSC', sections: ['ssc'] },
  { key: 'admission', label: 'Admission & BSAT', sections: ['admission', 'bsat'] },
  { key: 'class', label: 'Class allocation', sections: ['class'] },
  { key: 'hostel', label: 'Hostel & transport', sections: ['hostel'] },
  { key: 'fee', label: 'Fee structure', sections: ['fee'] },
  { key: 'more', label: 'Entrance, medical & consent', sections: ['entrance', 'medical', 'consent'] },
];

export default async function NewStudentPage() {
  const user = await requireStaff();
  if (!R.canImport(user)) notFound();
  const lang = getLang();
  const [jee, neet] = await Promise.all([R.suggestNextId('JEE'), R.suggestNextId('NEET')]);
  return (
    <div className="space-y-4">
      <Link href="/crm/students" className="text-sm text-muted underline">← Students</Link>
      <h1 className="font-display text-3xl text-heading">Add student</h1>
      <p className="text-sm text-muted">Next free Student IDs: <b className="font-mono">{jee}</b> (MPC / JEE) · <b className="font-mono">{neet}</b> (BiPC / NEET). Fields marked * are required. Documents and payments are added on the student&apos;s page after saving.</p>
      <ActionForm action={addStudentAction} reset={false} className="space-y-4">
        <Tabs tabs={TABS.map((t) => ({ key: t.key, label: t.label, body: (
          <div className="space-y-4">{t.sections.map((sec) => (
            <fieldset key={sec} className="rounded-2xl border border-line bg-surface p-4">
              <legend className="px-1 text-sm font-semibold text-heading">{labelOf(SECTION[sec], lang)}</legend>
              <FieldInputs section={sec} lang={lang} noRequired locked={sec === 'student' ? ['photo'] : []} suggest={sec === 'student' ? { collegeId: jee } : sec === 'admission' ? { academicYear: '2026-27', studentStatus: 'Active' } : sec === 'class' ? { academicYear: '2026-27' } : sec === 'address' ? { state: 'Telangana' } : undefined} />
            </fieldset>
          ))}</div>
        ) }))} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isTest" value="1" className="h-4 w-4 accent-maroon" /> This is test data</label>
        <Submit className="btn-primary py-2">Save student</Submit>
      </ActionForm>
    </div>
  );
}
