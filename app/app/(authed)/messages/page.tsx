import { requireParent } from '@/lib/app/portal';
import { ParentUnavailable } from '../ParentUnavailable';

export const metadata = { title: 'Messages' };

/**
 * Teacher messaging was only for parents and is switched off in the parent login (Dec 2026): parents call the
 * admin office instead. Earlier messages stay stored and teachers still see them on the Mentoring page.
 */
export default async function MessagesPage() {
  await requireParent();
  return <ParentUnavailable />;
}
