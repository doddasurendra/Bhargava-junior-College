import { requireStaff } from '@/lib/crm/auth';
import { DoubtInbox } from '../DoubtInbox';

export const metadata = { title: 'Doubts' };
export const dynamic = 'force-dynamic';

export default async function MyDoubtsPage() {
  const user = await requireStaff('doubts.answer');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl text-heading">Doubts</h1>
        <p className="text-sm text-muted">Doubts from students of your subjects and sections. The student sees your answer in the app.</p>
      </div>
      <DoubtInbox user={user} />
    </div>
  );
}
