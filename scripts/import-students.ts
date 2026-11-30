/**
 * npm run import:students -- <file.xlsx> [--dry-run] [--allow-production] [--as-test] [--actor <staff email>]
 *
 * Imports a student workbook (same sheets as CRM → Students → Import from Excel) into the database configured in
 * .env.local. Refuses the production database unless --allow-production. The synthetic sample workbook may go to
 * production only as test data (--as-test): every record is flagged Test, left out of dashboards and removable.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

function loadEnv(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i.exec(line);
    if (!m || line.trim().startsWith('#') || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

async function main() {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  const file = args.find((a) => !a.startsWith('--'));
  const flag = (f: string) => args.includes(f);
  const actorEmail = args[args.indexOf('--actor') + 1] && args.includes('--actor') ? args[args.indexOf('--actor') + 1] : null;
  if (!file || !existsSync(file)) { console.error('Usage: npm run import:students -- <file.xlsx> [--dry-run] [--allow-production] [--as-test]'); process.exit(2); }
  loadEnv(path.resolve('.env.local'));
  const url = process.env.SUPABASE_URL ?? '';
  const production = /nkhpahcmldfuwydeglml/.test(url) || process.env.VERCEL_ENV === 'production';
  const sample = /Bhargava_50_Students_Complete/i.test(path.basename(file));
  if (production && !flag('--allow-production')) { console.error('Refusing: SUPABASE_URL is the production database. Add --allow-production to import real data there.'); process.exit(3); }
  if (production && sample && !flag('--as-test')) { console.error('Refusing: the sample workbook never goes to production as real records. Add --as-test to import it flagged Test.'); process.exit(3); }

  const { planImport, commitImport } = await import('../lib/studentRecords/importer');
  const { sb } = await import('../lib/studentRecords/service');
  const isTest = flag('--as-test') || sample;
  const plan = await planImport(path.basename(file), readFileSync(file), { isTest });
  console.log('sheets found:', plan.sheetsFound.join(' · '));
  if (plan.sheetsMissing.length) console.log('sheets missing:', plan.sheetsMissing.join(', '));
  console.log('plan:', JSON.stringify(plan.counts));
  for (const e of plan.errors.slice(0, 30)) console.log(`  error ${e.sheet} row ${e.row} ${e.studentId}: ${e.message}`);
  for (const c of plan.checks.slice(0, 20)) console.log(`  check ${c.studentId} ${c.what}: Excel ${c.excel} vs calculated ${c.ours}`);
  if (flag('--dry-run')) return;

  // the staff member recorded as the importer
  const q = sb().from('profiles').select('id, full_name, email').eq('active', true);
  const { data: people } = actorEmail ? await q.eq('email', actorEmail) : await q;
  let actor = (people ?? [])[0] as { id: string; full_name: string } | undefined;
  if (!actorEmail) {
    const { data: supers } = await sb().from('user_roles').select('user_id').eq('role', 'super_admin');
    actor = (people ?? []).find((p: { id: string }) => (supers ?? []).some((s: { user_id: string }) => s.user_id === p.id)) as typeof actor;
  }
  if (!actor) { console.error('No active staff account to record as the importer (use --actor <email>).'); process.exit(4); }
  const user = { id: actor.id, fullName: `${actor.full_name} (import script)`, email: null, phone: null, roles: ['super_admin'], active: true } as never;
  const t0 = Date.now();
  const res = await commitImport(user, plan, (m) => console.log(`  … ${m}`));
  console.log('done in', Math.round((Date.now() - t0) / 1000), 's:', JSON.stringify(res), isTest ? '(flagged Test)' : '');
}

main().catch((e) => { console.error(e); process.exit(1); });
