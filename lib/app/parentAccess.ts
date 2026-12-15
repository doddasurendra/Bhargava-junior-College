import { college } from '@/content/college';

/**
 * Parent & guardian login (Dec 2026 clean-up): no knowledge base and no messaging with teachers. The pages
 * stay for students; for a parent profile the app layout refuses them on the server, even by typed URL.
 * To reach the college, a parent is shown only the admin office number.
 */
/** + notes and DPPs (Dec 2026, Teaching Staff publishing): parents get results, absences and the DPP-missed summary only */
export const PARENT_BLOCKED = ['/app/knowledge', '/app/messages', '/app/study', '/app/dpp'] as const;

export function parentBlocked(path: string | null | undefined): boolean {
  if (!path) return false;
  const p = path.split(/[?#]/)[0].replace(/\/+$/, '');
  return PARENT_BLOCKED.some((r) => p === r || p.startsWith(r + '/'));
}

export const ADMIN_OFFICE_PHONE = college.phones[0];
export const PARENT_CONTACT_LINE = `For any query, call the admin office: ${ADMIN_OFFICE_PHONE.display}`;
export const PARENT_CONTACT_LINE_TE = `ఏదైనా సందేహం ఉంటే అడ్మిన్ ఆఫీస్‌కు కాల్ చేయండి: ${ADMIN_OFFICE_PHONE.display}`;
