'use client';
import { useState } from 'react';
import { saveMaterialAction } from '@/app/crm/teaching-actions';
import { ActionForm, Submit } from '@/components/crm/forms';
import { FileUploader, TargetPicker, type Section, type TargetValue, type UFile } from './Upload';

export const TYPE_LABEL: Record<string, string> = { notes: 'Notes', ppt: 'PPT', pdf: 'PDF', video: 'Video link', formula: 'Formula sheet', assignment: 'Assignment' };

export interface MaterialDefaults { id?: string; title: string; subject: string; chapter: string; topic: string; type: string; files: UFile[]; links: string[]; description: string; target: TargetValue; publishAt: string }

/** Upload material: title, subject, chapter/topic (syllabus), type, files or links, description, audience → Save draft · Publish now · Schedule. */
export function MaterialForm({ sections, subjects, chapters, d }: { sections: Section[]; subjects: string[]; chapters: Record<string, string[]>; d: MaterialDefaults }) {
  const [subject, setSubject] = useState(d.subject || subjects[0] || '');
  const [target, setTarget] = useState<TargetValue>(d.target);
  const [when, setWhen] = useState(d.publishAt);
  const ch = chapters[subject] ?? [];
  return (
    <ActionForm action={saveMaterialAction} reset={false} className="space-y-4">
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <input type="hidden" name="target" value={JSON.stringify(target)} />
      <label className="block"><span className="label">Title</span><input name="title" required maxLength={160} defaultValue={d.title} placeholder="e.g. Thermodynamics: first law notes" className="input w-full" /></label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block"><span className="label">Subject</span>
          <select name="subject" value={subject} onChange={(e) => { setSubject(e.target.value); setTarget({ batchIds: [], studentIds: [], stream: null }); }} className="input w-full">{subjects.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        <label className="block"><span className="label">Chapter (syllabus)</span>
          <input name="chapter" list="chapters" defaultValue={d.chapter} maxLength={120} className="input w-full" placeholder={ch[0] ?? 'Chapter'} />
          <datalist id="chapters">{ch.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label className="block"><span className="label">Topic</span><input name="topic" defaultValue={d.topic} maxLength={160} className="input w-full" /></label>
      </div>
      <fieldset>
        <legend className="label">Type</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(TYPE_LABEL).map(([v, l]) => <label key={v} className="flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm"><input type="radio" name="type" value={v} defaultChecked={(d.type || 'notes') === v} className="accent-maroon" /> {l}</label>)}
        </div>
      </fieldset>
      <FileUploader name="files" initial={d.files} testId="material-files" />
      <label className="block"><span className="label">Links (YouTube or https://, one per line)</span><textarea name="links" rows={2} defaultValue={d.links.join('\n')} className="input w-full" placeholder="https://youtu.be/…" /></label>
      <label className="block"><span className="label">Description</span><textarea name="description" rows={3} maxLength={2000} defaultValue={d.description} className="input w-full" /></label>
      <TargetPicker sections={sections} subject={subject} value={target} onChange={setTarget} />
      <p className="text-xs text-muted">Upload only the college’s own material or content you are allowed to share.</p>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-end gap-2 border-t border-line bg-surface px-4 py-3">
        <Submit name="intent" value="draft" className="btn-outline py-2">Save draft</Submit>
        <Submit name="intent" value="publish" className="btn-primary py-2">Publish now</Submit>
        <label className="flex items-end gap-2 text-xs"><span className="flex flex-col"><span className="label">Schedule for</span><input type="datetime-local" name="publishAt" value={when} onChange={(e) => setWhen(e.target.value)} className="input py-1.5 text-sm" /></span></label>
        <Submit name="intent" value="schedule" className="btn-outline py-2">Schedule</Submit>
      </div>
    </ActionForm>
  );
}
