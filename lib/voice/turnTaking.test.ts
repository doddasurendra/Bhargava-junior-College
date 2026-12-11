import { describe, expect, it } from 'vitest';
import { dedupeWords, DIDNT_CATCH, needsReview, rejectReason, stripInvitation } from './turnTaking';

describe('voice turn-taking: only a real question starts an answer', () => {
  const q = (text: string, confidence = 0.9, voicedMs: number | null = 1500) => rejectReason({ text, confidence, voicedMs });
  it('accepts real questions in English, Telugu and Hindi', () => {
    expect(q('What are the hostel timings?')).toBeNull();
    expect(q('హాస్టల్ సమయాలు ఏమిటి', 0)).toBeNull(); // confidence 0 = not reported, not low
    expect(q('फीस कितनी है', 0)).toBeNull();
    expect(q('fees', 0.8, 900)).toBeNull();
  });
  it('rejects silence, filler, coughs/clicks and unsure recognition', () => {
    expect(q('')).toBe('empty');
    expect(q('  ...  ')).toBe('empty');
    expect(q('umm hmm')).toBe('filler');
    expect(q('हम्म')).toBe('filler');
    expect(q('what', 0.9, 300)).toBe('short');
    expect(q('the fees', 0.2)).toBe('unsure');
  });
  it('removes trailing invitations so an answer never asks for another turn', () => {
    expect(stripInvitation('Lights out is at 10:15 PM. Is there anything else I can help you with?')).toBe('Lights out is at 10:15 PM.');
    expect(stripInvitation('Fees are listed on the site.\nHow else can I help? Let me know if you have questions.')).toBe('Fees are listed on the site.');
    expect(stripInvitation('Hello! How can I help you today?')).toBe('Hello!');
    expect(stripInvitation('How can I help you today?')).toBe('How can I help you today?');
    expect(stripInvitation('Classes start at 8:30 AM.')).toBe('Classes start at 8:30 AM.');
  });
  it('unclear speech uses the agreed wording and mid confidence asks for review', () => {
    expect(DIDNT_CATCH.te).toBe('క్షమించండి, మీరు చెప్పింది సరిగ్గా అర్థం కాలేదు. మరొకసారి చెప్పగలరా?');
    expect(DIDNT_CATCH.en).toBe("Sorry, I couldn't understand that clearly. Could you repeat?");
    expect(needsReview(0.5)).toBe(true);
    expect(needsReview(0.9)).toBe(false);
    expect(needsReview(0)).toBe(false);
  });
  it('drops stuttered repeated words in any script', () => {
    expect(dedupeWords('my my son son attendance')).toBe('my son attendance');
    expect(dedupeWords('మా మా అబ్బాయి')).toBe('మా అబ్బాయి');
  });
});
