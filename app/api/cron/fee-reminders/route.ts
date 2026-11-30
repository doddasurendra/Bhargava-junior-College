import { cronHandler } from '@/lib/cron';
import { sendFeeReminders } from '@/lib/school/accounts';
import { studentFeeReminders } from '@/lib/studentRecords/extras';

export const dynamic = 'force-dynamic';

/** Instalment reminders (3 days before and while overdue). Schedule daily at 04:30 UTC (10:00 IST). */
/** Also the Student Records fee structure: term instalments due within 3 days or overdue (approved, non-test students). */
const handle = cronHandler('fee reminders', async () => ({ admission: await sendFeeReminders(null), students: await studentFeeReminders() }));
export const GET = handle;
export const POST = handle;
