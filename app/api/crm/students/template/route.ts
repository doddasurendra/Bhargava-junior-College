import { file, isResp, staffForRecords, XLSX } from '@/lib/studentRecords/routes';
import { buildWorkbook } from '@/lib/studentRecords/workbook';

export const dynamic = 'force-dynamic';

/** Empty import workbook: same sheets and columns as the import, drop-downs and one yellow example row. */
export async function GET() {
  const u = await staffForRecords();
  if (isResp(u)) return u;
  return file(buildWorkbook(null, { fees: true, exams: [] }), 'BJC_Student_Import_Template.xlsx', XLSX);
}
