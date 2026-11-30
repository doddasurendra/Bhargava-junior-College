'use client';
import { useFormState } from 'react-dom';
import { changePasswordAction, correctionRequestAction, type PwState } from '@/app/app/records-actions';
import { Submit } from '@/components/crm/forms';

export function ChangePasswordForm() {
  const [st, act] = useFormState<PwState, FormData>(changePasswordAction, {});
  return (
    <form action={act} className="card space-y-3 p-4">
      <label className="block"><span className="label">New password</span><input name="password" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
      <label className="block"><span className="label">Type it again</span><input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
      {st.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{st.error}</p>}
      <Submit className="btn-primary w-full py-2.5">Save my password</Submit>
    </form>
  );
}

export function CorrectionForm({ fields }: { fields: string[] }) {
  const [st, act] = useFormState<PwState, FormData>(correctionRequestAction, {});
  return (
    <form action={act} className="space-y-2" data-testid="correction-form">
      <select name="field" className="input py-2 text-sm" aria-label="Which detail">
        {fields.map((f) => <option key={f}>{f}</option>)}
      </select>
      <textarea name="message" required minLength={5} maxLength={1000} rows={2} placeholder="What is wrong and what should it be?" className="input text-sm" />
      {st.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{st.error}</p>}
      {st.ok && <p role="status" className="text-sm text-green-800 dark:text-green-300">{st.message}</p>}
      <Submit className="btn-outline py-1.5 text-sm">Request a correction</Submit>
    </form>
  );
}
