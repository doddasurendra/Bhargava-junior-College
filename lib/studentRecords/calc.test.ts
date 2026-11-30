import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readXlsxSheets } from '../crm/xlsx';
import { writeXlsx } from '../crm/xlsxWrite';
import { completeness, dataChecks, examComputed, feeSummary, rankBy, sscPercentage, validateSection, withAutoFields } from './calc';

const TERMS: [string, string, string] = ['2026-06-15', '2026-10-15', '2027-01-15'];
// Yash Kumar, BJC-2027-NEET-0001 (sample workbook)
const yash = { fee: { applicationFee: 500, registrationFee: 6000, courseFee: 250000, miscFee: 5000, concessionAmount: 0, term1: 83300, term2: 83300, term3: 83400, hostelFee: 0, transportFee: 0, otherFee: 3000 } };
const pay = (amount: number, paidOn: string) => ({ amount, paidOn, component: 'Course Fee', receiptNo: 'BJC/RCPT/2026/00001', status: 'approved', deletedAt: null });

describe('student records: auto fields', () => {
  it('SSC % = obtained ÷ maximum × 100', () => {
    expect(sscPercentage(531, 600)).toBe(88.5);
    expect(sscPercentage('414', '600')).toBe(69);
    expect(sscPercentage(null, 600)).toBeNull();
  });
  it('fee summary matches the workbook (Yash Kumar: paid ₹80,000, pending ₹1,70,000, overdue ₹86,600)', () => {
    const f = feeSummary(yash, [pay(80000, '2026-06-11')], TERMS, '2026-11-30');
    expect(f.totalFee).toBe(264500);
    expect(f.committed).toBe(250000);
    expect(f.paid).toBe(80000);
    expect(f.pending).toBe(170000);
    expect(f.overdue).toBe(86600);
    expect(f.status).toBe('Overdue');
    expect(f.nextDue).toBe('2026-06-15');
  });
  it('fee status: Paid / Partially Paid / Not Paid; deleted payments do not count', () => {
    expect(feeSummary(yash, [pay(250000, '2026-06-01')], TERMS, '2026-11-30').status).toBe('Paid');
    expect(feeSummary(yash, [pay(100000, '2026-06-01')], TERMS, '2026-06-01').status).toBe('Partially Paid');
    expect(feeSummary(yash, [], TERMS, '2026-06-01').status).toBe('Not Paid');
    expect(feeSummary(yash, [{ ...pay(80000, '2026-06-11'), deletedAt: '2026-06-12' }], TERMS, '2026-11-30').paid).toBe(0);
  });
  it('concession % and committed fee are calculated', () => {
    const p = withAutoFields({ fee: { courseFee: 220000, concessionAmount: 15000 } });
    expect(p.fee.concessionPct).toBe(6.8);
    expect(p.fee.committed).toBe(205000);
  });
  it('IPE result: BiPC = 4 subjects × 100; Maths is N/A (Yash IPE Exam 1 = 77.8 %)', () => {
    const r = examComputed({ Maths: null, Physics: 74, Chemistry: 72, Botany: 92, Zoology: 73 }, 'BiPC', 'IPE');
    expect(r).toEqual({ total: 311, max: 400, pct: 77.8, status: 'Pass' });
    expect(examComputed({ Maths: 84, Physics: 91, Chemistry: 97 }, 'MPC', 'IPE').pct).toBe(90.7);
    expect(examComputed({ Maths: 30, Physics: 91, Chemistry: 97 }, 'MPC', 'IPE').status).toBe('Fail');
    expect(examComputed({ Maths: 37, Physics: 34, Chemistry: 43 }, 'MPC', 'Competitive').status).toBe('Needs improvement');
    expect(examComputed({}, 'MPC', 'Competitive', 100, true).status).toBe('Absent');
  });
  it('ranks: highest first, ties share a rank', () => {
    const items = [{ v: 90 }, { v: 95 }, { v: 90 }, { v: null }];
    const r = rankBy(items, (x) => x.v);
    expect([r.get(items[1]), r.get(items[0]), r.get(items[2]), r.get(items[3])]).toEqual([1, 2, 2, undefined]);
  });
});

describe('student records: validation and data checks', () => {
  it('validates mobile, email, PIN, DOB range and SSC marks', () => {
    const e = validateSection('student', { collegeId: 'BJC-2027-JEE-0001', applicationNo: 'X', name: 'A B', gender: 'Male', dob: '2020-01-01', mobile: '12345', email: 'bad' }, '2026-11-30');
    expect(Object.keys(e).sort()).toEqual(['dob', 'email', 'mobile']);
    expect(validateSection('address', { village: 'x', district: 'y', state: 'z', pin: '5000' }, '2026-11-30').pin).toBeTruthy();
    expect(validateSection('ssc', { school: 'S', marksObtained: 700, maxMarks: 600 }, '2026-11-30').marksObtained).toBeTruthy();
  });
  it('flags campus–gender mismatch, unknown campus, SSC year, duplicate names', () => {
    const base = { student: { name: 'Tejas Naidu', gender: 'Female', dob: '2011-01-25' }, class: { campus: 'Kuntloor', cls: 'XII', academicYear: '2026-27' }, hostel: { residential: 'AC Residential' }, ssc: { passingYear: 2026 } };
    const issues = dataChecks([{ key: 'A', profile: base, payments: [] }, { key: 'B', profile: { ...base, class: { campus: 'Karmanghat' } }, payments: [] }], '2026-11-30', TERMS);
    const kinds = issues.map((i) => i.kind);
    expect(kinds).toContain('Campus–gender mismatch');
    expect(kinds).toContain('Unknown campus');
    expect(kinds).toContain('SSC year vs class');
    expect(kinds).toContain('Duplicate name');
  });
  it('completeness score', () => {
    expect(completeness({}).pct).toBe(0);
    expect(completeness({}).missing.length).toBeGreaterThan(10);
  });
});

describe('xlsx', () => {
  it('writes a workbook with several sheets that reads back', () => {
    const buf = writeXlsx([{ name: 'Student Profile', rows: [['Student ID', 'Name'], ['BJC-2027-JEE-0001', 'A & B <c>']], lists: [{ col: 1, values: ['x', 'y'] }] }, { name: 'Attendance', rows: [['ID'], [5]] }]);
    const sheets = readXlsxSheets(buf);
    expect([...sheets.keys()]).toEqual(['Student Profile', 'Attendance']);
    expect(sheets.get('Student Profile')![1]).toEqual(['BJC-2027-JEE-0001', 'A & B <c>']);
    expect(sheets.get('Attendance')![1]).toEqual(['5']);
  });
  const sample = 'seed/sample-data/Bhargava_50_Students_Complete.xlsx';
  it.skipIf(!existsSync(sample))('reads every data sheet of the sample workbook', () => {
    const sheets = readXlsxSheets(readFileSync(sample));
    for (const n of ['Student Profile', 'Admission', 'Class Allocation', 'Hostel & Transport', 'Fee Structure', 'Fee Payments', 'Documents', 'Attendance', 'Exams', 'IPE Results', 'Competitive Results', 'Entrance Exam Scores']) expect(sheets.has(n)).toBe(true);
    expect(sheets.get('Student Profile')!.filter((r) => r[0]).length).toBe(51);
    expect(sheets.get('Attendance')!.filter((r) => r[0]).length).toBe(1201);
    expect(sheets.get('Fee Payments')!.filter((r) => r[0]).length).toBe(68);
    expect(sheets.get('Competitive Results')!.filter((r) => r[0]).length).toBe(301);
  });
});
