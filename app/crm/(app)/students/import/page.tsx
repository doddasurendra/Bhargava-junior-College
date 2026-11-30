import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ImportForm } from '@/components/crm/records';
import { requireStaff } from '@/lib/crm/auth';
import { IGNORED_SHEETS, IMPORTED_SHEETS } from '@/lib/studentRecords/importer';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export const metadata = { title: 'Import students from Excel' };

export default async function ImportPage() {
  const user = await requireStaff();
  if (!R.canImport(user)) notFound();
  return (
    <div className="space-y-4">
      <Link href="/crm/students" className="text-sm text-muted underline">← Students</Link>
      <h1 className="font-display text-3xl text-heading">Import students from Excel</h1>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li><a href="/api/crm/students/template" className="underline">Download the template</a> (same sheets and columns, drop-downs, one example row) and fill in real data.</li>
        <li>Upload it and press <b>Preview</b>: you see the students to create, update and skip, and every row error. Nothing is saved.</li>
        <li>Press <b>Import</b>. Students are matched by Student ID: importing again updates them, it never duplicates. Totals, percentages, ranks and fee summaries are calculated by the system, not taken from the file.</li>
      </ol>
      <p className="text-xs text-muted">Imported sheets: {IMPORTED_SHEETS.join(' · ')}. Ignored: {IGNORED_SHEETS.join(' · ')}.</p>
      <ImportForm />
    </div>
  );
}
