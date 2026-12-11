/**
 * Strict turn-taking for the voice assistants (website voice agent, Open Book voice tutor).
 * One human question → one answer → stop. These helpers decide whether captured speech is a real question.
 */
export type TurnLang = 'en' | 'te' | 'hi';

/** Timings (ms). */
export const SILENCE_END_MS = 1500; // listening ends after this much silence once speech has started
export const MAX_QUESTION_MS = 30_000; // hard cap per question
export const NO_SPEECH_MS = 8000; // tap-to-ask: nothing heard at all → give up
export const ECHO_GUARD_MS = 500; // mic stays off this long after the assistant's voice ends
export const MIN_SPEECH_MS = 700; // shorter input (cough, click) is ignored
export const HANDS_FREE_IDLE_MS = 60_000; // hands-free turns itself off after this long with no question

/** Filler sounds that are never a question on their own. */
const FILLER = new Set([
  'um', 'umm', 'uh', 'uhh', 'uhm', 'hmm', 'hm', 'hmmm', 'mm', 'mmm', 'ah', 'ahh', 'aah', 'er', 'erm', 'eh', 'oh', 'ooh', 'huh', 'ha', 'haha', 'aa', 'a', 'o',
  'ok', 'okay', 'yeah', 'yes', 'no', 'so', 'and', 'the',
  'అ', 'ఆ', 'ఊ', 'ఓ', 'హా', 'హ్మ్', 'అవును', 'ఓకే',
  'अ', 'आ', 'अं', 'ऊं', 'हम्म', 'हम', 'हां', 'हाँ', 'ओह', 'अच्छा', 'ठीक',
]);

const words = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean);

export type Captured = { text: string; /** mean recogniser confidence of the final results; 0 = not reported */ confidence: number; /** ms of voiced audio, or null if not measured */ voicedMs: number | null };

/** Why a capture is not treated as a question (null = it is a real question). */
export function rejectReason(c: Captured): null | 'empty' | 'filler' | 'short' | 'unsure' {
  const w = words(c.text);
  if (!w.length) return 'empty';
  // te-IN / hi-IN (and Safari) often report confidence 0: treat that as unknown, not low.
  if (c.confidence > 0 && c.confidence < 0.4) return 'unsure';
  const real = w.filter((x) => !FILLER.has(x));
  if (!real.length) return 'filler';
  if (c.voicedMs !== null && c.voicedMs < MIN_SPEECH_MS) return 'short';
  return null;
}

/** Unclear speech: never guess an answer; ask once, in the visitor's language (an English line in a Telugu voice sounds garbled). */
export const DIDNT_CATCH: Record<TurnLang, string> = {
  en: "Sorry, I couldn't understand that clearly. Could you repeat?",
  te: 'క్షమించండి, మీరు చెప్పింది సరిగ్గా అర్థం కాలేదు. మరొకసారి చెప్పగలరా?',
  hi: 'माफ़ कीजिए, मैं ठीक से समझ नहीं पाई। क्या आप दोबारा बता सकते हैं?',
};

/**
 * Recogniser confidence below this (but above the "unsure" cut-off) is shown as an editable transcript for the
 * person to confirm or correct before anything is sent. 0 (not reported) never triggers it.
 */
export const REVIEW_BELOW = 0.65;
export const needsReview = (confidence: number) => confidence > 0 && confidence < REVIEW_BELOW;

/** Speech-recognition stutter: "my my son son attendance" → "my son attendance" (any script). */
export function dedupeWords(text: string): string {
  const out: string[] = [];
  for (const w of text.split(/\s+/).filter(Boolean)) if (out[out.length - 1]?.toLowerCase() !== w.toLowerCase()) out.push(w);
  return out.join(' ');
}

/**
 * Drops trailing invitation sentences ("Is there anything else…?", "How else can I help?") so a spoken answer
 * never invites another turn. The answer itself is kept; a reply that is only an invitation is left alone.
 */
export function stripInvitation(text: string): string {
  const INVITE = /(anything else|how (else )?(can|may) i help|can i help you with|would you like to know|do you have (any )?(other|more) questions|let me know if|feel free to ask|ఇంకా ఏమైనా|మరేదైనా|और कुछ|कुछ और जानना|क्या मैं आपकी (और )?मदद)/i;
  let out = text.trim();
  for (;;) {
    const m = out.match(/^([\s\S]*?[.!?।])\s+([^.!?।]+[.!?।]*)$/); // head … last sentence
    if (!m || !INVITE.test(m[2])) return out;
    out = m[1].trim();
  }
}
