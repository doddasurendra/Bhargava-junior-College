/**
 * The device's own voices (browser speechSynthesis). Many devices have no voice for some languages (most
 * Windows PCs have no Telugu voice); speaking Telugu there "finishes" instantly with no sound. So callers ask
 * `deviceVoiceFor` first and use a server voice when it returns null.
 */
export type SpeakLang = 'en' | 'te' | 'hi';

export const LOCALE: Record<SpeakLang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };
const FEMALE = /female|woman|neerja|heera|swara|shruti|kalpana|lekha|veena|zira|samantha|aditi|raveena|priya|google.*(हिन्दी|తెలుగు|india)/i;
const MALE = /\bmale\b|ravi|hemant|prabhat|madhur|mohan|david|mark|rishi|guy|george/i;

/** Language an answer is written in, by script (an English answer stays English even if Telugu was chosen). */
export const langOfText = (s: string): SpeakLang => (/[ఀ-౿]/.test(s) ? 'te' : /[ऀ-ॿ]/.test(s) ? 'hi' : 'en');

/** The voice list loads late in Chrome: wait up to `ms` for it. */
export async function loadVoices(ms = 1500): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const now = window.speechSynthesis.getVoices();
  if (now.length) return now;
  return new Promise((resolve) => {
    const done = () => { window.speechSynthesis.removeEventListener('voiceschanged', done); resolve(window.speechSynthesis.getVoices()); };
    window.speechSynthesis.addEventListener('voiceschanged', done);
    setTimeout(done, ms);
  });
}

/** A (preferably female) device voice for the language, or null when the device has none. */
export function deviceVoiceFor(lang: SpeakLang, all: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
  const exact = all.filter((v) => norm(v).startsWith(LOCALE[lang].toLowerCase()));
  const pool = exact.length ? exact : all.filter((v) => norm(v).startsWith(lang));
  return pool.find((v) => FEMALE.test(v.name) && !MALE.test(v.name)) ?? pool.find((v) => !MALE.test(v.name)) ?? pool[0] ?? null;
}
