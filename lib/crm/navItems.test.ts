import { describe, expect, it, vi } from 'vitest';
import baseline from './__fixtures__/navBaseline.json';

vi.mock('server-only', () => ({}));

/**
 * The redesign may regroup the staff menu but must not drop, rename or add an item for any role. Baseline:
 * every role's menu as the CRM showed it on 12 Dec 2026, before the redesign.
 */
const norm = (label: string) => label.replace(/^[^\p{L}]+/u, '').replace(/ \(\d+\)$/, '').trim();
const path = (href: string) => href.split('?')[0];

describe('staff menu is unchanged by the redesign', async () => {
  const { crmNavItems } = await import('./navItems');
  for (const [role, items] of Object.entries(baseline as unknown as Record<string, [string, string][]>)) {
    it(`${role}: same buttons, same order, same pages`, () => {
      const user = { id: 'x', roles: [role], fullName: 'T' } as never;
      const got = crmNavItems(user, { inbox: { waiting: 0, unreadMine: 0 }, kbViewer: { kind: 'staff', user, subjectHeadOf: [] } as never })
        .filter((n) => !n.sub)
        .map((n) => [norm(n.label), path(n.href)]);
      expect(got).toEqual(items);
    });
  }
  it('every item has a group', () => {
    const user = { id: 'x', roles: ['developer'], fullName: 'T' } as never;
    const all = crmNavItems(user, { inbox: { waiting: 2, unreadMine: 1 }, kbViewer: { kind: 'staff', user, subjectHeadOf: [] } as never });
    expect(all.every((n) => n.group)).toBe(true);
    expect(all.find((n) => n.href === '/crm/inbox')?.label).toBe('Chat inbox (3)');
  });
});
