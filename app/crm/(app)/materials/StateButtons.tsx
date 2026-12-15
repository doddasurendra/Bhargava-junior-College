'use client';
import { dppStateAction, hideItemAction, materialStateAction } from '@/app/crm/teaching-actions';
import { ActionForm, Submit } from '@/components/crm/forms';

/** Unpublish / publish / delete (with a confirm) for a material or DPP; Hide / Show for the coordinator and principal. */
export function StateButtons({ kind, id, status, canDelete, head, hidden }: { kind: 'material' | 'dpp'; id: string; status: string; canDelete: boolean; head: boolean; hidden: boolean }) {
  const action = kind === 'material' ? materialStateAction : dppStateAction;
  return (
    <div className="flex flex-wrap items-start gap-2">
      <ActionForm action={action} reset={false} className="flex flex-wrap gap-2">
        <input type="hidden" name="id" value={id} />
        {status === 'published' ? <Submit name="do" value="unpublish" className="btn-outline py-1.5 text-sm">Unpublish</Submit> : <Submit name="do" value="publish" className="btn-primary py-1.5 text-sm">Publish now</Submit>}
      </ActionForm>
      {canDelete && (
        <ActionForm action={action} reset={false}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" name="do" value="delete" onClick={(e) => { if (!window.confirm('Delete this for good? Students lose it and the files are removed.')) e.preventDefault(); }} className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 dark:border-red-400/40 dark:text-red-300">Delete</button>
        </ActionForm>
      )}
      {head && (
        <ActionForm action={hideItemAction} reset={false}>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="hide" value={hidden ? '0' : '1'} />
          <Submit className="btn-outline py-1.5 text-sm">{hidden ? 'Show to students' : 'Hide from students'}</Submit>
        </ActionForm>
      )}
    </div>
  );
}
