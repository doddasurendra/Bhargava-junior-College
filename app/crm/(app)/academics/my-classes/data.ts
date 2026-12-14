import 'server-only';
import type { Staff } from '@/lib/crm/types';
import { todayIST, weekday } from '@/lib/dates';
import { myTimetable } from '@/lib/school/academics';
import { allBatches, myBatchIds } from '@/lib/school/common';

/** What every Teaching Staff page needs: their timetable, their batches and names. */
export async function teacherDay(user: Staff) {
  const [tt, mine, all] = await Promise.all([myTimetable(user), myBatchIds(user), allBatches()]);
  const batchName = new Map(all.map((b) => [b.id, b.data.name]));
  const today = weekday(todayIST());
  return { tt, mine: [...mine], batchName, todays: tt.filter((p) => p.day === today) };
}

export const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
