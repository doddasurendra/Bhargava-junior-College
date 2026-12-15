import 'server-only';
import { chaptersOf, SUBJECTS } from '../practice/bank';
import type { Staff } from '../crm/types';
import { publishOptions } from './service';

/** What the material / DPP forms need: the teacher's sections and subjects, and the syllabus chapters per subject. */
export async function formData(user: Staff) {
  const o = await publishOptions(user);
  const chapters = Object.fromEntries(SUBJECTS.map((s) => [s, chaptersOf(s)]));
  return { ...o, chapters };
}
