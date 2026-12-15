import Link from 'next/link';
import { MaterialForm } from '@/components/teaching/MaterialForm';
import { requireStaff } from '@/lib/crm/auth';
import { formData } from '@/lib/teaching/pageData';

export const metadata = { title: 'Upload material' };
export const dynamic = 'force-dynamic';

export default async function NewMaterialPage() {
  const user = await requireStaff('materials.upload');
  const f = await formData(user);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/crm/materials" className="text-sm underline">← Notes & Study Material</Link>
      <h1 className="font-display text-3xl text-heading">Upload material</h1>
      {f.sections.length === 0 ? <p className="card p-4 text-sm text-muted">You are not on any timetable yet, so there is nobody to publish to. The academic coordinator adds you.</p> : (
        <section className="card p-4">
          <MaterialForm sections={f.sections} subjects={f.subjects} chapters={f.chapters} d={{ title: '', subject: f.subjects[0] ?? '', chapter: '', topic: '', type: 'notes', files: [], links: [], description: '', target: { batchIds: [], studentIds: [], stream: null }, publishAt: '' }} />
        </section>
      )}
    </div>
  );
}
