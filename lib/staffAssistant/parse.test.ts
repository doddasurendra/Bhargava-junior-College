import { describe, expect, it } from 'vitest';
import { parseQuery } from './parse';

describe('staff assistant question parser', () => {
  it('maps the brief’s example questions to safe lookups', () => {
    expect(parseQuery('BJC-2027-JEE-0001')).toEqual({ kind: 'lookup', q: 'BJC-2027-JEE-0001' });
    expect(parseQuery('show bjc-2027-neet-0012 please')).toEqual({ kind: 'lookup', q: 'BJC-2027-NEET-0012' });
    expect(parseQuery('students below 75% attendance in JEE batch A')).toEqual({ kind: 'attendance', below: 75, batch: 'JEE A' });
    expect(parseQuery('attendance under 60')).toMatchObject({ kind: 'attendance', below: 60, batch: null });
    expect(parseQuery('fee defaulters this month')).toEqual({ kind: 'dues' });
    expect(parseQuery("compare Rahul's last 3 tests")).toEqual({ kind: 'compare', who: 'Rahul', count: 3 });
    expect(parseQuery('compare Asha Reddy’s last 5 tests')).toEqual({ kind: 'compare', who: 'Asha Reddy', count: 5 });
    expect(parseQuery('list all Hot leads not called today')).toEqual({ kind: 'leads', category: 'hot', notCalledToday: true });
    expect(parseQuery('warm leads')).toEqual({ kind: 'leads', category: 'warm', notCalledToday: false });
    expect(parseQuery('Rahul Kumar')).toEqual({ kind: 'lookup', q: 'Rahul Kumar' });
  });
  it('the staff member’s own classes, timetable and leave; ambiguous attendance asks', () => {
    expect(parseQuery('Show my assigned classes')).toEqual({ kind: 'mine', what: 'classes', day: 'today' });
    expect(parseQuery("Show today's timetable")).toEqual({ kind: 'mine', what: 'timetable', day: 'today' });
    expect(parseQuery('my timetable tomorrow')).toEqual({ kind: 'mine', what: 'timetable', day: 'tomorrow' });
    expect(parseQuery('Show my leave status')).toEqual({ kind: 'mine', what: 'leave', day: 'today' });
    expect(parseQuery('What is the attendance?')).toEqual({ kind: 'clarify', about: 'attendance' });
  });
  it('principal / management / teacher summaries', () => {
    expect(parseQuery('How many students are enrolled?')).toEqual({ kind: 'stats', what: 'enrolled' });
    expect(parseQuery('What is the attendance percentage?')).toEqual({ kind: 'stats', what: 'attendance' });
    expect(parseQuery('Show attendance summary')).toEqual({ kind: 'stats', what: 'attendance' });
    expect(parseQuery('Show department performance')).toEqual({ kind: 'stats', what: 'performance' });
    expect(parseQuery('Generate class report')).toEqual({ kind: 'stats', what: 'performance' });
    expect(parseQuery('Show admission statistics')).toEqual({ kind: 'stats', what: 'admissions' });
    expect(parseQuery('Show pending assignments')).toEqual({ kind: 'stats', what: 'homework_review' });
    // the threshold question keeps its own lookup
    expect(parseQuery('students below 75% attendance')).toMatchObject({ kind: 'attendance', below: 75 });
  });
});
