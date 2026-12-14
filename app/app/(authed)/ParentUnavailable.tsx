import Link from 'next/link';
import { ADMIN_OFFICE_PHONE, PARENT_CONTACT_LINE } from '@/lib/app/parentAccess';

/** Shown to a parent on a page the parent login does not have (knowledge base, teacher messaging). */
export function ParentUnavailable() {
  return (
    <section className="card p-5 text-sm" data-testid="page-unavailable">
      <p className="font-semibold text-heading">This page isn’t available</p>
      <p className="mt-1 text-muted">This part of the app is not available in the parent login.</p>
      <a href={`tel:${ADMIN_OFFICE_PHONE.tel}`} className="mt-2 block font-medium text-heading">📞 {PARENT_CONTACT_LINE}</a>
      <Link href="/app" className="btn-primary mt-3 inline-block px-4 py-2">Back to home</Link>
    </section>
  );
}
