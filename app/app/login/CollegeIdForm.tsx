'use client';
import Link from 'next/link';
import { useState } from 'react';
import { collegeIdLoginAction } from '@/app/app/portal-actions';
import { ActionForm, Submit } from '@/components/crm/forms';

/**
 * Student sign-in: Register Number + Student Name + Password, all three must match (STUDENT RECORDS §5).
 * No mobile, OTP, email or date of birth. Forgotten passwords: the parent app or the admin office.
 */
export function CollegeIdForm() {
  const [show, setShow] = useState(false);
  return (
    <ActionForm action={collegeIdLoginAction} reset={false} className="space-y-3">
      <label className="block">
        <span className="label">Register Number</span>
        <input name="collegeId" required autoComplete="section-student username" autoCapitalize="characters" spellCheck={false} placeholder="BJC-2027-JEE-0001" className="input font-mono" data-testid="login-register" />
        <span className="mt-0.5 block text-[11px] text-muted">Capital letters and dashes are optional.</span>
      </label>
      <label className="block">
        <span className="label">Student Name</span>
        <input name="name" required autoComplete="name" spellCheck={false} placeholder="As in your college records" className="input" data-testid="login-name" />
      </label>
      <label className="block">
        <span className="label">Password</span>
        <span className="relative block">
          <input name="password" type={show ? 'text' : 'password'} required autoComplete="section-student current-password" className="input pr-16" data-testid="login-password" />
          <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 right-2 my-auto h-7 rounded px-2 text-xs text-muted hover:text-heading" aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
        </span>
      </label>
      <Submit className="btn-primary w-full py-3">Sign in</Submit>
      <p className="text-xs"><Link href="/app/register/student" className="underline">New student? Create your password</Link></p>
      <p className="text-xs text-muted" data-testid="login-forgot">Forgot your password? Ask your parent (parent app → Reset student password) or the admin office.</p>
    </ActionForm>
  );
}
