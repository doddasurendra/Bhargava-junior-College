import { describe, expect, it } from 'vitest';
import { detectLang, normalize, resolveDate, understand, withTopic } from './nlu';

describe('normalize', () => {
  it('fixes speech/spelling slips and repeated words', () => {
    const r = normalize('my sun attandance yestarday');
    expect(r.text).toBe('my son attendance yesterday');
    expect(r.corrections).toEqual([['sun', 'son'], ['attandance', 'attendance'], ['yestarday', 'yesterday']]);
    expect(normalize('what what is is the the fees').text).toBe('what is the fees');
    expect(normalize('home work for to day').text).toContain('homework');
  });
  it('corrects long misspellings against the domain vocabulary only', () => {
    expect(normalize('chemistrry timetabel').text).toBe('chemistry timetable');
    expect(normalize('hello there').text).toBe('hello there');
  });
  it('maps Tenglish to English without listing it as a correction', () => {
    const r = normalize('Na son attendance entha?');
    expect(r.text).toBe('my son attendance how much');
    expect(r.corrections).toEqual([]);
  });
});

describe('detectLang', () => {
  it('detects script and romanised Telugu', () => {
    expect(detectLang('ఫీజు ఎంత?')).toEqual({ lang: 'te', tenglish: false });
    expect(detectLang('फीस कितनी है')).toEqual({ lang: 'hi', tenglish: false });
    expect(detectLang('Na son attendance entha?')).toEqual({ lang: 'te', tenglish: true });
    expect(detectLang('What is the NEET fee?')).toEqual({ lang: 'en', tenglish: false });
    expect(detectLang('What is the EMI for the fees?')).toEqual({ lang: 'en', tenglish: false });
  });
});

describe('understand', () => {
  it('spec: "my sun attandance yestarday" → my son’s attendance for yesterday', () => {
    const u = understand('my sun attandance yestarday');
    expect(u.intent).toBe('attendance');
    expect(u.personalMarker).toBe(true);
    expect(u.date).toEqual({ kind: 'yesterday' });
    expect(u.confidence).toBeGreaterThanOrEqual(0.5);
  });
  it('spec: Tenglish attendance question answers in Telugu', () => {
    const u = understand('Na son attendance entha?');
    expect(u.intent).toBe('attendance');
    expect(u.lang).toBe('te');
    expect(u.personalMarker).toBe(true);
  });
  it('Telugu and Hindi script intents', () => {
    expect(understand('మా అబ్బాయి ఈ రోజు హాజరు').intent).toBe('attendance');
    expect(understand('మా అబ్బాయి ఈ రోజు హాజరు').date).toEqual({ kind: 'today' });
    expect(understand('నా మార్కులు ఎంత').intent).toBe('marks');
    expect(understand('ఈ రోజు టైమ్\u200cటేబుల్ ఏమిటి?').intent).toBe('timetable');
    expect(understand('मेरे बेटे की फीस बकाया').intent).toBe('fees');
  });
  it('spec: "My daughter was absent yesterday" → attendance for yesterday', () => {
    const u = understand('My daughter was absent yesterday.');
    expect(u.intent).toBe('attendance');
    expect(u.date).toEqual({ kind: 'yesterday' });
  });
  it('absence reason', () => {
    expect(understand('Why was my child absent?').intent).toBe('absence_reason');
    expect(understand('naa abbayi ninna enduku raledu').intent).toBe('absence_reason');
  });
  it('spec: "How many marks did he get?" is a personal marks question', () => {
    const u = understand('How many marks did he get?', { intent: 'attendance' });
    expect(u.intent).toBe('marks');
    expect(u.personalMarker).toBe(true);
    expect(u.followUp).toBe(true);
    // a new intent does not inherit the previous question's date
    expect(understand('How many marks did he get?', { intent: 'attendance', date: { kind: 'month' } }).date).toBeNull();
  });
  it('public fee and entrance-exam questions are NOT personal', () => {
    expect(understand('What is the NEET fee?').intent).toBeNull();
    expect(understand('hostel fees per year').intent).toBeNull();
    expect(understand('When is the JEE Mains exam?').intent).toBeNull();
    expect(understand('Tell me about intermediate admissions').intent).toBeNull();
  });
  it('personal fees', () => {
    expect(understand('What are the pending fees?').intent).toBe('fees');
    expect(understand('my son fee balance').intent).toBe('fees');
  });
  it('other personal intents', () => {
    expect(understand('What is my timetable today?').intent).toBe('timetable');
    expect(understand('What homework was assigned?').intent).toBe('homework');
    expect(understand('What is the upcoming examination?').intent).toBe('exams');
    expect(understand('How can I contact the class teacher?').intent).toBe('teacher_contact');
    expect(understand('Show my academic progress').intent).toBe('progress');
    expect(understand('any new notices').intent).toBe('notices');
    expect(understand('Which study materials are available for me?').intent).toBe('study_material');
  });
  it('follow-ups reuse the previous intent and keep date/subject', () => {
    const ctx = { intent: 'marks' as const, subject: 'Physics', date: null };
    const a = understand('and maths?', ctx);
    expect(a.intent).toBe('marks');
    expect(a.subject).toBe('Maths');
    expect(a.followUp).toBe(true);
    const b = understand('what about yesterday', { intent: 'attendance' });
    expect(b.intent).toBe('attendance');
    expect(b.date).toEqual({ kind: 'yesterday' });
    expect(understand('Tell me about hostel', { intent: 'attendance' }).intent).toBeNull();
  });
  it('keeps the chosen language for short replies', () => {
    expect(understand('yesterday?', { intent: 'attendance', lang: 'te' }).lang).toBe('te');
    expect(understand('What is the fee for the hostel this year?', { lang: 'te' }).lang).toBe('en');
  });
  it('picks a child name for matching against the user’s own children', () => {
    expect(understand("What are Ravi's marks?").nameHint).toBe('Ravi');
    expect(understand('attendance of Sita').nameHint).toBe('Sita');
    expect(understand('What are the marks?').nameHint).toBeNull();
  });
  it('low confidence when most words were rewritten', () => {
    expect(understand('sun yestarday').confidence).toBeLessThan(0.5);
  });
});

describe('withTopic', () => {
  it('spec: "What documents are required?" continues the admissions topic', () => {
    expect(withTopic('What documents are required?', 'Admission process and documents')).toBe('What documents are required? Admission process and documents');
    expect(withTopic('Tell me about the hostel rooms and food menu please', 'Admission')).toBe('Tell me about the hostel rooms and food menu please');
  });
});

describe('resolveDate', () => {
  it('resolves relative dates in IST', () => {
    expect(resolveDate({ kind: 'yesterday' }, '2026-12-11')).toEqual({ from: '2026-12-10', to: '2026-12-10', label: 'yesterday' });
    expect(resolveDate({ kind: 'weekday', day: 1 }, '2026-12-11')?.from).toBe('2026-12-07'); // Friday → last Monday
    expect(resolveDate({ kind: 'week' }, '2026-12-11')?.from).toBe('2026-12-05');
  });
});
