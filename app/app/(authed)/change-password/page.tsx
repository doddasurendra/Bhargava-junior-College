import { ChangePasswordForm } from '@/components/app/RecordForms';
import { requireStudent } from '@/lib/app/portal';

export const metadata = { title: 'Change your password' };

export default async function ChangePasswordPage() {
  await requireStudent();
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="font-display text-2xl text-heading">Choose your own password</h1>
      <p className="text-sm text-muted">The admin office gave you a temporary password. Choose a new one that only you know (at least 8 characters, with letters and numbers).</p>
      <ChangePasswordForm />
    </div>
  );
}
