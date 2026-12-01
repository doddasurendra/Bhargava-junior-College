// Removes the old demo-seed students BJC-2027-JEE-0001…0007 from the LOCAL development store (.data/dev-db.json).
// Backup first: backups/local-removed-test-students-<date>.json (backups/ is gitignored). Production is never touched.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const FILE = '.data/dev-db.json';
if (!existsSync(FILE)) { console.log('no local store'); process.exit(0); }
const db = JSON.parse(readFileSync(FILE, 'utf8'));
const re = /^BJC-2027-JEE-000[1-7]$/;
const gone = (db.students ?? []).filter((s) => re.test(s.collegeId ?? ''));
const ids = new Set(gone.map((s) => s.id));
const cids = new Set(gone.map((s) => s.collegeId));
const leads = new Set(gone.map((s) => s.leadId));
const backup = { at: new Date().toISOString(), students: gone, guardians: [], hostelEvents: [], payments: [], records: [], arraysUpdated: [], leadsReleased: [] };

const take = (key, pred) => { const all = db[key] ?? []; backup[key] = all.filter(pred); db[key] = all.filter((x) => !pred(x)); };
take('guardians', (g) => ids.has(g.studentId));
take('hostelEvents', (e) => ids.has(e.studentId));
take('payments', (p) => leads.has(p.leadId));
db.students = db.students.filter((s) => !ids.has(s.id));
const hit = (r) => ids.has(r.k1) || ids.has(r.k2) || ids.has(r.data?.studentId) || (['student_credentials', 'pending_signups', 'student_auth_audit'].includes(r.collection) && cids.has(r.k1));
for (const [col, list] of Object.entries(db.records ?? {})) {
  for (const r of list.filter(hit)) backup.records.push(r);
  db.records[col] = list.filter((r) => !hit(r));
  for (const r of db.records[col]) for (const k of ['studentIds', 'memberIds']) if (Array.isArray(r.data?.[k]) && r.data[k].some((x) => ids.has(x))) {
    backup.arraysUpdated.push({ collection: col, id: r.id, key: k, before: [...r.data[k]] });
    r.data[k] = r.data[k].filter((x) => !ids.has(x));
  }
}
for (const l of db.leads ?? []) if (leads.has(l.id)) { backup.leadsReleased.push({ id: l.id, collegeId: l.collegeId, status: l.status }); l.collegeId = null; l.status = 'invalid'; }
(db.audit ??= []).push(...gone.map((s) => ({ id: `cleanup-${s.id}`, leadId: s.leadId, at: new Date().toISOString(), actorId: null, action: 'removed_test_student', field: 'student', oldValue: `${s.collegeId} ${s.fullName}`, newValue: null, reason: 'Removed old test student (demo seed), owner instruction 1 Dec 2026' })));

mkdirSync('backups', { recursive: true });
const out = `backups/local-removed-test-students-${new Date().toISOString().slice(0, 10)}.json`;
writeFileSync(out, JSON.stringify(backup, null, 2));
writeFileSync(FILE, JSON.stringify(db));
console.log(JSON.stringify({ backup: out, students: gone.map((s) => `${s.collegeId} ${s.fullName}`), guardians: backup.guardians.length, hostelEvents: backup.hostelEvents.length, payments: backup.payments.length, records: backup.records.length, arraysUpdated: backup.arraysUpdated.length, leadsReleased: backup.leadsReleased.length, studentsLeft: db.students.length }, null, 1));
