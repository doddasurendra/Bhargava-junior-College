import { recordsAvailable, getStudentRec, effectiveProfile } from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verify student ID card', robots: { index: false } };

/** QR target on the ID card: confirms the card belongs to a current student. Shows no contact or personal data. */
export default async function VerifyStudent({ params }: { params: { id: string } }) {
  const s = recordsAvailable() ? await getStudentRec(params.id) : null;
  const p = s ? effectiveProfile(s) : null;
  const active = !!s && !s.isTest && String(p?.admission?.studentStatus ?? 'Active') === 'Active';
  return (
    <main className="mx-auto max-w-md p-6 text-center">
      <h1 className="font-display text-2xl text-heading">Bhargava Junior College</h1>
      <p className="mt-1 text-sm text-muted">Student ID card verification</p>
      <div className={`mt-6 rounded-2xl border p-5 ${active ? 'border-green-600 bg-green-50' : 'border-red-500 bg-red-50'}`}>
        {s ? (
          <>
            <p className="text-lg font-semibold">{active ? 'Valid student ID' : s.isTest ? 'Test record (not a real student)' : `Not active (${p?.admission?.studentStatus})`}</p>
            <p className="mt-2 font-mono">{s.collegeId}</p>
            <p>{s.fullName.split(' ')[0]} {s.fullName.split(' ').slice(1).map((w) => `${w[0]}.`).join(' ')}</p>
            <p className="text-sm text-muted">{String(p?.class?.cls ?? '')} {String(p?.class?.stream ?? '')} · {String(p?.class?.campus ?? '')}</p>
          </>
        ) : <p className="text-lg font-semibold">No student with this ID.</p>}
      </div>
    </main>
  );
}
