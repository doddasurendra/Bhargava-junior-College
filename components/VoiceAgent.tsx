'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { college } from '@/content/college';
import { dedupeWords, DIDNT_CATCH, ECHO_GUARD_MS, HANDS_FREE_IDLE_MS, MAX_QUESTION_MS, needsReview, NO_SPEECH_MS, rejectReason, SILENCE_END_MS } from '@/lib/voice/turnTaking';

/**
 * BJC AI Voice Agent — voice first, with a text box to type or correct a question. Separate from the chat agent: its own endpoint
 * (/api/voice/turn), its own session (localStorage key), its own history. Speech recognition: the browser's
 * Web Speech API (Chrome, Edge, Safari, Android Chrome). Voice: Azure female neural voice via /api/voice/tts
 * when configured on the server, else the browser's female voice for that language.
 */
/**
 * Strict turn-taking: one human question → one answer → stop. The microphone is on only while a question is being
 * captured (never while the assistant speaks, nor for ECHO_GUARD_MS after); nothing is spoken unless asked.
 */
type Status = 'IDLE' | 'CONNECTING' | 'LISTENING' | 'REVIEW' | 'PROCESSING' | 'SPEAKING' | 'ANSWERED' | 'ERROR';
type Lang = 'en' | 'te' | 'hi';
const LOCALE: Record<Lang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };
const LANG_LABEL: Record<Lang, string> = { en: 'English', te: 'తెలుగు', hi: 'हिंदी' };
const STATUS_TEXT: Record<Lang, Record<Status, string>> = {
  en: { IDLE: 'Ready. Tap “Ask a question” and ask out loud.', CONNECTING: 'Starting the microphone…', LISTENING: 'Listening… ask your question, then pause or press Done.', PROCESSING: 'Thinking…', SPEAKING: 'Speaking…', ANSWERED: 'Answered. Tap to ask another question.', ERROR: 'Something went wrong.', REVIEW: 'I may have misheard. Check or correct your question, then press Send.' },
  te: { IDLE: 'సిద్ధం. “ప్రశ్న అడగండి” నొక్కి మాట్లాడండి.', CONNECTING: 'మైక్రోఫోన్ ప్రారంభమవుతోంది…', LISTENING: 'వింటోంది… మీ ప్రశ్న అడిగి ఆగండి లేదా “పూర్తి” నొక్కండి.', PROCESSING: 'ఆలోచిస్తోంది…', SPEAKING: 'మాట్లాడుతోంది…', ANSWERED: 'సమాధానం ఇచ్చింది. మరో ప్రశ్న కోసం నొక్కండి.', ERROR: 'ఏదో పొరపాటు జరిగింది.', REVIEW: 'సరిగ్గా వినిపించకపోవచ్చు. మీ ప్రశ్నను సరిచూసి/సరిదిద్ది “పంపు” నొక్కండి.' },
  hi: { IDLE: 'तैयार। “सवाल पूछें” दबाएँ और बोलकर पूछें।', CONNECTING: 'माइक्रोफ़ोन शुरू हो रहा है…', LISTENING: 'सुन रही है… सवाल पूछकर रुकें या “हो गया” दबाएँ।', PROCESSING: 'सोच रही है…', SPEAKING: 'बोल रही है…', ANSWERED: 'जवाब दे दिया। अगला सवाल पूछने के लिए दबाएँ।', ERROR: 'कुछ गलत हो गया।', REVIEW: 'शायद ठीक से नहीं सुना। सवाल जाँचें या ठीक करें, फिर “भेजें” दबाएँ।' },
};
/** Short status chip: Ready · Listening… · Thinking… · Speaking… · Answered. */
const CHIP: Record<Lang, Record<Status, string>> = {
  en: { IDLE: 'Ready', CONNECTING: 'Starting…', LISTENING: 'Listening…', PROCESSING: 'Thinking…', SPEAKING: 'Speaking…', ANSWERED: 'Answered', ERROR: 'Error', REVIEW: 'Check' },
  te: { IDLE: 'సిద్ధం', CONNECTING: 'ప్రారంభం…', LISTENING: 'వింటోంది…', PROCESSING: 'ఆలోచిస్తోంది…', SPEAKING: 'మాట్లాడుతోంది…', ANSWERED: 'సమాధానం ఇచ్చింది', ERROR: 'లోపం', REVIEW: 'సరిచూడండి' },
  hi: { IDLE: 'तैयार', CONNECTING: 'शुरू…', LISTENING: 'सुन रही है…', PROCESSING: 'सोच रही है…', SPEAKING: 'बोल रही है…', ANSWERED: 'जवाब दिया', ERROR: 'त्रुटि', REVIEW: 'जाँचें' },
};
const BTN: Record<Lang, { ask: string; done: string; stop: string; handsFree: string; handsFreeHint: string; mic: string; micOff: string; send: string; again: string; replay: string; type: string; full: string }> = {
  en: { send: 'Send', again: 'Speak again', replay: 'Replay', type: 'Or type your question…', full: 'Full screen', ask: 'Ask a question', done: 'Done', stop: 'Stop', handsFree: 'Hands-free', handsFreeHint: 'Waits for your next spoken question after each answer; turns off after 60 s with no question.', mic: 'Microphone on (listening)', micOff: 'Microphone off' },
  te: { send: 'పంపు', again: 'మళ్ళీ చెప్పండి', replay: 'మళ్ళీ వినండి', type: 'లేదా మీ ప్రశ్న టైప్ చేయండి…', full: 'పూర్తి స్క్రీన్', ask: 'ప్రశ్న అడగండి', done: 'పూర్తి', stop: 'ఆపు', handsFree: 'హ్యాండ్స్-ఫ్రీ', handsFreeHint: 'ప్రతి సమాధానం తర్వాత మీ తదుపరి ప్రశ్న కోసం వేచి ఉంటుంది; 60 సెకన్లు ప్రశ్న లేకపోతే ఆగిపోతుంది.', mic: 'మైక్రోఫోన్ ఆన్ (వింటోంది)', micOff: 'మైక్రోఫోన్ ఆఫ్' },
  hi: { send: 'भेजें', again: 'फिर से बोलें', replay: 'फिर सुनें', type: 'या अपना सवाल टाइप करें…', full: 'फ़ुल स्क्रीन', ask: 'सवाल पूछें', done: 'हो गया', stop: 'रोकें', handsFree: 'हैंड्स-फ़्री', handsFreeHint: 'हर जवाब के बाद अगले बोले गए सवाल का इंतज़ार करती है; 60 सेकंड तक सवाल न हो तो बंद हो जाती है।', mic: 'माइक्रोफ़ोन चालू (सुन रही है)', micOff: 'माइक्रोफ़ोन बंद' },
};
const VOICED_PEAK = 12; // meter peak (0–128) that counts as voiced audio
const POS_KEY = 'bjc_voice_pos';
const PILL_KEY = 'bjc_voice_pill';
/** Move / minimise controls and their screen-reader text, in the visitor's language. */
const T: Record<Lang, { move: string; moveLabel: string; drag: string; min: string; expand: string; reset: string; resetBtn: string; close: string; moved: string; pill: string; pillClose: string; pillHint: string }> = {
  en: { move: 'Move', moveLabel: 'Move voice assistant', drag: 'Drag to move', min: 'Minimise', expand: 'Expand', reset: 'Position reset', resetBtn: 'Reset position', close: 'Close voice assistant', moved: 'Voice assistant moved', pill: 'Voice assistant', pillClose: 'Close voice', pillHint: 'Drag up or down to move' },
  te: { move: 'కదిలించు', moveLabel: 'వాయిస్ అసిస్టెంట్‌ను కదిలించండి', drag: 'కదిలించడానికి లాగండి', min: 'చిన్నదిగా చేయి', expand: 'విస్తరించు', reset: 'స్థానం రీసెట్ అయింది', resetBtn: 'స్థానం రీసెట్ చేయి', close: 'వాయిస్ అసిస్టెంట్‌ను మూసివేయండి', moved: 'వాయిస్ అసిస్టెంట్ కదిలింది', pill: 'వాయిస్ అసిస్టెంట్', pillClose: 'వాయిస్ మూసివేయి', pillHint: 'కదిలించడానికి పైకి లేదా కిందికి లాగండి' },
  hi: { move: 'खिसकाएँ', moveLabel: 'वॉइस असिस्टेंट को खिसकाएँ', drag: 'खिसकाने के लिए खींचें', min: 'छोटा करें', expand: 'बड़ा करें', reset: 'स्थिति रीसेट हुई', resetBtn: 'स्थिति रीसेट करें', close: 'वॉइस असिस्टेंट बंद करें', moved: 'वॉइस असिस्टेंट खिसकाया गया', pill: 'वॉइस असिस्टेंट', pillClose: 'वॉइस बंद करें', pillHint: 'खिसकाने के लिए ऊपर या नीचे खींचें' },
};
const SESSION_KEY = 'bjc_voice';
const FEMALE = /female|woman|neerja|heera|swara|shruti|kalpana|lekha|veena|zira|samantha|aditi|raveena|priya|google.*(हिन्दी|తెలుగు|india)/i;
const MALE = /\bmale\b|ravi|hemant|prabhat|madhur|mohan|david|mark|rishi|guy|george/i;

type Rec = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string; confidence: number } }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void };

function pickFemaleVoice(lang: Lang): SpeechSynthesisVoice | null {
  const all = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis.getVoices() : [];
  const forLang = all.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang === 'en' ? 'en-in' : LOCALE[lang].toLowerCase()));
  const pool = forLang.length ? forLang : all.filter((v) => v.lang.toLowerCase().startsWith(lang));
  return pool.find((v) => FEMALE.test(v.name) && !MALE.test(v.name)) ?? pool.find((v) => !MALE.test(v.name)) ?? pool[0] ?? null;
}

export function VoiceAgent({ embedded = false }: { embedded?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(embedded);
  const [status, setStatus] = useState<Status>('IDLE');
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>('en');
  const [muted, setMuted] = useState(false);
  const [heard, setHeard] = useState('');
  const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState<{ label: string; href: string }[]>([]);
  const [voiceKind, setVoiceKind] = useState<'azure' | 'browser' | null>(null);
  const [supported, setSupported] = useState(true);
  const [latency, setLatency] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [priv, setPriv] = useState(false);
  const spoken = useRef<{ text: string; lang: Lang } | null>(null);
  /** conversation context (last intent, child, topic, language) echoed to the server each turn; hints only */
  const ctxRef = useRef<Record<string, unknown>>({});

  const [handsFree, setHandsFree] = useState(false);
  const rec = useRef<Rec | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  /** answer id: bumped by every new question / Stop so late audio or replies from an old turn are ignored */
  const turn = useRef(0);
  const settled = useRef(0); // last turn whose answer finished (makes afterAnswer idempotent)
  /** listening session id: bumped when a capture finishes or is cancelled; late recogniser events are ignored */
  const session = useRef(0);
  const inflight = useRef<AbortController | null>(null);
  const statusRef = useRef<Status>('IDLE');
  const micStream = useRef<MediaStream | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const raf = useRef<number | null>(null);
  const timers = useRef<number[]>([]);
  const voiced = useRef<number | null>(null); // ms of voiced audio in the current capture (null = no meter)
  const handsFreeRef = useRef(false);
  const hfDeadline = useRef(0);
  const quietAt = useRef(0); // when the assistant's voice last ended (the mic waits ECHO_GUARD_MS after it)
  const [level, setLevel] = useState(0);
  // panel position (px from the top-left) once moved; null = the default place near the bottom-left
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [pillY, setPillY] = useState<number | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [sheet, setSheet] = useState<'normal' | 'full' | 'min'>('normal');
  const [sheetDy, setSheetDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [said, setSaid] = useState('');
  const panelRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ sx: number; sy: number; x: number; y: number; id: number; moved: boolean } | null>(null);
  const pillDrag = useRef<{ sy: number; y: number; id: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const langRef = useRef<Lang>('en');
  const mutedRef = useRef(false);
  statusRef.current = status;
  langRef.current = lang;
  mutedRef.current = muted;
  handsFreeRef.current = handsFree;

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    const htmlLang = document.documentElement.lang?.slice(0, 2);
    if (htmlLang === 'te' || htmlLang === 'hi') setLang(htmlLang);
    if ('speechSynthesis' in window) window.speechSynthesis.getVoices(); // warm the voice list
    const offline = () => { if (['CONNECTING', 'LISTENING', 'PROCESSING'].includes(statusRef.current)) fail('You are offline. Check the internet connection and try again.'); };
    window.addEventListener('offline', offline);
    return () => window.removeEventListener('offline', offline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopAudio = useCallback(() => {
    if (audio.current) {
      audio.current.pause();
      audio.current.src = '';
      audio.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);

  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  function clearTimers() {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
  }

  function fail(msg: string) {
    end();
    setError(msg);
    setStatus('ERROR');
  }

  function setHF(on: boolean) {
    handsFreeRef.current = on;
    setHandsFree(on);
  }

  /** Microphone OFF: cancels any capture in progress (its late events are ignored) and releases the mic. */
  function abortListening() {
    session.current++;
    const r = rec.current;
    rec.current = null;
    try { r?.abort(); } catch { /* ignore */ }
    stopMeter();
  }

  /**
   * Speak one answer. The microphone is already off (it is never on while the assistant speaks); when the voice
   * ends the turn is over: status Answered, mic stays off. Only hands-free mode listens again, after ECHO_GUARD_MS.
   */
  async function speak(text: string, l: Lang, myTurn: number) {
    abortListening(); // belt and braces: never listen while speaking
    stopAudio();
    if (text) spoken.current = { text, lang: l };
    if (mutedRef.current || !text) return afterAnswer(myTurn);
    setStatus('SPEAKING');
    const done = () => afterAnswer(myTurn);
    try {
      const res = await fetch('/api/voice/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: l }) });
      if (turn.current !== myTurn) return;
      if (res.status === 200) {
        setVoiceKind('azure');
        const url = URL.createObjectURL(await res.blob());
        if (turn.current !== myTurn) return URL.revokeObjectURL(url);
        const a = new Audio(url);
        audio.current = a;
        a.onended = () => { URL.revokeObjectURL(url); done(); };
        a.onerror = done;
        await a.play();
        return;
      }
    } catch {
      /* fall through to the browser voice */
    }
    if (turn.current !== myTurn) return;
    setVoiceKind('browser');
    if (!('speechSynthesis' in window)) return done();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LOCALE[l];
    const v = pickFemaleVoice(l);
    if (v) u.voice = v;
    u.rate = 0.97;
    u.pitch = 1.08;
    u.onend = done;
    u.onerror = done;
    window.speechSynthesis.speak(u);
  }

  /** The answer has finished (or was muted). Nothing more is said; the mic stays off unless hands-free is on. */
  function afterAnswer(myTurn: number) {
    if (turn.current !== myTurn || settled.current === myTurn) return;
    settled.current = myTurn;
    quietAt.current = Date.now();
    setStatus('ANSWERED');
    if (!handsFreeRef.current) return;
    hfDeadline.current = Date.now() + HANDS_FREE_IDLE_MS;
    later(() => { if (turn.current === myTurn && handsFreeRef.current && statusRef.current === 'ANSWERED') void startListening(true); }, ECHO_GUARD_MS);
  }

  /** Exactly one request per accepted question; never chained. */
  async function ask(text: string) {
    const myTurn = ++turn.current;
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    setHeard(text);
    setDraft('');
    setAnswer('');
    setSources([]);
    setSuggestions([]);
    setPriv(false);
    setStatus('PROCESSING');
    const t0 = performance.now();
    try {
      let s: { c?: string; t?: string } = {};
      try { s = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}'); } catch { /* ignore */ }
      const res = await fetch('/api/voice/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal, body: JSON.stringify({ ...s, text, lang: langRef.current, ctx: { ...ctxRef.current, lang: langRef.current } }) });
      const data = await res.json().catch(() => ({}));
      if (turn.current !== myTurn) return; // Stop or a newer question replaced this one
      if (!res.ok) {
        if (res.status === 404 || res.status === 409) try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
        const msg = data.error ?? 'Sorry, I could not answer that. Please try again.';
        setAnswer(msg);
        return void speak(msg, langRef.current, myTurn);
      }
      try { localStorage.setItem(SESSION_KEY, JSON.stringify({ c: data.c, t: data.t })); } catch { /* ignore */ }
      setLatency(Math.round(performance.now() - t0));
      setAnswer(data.caption ?? data.speech);
      setSources((data.sources ?? []).slice(0, 3));
      setSuggestions((data.suggestions ?? []).slice(0, 3));
      setPriv(Boolean(data.private));
      if (data.ctx) ctxRef.current = data.ctx;
      // speak in the language the answer is written in (Tenglish questions get Telugu answers)
      const said = (data.caption ?? data.speech) as string;
      const replyLang: Lang = /[\u0C00-\u0C7F]/.test(said) ? 'te' : /[\u0900-\u097F]/.test(said) ? 'hi' : langRef.current;
      await speak(data.speech, replyLang, myTurn);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      if (turn.current === myTurn) fail(navigator.onLine ? 'Could not reach the assistant. Please try again.' : 'You are offline. Check the internet connection and try again.');
    }
  }

  /**
   * Capture ONE question. Ends after SILENCE_END_MS of silence once speech started, on Done, after MAX_QUESTION_MS,
   * or (tap mode) after NO_SPEECH_MS with nothing heard. Then the mic is released and the capture is judged.
   */
  async function startListening(hands: boolean) {
    const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) return fail('Voice questions need Chrome, Edge or Safari. Please use the chat assistant instead.');
    abortListening();
    clearTimers();
    const id = ++session.current;
    setError(null);
    setStatus('CONNECTING');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (session.current !== id) return void stream.getTracks().forEach((t) => t.stop());
      startMeter(stream);
    } catch (e) {
      if (session.current !== id) return;
      const n = (e as Error).name;
      return fail(n === 'NotAllowedError' ? 'Microphone is blocked for this site. Click the icon left of the address bar → Microphone → Allow, reload the page and try again. On Windows also check Settings → Privacy & security → Microphone: microphone access and desktop app access must be On.' : n === 'NotFoundError' ? 'No microphone found. Connect a microphone and try again.' : 'Could not open the microphone.');
    }
    let finals = '';
    let interim = '';
    const conf: number[] = [];
    let heardAny = false;
    const startedAt = Date.now();
    const r = new Ctor();
    r.lang = LOCALE[langRef.current];
    r.continuous = true; // we decide when the question ends (silence / Done / 30 s), not the browser
    r.interimResults = true;
    const endCapture = () => { if (session.current === id) try { r.stop(); } catch { finish(); } };
    const finish = () => {
      if (session.current !== id) return; // latch: one capture → at most one question
      session.current++;
      clearTimers();
      rec.current = null;
      try { r.abort(); } catch { /* ignore */ }
      const voicedMs = voiced.current;
      stopMeter(); // mic OFF before anything is said
      const text = dedupeWords(`${finals} ${interim}`.replace(/\s+/g, ' ').trim());
      const known = conf.filter((c) => c > 0);
      const confidence = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
      const reason = rejectReason({ text, confidence, voicedMs });
      // not sure we heard it right: show the transcript to confirm or correct instead of answering a guess
      if (!reason && needsReview(confidence) && !hands) {
        setHeard('');
        setDraft(text);
        setStatus('REVIEW');
        return;
      }
      if (!reason) return void ask(text);
      setHeard('');
      if (hands) {
        // hands-free: noise, TV or a cough is ignored silently; keep waiting until the idle limit
        if (handsFreeRef.current && Date.now() < hfDeadline.current) return void startListening(true);
        setHF(false);
        setStatus(settled.current ? 'ANSWERED' : 'IDLE');
        return;
      }
      // tap mode: say it once, then stop
      const myTurn = ++turn.current;
      setAnswer(DIDNT_CATCH[langRef.current]);
      setSources([]);
      void speak(DIDNT_CATCH[langRef.current], langRef.current, myTurn);
    };
    r.onresult = (e) => {
      if (session.current !== id) return;
      let fin = '';
      let tmp = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) fin += ` ${res[0].transcript}`;
        else tmp += ` ${res[0].transcript}`;
        if (res.isFinal && i >= e.resultIndex) conf.push(res[0].confidence || 0);
      }
      finals = fin.trim();
      interim = tmp.trim();
      const now = `${finals} ${interim}`.trim();
      if (!now) return;
      heardAny = true;
      setHeard(now);
      clearTimers();
      later(endCapture, SILENCE_END_MS); // ~1.5 s of silence ends the question
      later(endCapture, Math.max(0, startedAt + MAX_QUESTION_MS - Date.now()));
    };
    r.onerror = (e) => {
      if (session.current !== id) return;
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') return fail('Microphone is blocked for this site. Click the icon left of the address bar → Microphone → Allow, reload the page and try again. On Windows also check Settings → Privacy & security → Microphone: microphone access and desktop app access must be On.');
      if (e.error === 'audio-capture') return fail('No microphone found. Connect a microphone and try again.');
      if (e.error === 'network') return fail('Speech recognition needs an internet connection. Check the connection and try again.');
      if (e.error === 'language-not-supported') return fail(`This browser can’t recognise ${LANG_LABEL[langRef.current]} speech. Try English, or use Chrome.`);
    };
    r.onend = finish; // never restarts by itself
    rec.current = r;
    try { r.start(); } catch { return fail('Could not start speech recognition. Please try again.'); }
    setStatus('LISTENING');
    later(endCapture, MAX_QUESTION_MS);
    if (!hands) later(() => { if (!heardAny) endCapture(); }, NO_SPEECH_MS);
    else later(() => { if (!heardAny) endCapture(); }, Math.max(1000, hfDeadline.current - Date.now()));
  }

  /** Live microphone level (meter + how long the person actually spoke); released as soon as listening ends. */
  function startMeter(stream: MediaStream) {
    micStream.current = stream;
    voiced.current = null;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an);
      audioCtx.current = ctx;
      voiced.current = 0;
      const buf = new Uint8Array(an.frequencyBinCount);
      let last = performance.now();
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        const t = performance.now();
        if (peak >= VOICED_PEAK && voiced.current !== null) voiced.current += Math.min(100, t - last);
        last = t;
        setLevel(Math.min(1, peak / 64));
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch { voiced.current = null; /* the meter is optional */ }
  }
  function stopMeter() {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    micStream.current?.getTracks().forEach((t) => t.stop());
    micStream.current = null;
    void audioCtx.current?.close().catch(() => undefined);
    audioCtx.current = null;
    setLevel(0);
  }

  /** “Ask a question”: interrupts any answer, waits out the echo guard if it was speaking, then listens once. */
  function askQuestion() {
    if (statusRef.current === 'CONNECTING') return;
    const wasSpeaking = statusRef.current === 'SPEAKING';
    turn.current++;
    inflight.current?.abort();
    stopAudio();
    abortListening();
    clearTimers();
    if (wasSpeaking) quietAt.current = Date.now();
    // the mic stays off until ECHO_GUARD_MS after the voice ended (interrupted now, or finished a moment ago)
    const wait = quietAt.current + ECHO_GUARD_MS - Date.now();
    if (wait > 0) {
      setStatus('CONNECTING');
      const my = turn.current;
      later(() => { if (turn.current === my) void startListening(false); }, wait);
    } else void startListening(false);
  }

  /** “Done”: end the question now (the recogniser delivers what it heard, then the mic turns off). */
  function doneSpeaking() {
    const r = rec.current;
    if (!r) return;
    try { r.stop(); } catch { /* ignore */ }
  }

  /** Replay the last spoken answer (interrupts nothing else; the mic stays off). */
  function replay() {
    const last = spoken.current;
    if (!last || ['CONNECTING', 'LISTENING', 'PROCESSING'].includes(statusRef.current)) return;
    const myTurn = ++turn.current;
    void speak(last.text, last.lang, myTurn);
  }

  /** Typed (or corrected) question: the same one-question → one-answer turn as speech. */
  function sendTyped(e?: React.FormEvent) {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || statusRef.current === 'PROCESSING') return;
    abortListening();
    clearTimers();
    stopAudio();
    void ask(text);
  }

  /** Releases everything: recognition, microphone, pending answer, any speech playing or queued, timers. */
  function end() {
    turn.current++;
    inflight.current?.abort();
    clearTimers();
    abortListening();
    stopAudio();
    setHF(false);
  }

  /** STOP: silence now, mic off, nothing more happens until the person asks again. */
  function stop() {
    if (statusRef.current === 'SPEAKING') quietAt.current = Date.now();
    end();
    setStatus('IDLE');
  }

  /** CLOSE: release the microphone and speech, close the window; the conversation history is kept. */
  function close() {
    stop();
    setOpen(false);
  }

  function restart() {
    stop();
    try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    setHeard('');
    setAnswer('');
    setSources([]);
    setSuggestions([]);
    setDraft('');
    setPriv(false);
    spoken.current = null;
    ctxRef.current = {};
    setError(null);
    settled.current = 0;
  }

  function changeLang(l: Lang) {
    setLang(l);
    langRef.current = l;
    if (statusRef.current === 'LISTENING' || statusRef.current === 'CONNECTING') stop(); // ask again in the new language
  }

  function toggleHandsFree() {
    const on = !handsFreeRef.current;
    setHF(on);
    if (!on) {
      if (statusRef.current === 'LISTENING' || statusRef.current === 'CONNECTING') { abortListening(); clearTimers(); setStatus(settled.current ? 'ANSWERED' : 'IDLE'); }
      return;
    }
    hfDeadline.current = Date.now() + HANDS_FREE_IDLE_MS;
    if (['IDLE', 'ANSWERED', 'ERROR'].includes(statusRef.current)) void startListening(true);
  }

  function toggleMute() {
    const m = !mutedRef.current;
    mutedRef.current = m;
    setMuted(m);
    if (m && statusRef.current === 'SPEAKING') { stopAudio(); afterAnswer(turn.current); }
  }

  useEffect(() => () => end(), []); // eslint-disable-line react-hooks/exhaustive-deps
  // keep the latest transcript / answer line in view inside the scrolling body
  useEffect(() => { const b = bodyRef.current; if (b && (heard || answer)) b.scrollTop = b.scrollHeight; }, [heard, answer, sources]);

  // ---- moving the panel and the floating button (mouse, touch and pen via Pointer Events; keyboard on the handles)
  // Moving never touches the conversation: no restart of recognition, microphone or audio.
  const bucket = () => (typeof window === 'undefined' ? 'd' : `${window.innerWidth <= 480 ? 'm' : window.innerWidth <= 1024 ? 't' : 'd'}-${window.innerWidth > window.innerHeight ? 'l' : 'p'}`);
  const insets = useCallback(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(probe);
    const cs = getComputedStyle(probe);
    const r = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    probe.remove();
    return r;
  }, []);
  /** Keep the panel on screen: the whole panel when it fits, else at least its header. */
  const clamp = useCallback((x: number, top: number) => {
    const el = panelRef.current;
    const w = el?.offsetWidth ?? 380, h = el?.offsetHeight ?? 400;
    const s = insets();
    const minX = 8 + s.l, maxX = Math.max(minX, window.innerWidth - w - 8 - s.r);
    const minY = 8 + s.t, maxY = Math.max(minY, window.innerHeight - Math.min(h, window.innerHeight - 16 - s.t - s.b) - 8 - s.b);
    return { x: Math.round(Math.min(Math.max(x, minX), maxX)), y: Math.round(Math.min(Math.max(top, minY), maxY)) };
  }, [insets]);
  const save = useCallback((pt: { x: number; y: number } | null) => {
    try {
      if (pt) localStorage.setItem(`${POS_KEY}:${bucket()}`, JSON.stringify({ ...pt, w: window.innerWidth, h: window.innerHeight }));
      else localStorage.removeItem(`${POS_KEY}:${bucket()}`);
    } catch { /* storage may be blocked */ }
  }, []);
  const announce = (msg: string) => { setSaid(''); requestAnimationFrame(() => setSaid(msg)); };

  // restore the saved position for this kind of screen, rescaled if the screen size changed
  useEffect(() => {
    const onResize = () => {
      setMobile(window.innerWidth <= 480);
      setPos(() => {
        try {
          const raw = localStorage.getItem(`${POS_KEY}:${bucket()}`);
          if (!raw) return null;
          const v = JSON.parse(raw) as { x: number; y: number; w: number; h: number };
          return clamp((v.x / (v.w || window.innerWidth)) * window.innerWidth, (v.y / (v.h || window.innerHeight)) * window.innerHeight);
        } catch { return null; }
      });
      setPillY(() => { try { const v = Number(localStorage.getItem(`${PILL_KEY}:${bucket()}`)); return v > 0 ? Math.min(Math.max(v, 72), window.innerHeight - 72) : null; } catch { return null; } });
    };
    onResize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => { window.removeEventListener('resize', onResize); window.removeEventListener('orientationchange', onResize); };
  }, [clamp]);
  // keep it on screen when it grows (captions) or shrinks (minimised)
  useEffect(() => { if (open && pos) setPos((cur) => (cur ? clamp(cur.x, cur.y) : cur)); }, [open, heard, answer, error, minimized, clamp]); // eslint-disable-line react-hooks/exhaustive-deps

  /** After a move, step clear of the chat button, WhatsApp button and other floating widgets. */
  const avoidOverlap = useCallback((pt: { x: number; y: number }) => {
    const el = panelRef.current;
    if (!el) return pt;
    const w = el.offsetWidth, h = el.offsetHeight;
    let { x, y: top } = pt;
    for (let pass = 0; pass < 3; pass++) {
      const hit = [...document.querySelectorAll<HTMLElement>('[data-floating-widget]')].map((n) => n.getBoundingClientRect()).find((r) => r.width && r.left < x + w && r.right > x && r.top < top + h && r.bottom > top);
      if (!hit) break;
      const above = hit.top - h - 8, left = hit.left - w - 8;
      if (above >= 8) top = above; else if (left >= 8) x = left; else top = hit.bottom + 8;
      ({ x, y: top } = clamp(x, top));
    }
    return { x, y: top };
  }, [clamp]);

  const isHandle = (t: HTMLElement) => !!t.closest('[data-drag-handle]') || !t.closest('button,a,select,input,textarea,label');
  function onDragStart(e: React.PointerEvent<HTMLElement>) {
    if (embedded || !isHandle(e.target as HTMLElement)) return; // controls stay clickable
    const r = panelRef.current?.getBoundingClientRect();
    if (!r) return;
    drag.current = { sx: e.clientX, sy: e.clientY, x: r.left, y: r.top, id: e.pointerId, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
    setDragging(true);
  }
  function onDragMove(e: React.PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (mobile) { setSheetDy(dy); return; } // bottom sheet: vertical gesture only
    setPos(clamp(d.x + dx, d.y + dy));
  }
  function onDragEnd(e: React.PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (mobile) {
      const dy = e.clientY - d.sy;
      setSheetDy(0);
      if (dy < -40) { setMinimized(false); setSheet((s) => (s === 'min' ? 'normal' : 'full')); }
      else if (dy > 40) setSheet((s) => { if (s === 'full') return 'normal'; setMinimized(true); return 'min'; });
      return;
    }
    if (!d.moved) return;
    setPos((cur) => { const next = cur ? avoidOverlap(cur) : cur; save(next); return next; });
    announce(T[langRef.current].moved);
  }
  function resetPos() {
    setPos(null);
    save(null);
    setSheet('normal');
    setMinimized(false);
    announce(T[langRef.current].reset);
  }
  function onHandleKey(e: React.KeyboardEvent<HTMLElement>) {
    if (embedded) return;
    // only the header itself or a drag handle moves the panel (arrow keys on other buttons do their normal thing)
    if (e.target !== e.currentTarget && !(e.target as HTMLElement).closest('[data-drag-handle]')) return;
    if (e.key === 'Home') { e.preventDefault(); resetPos(); return; }
    const step = e.shiftKey ? 80 : 20;
    const dir = { ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] }[e.key];
    if (!dir) return;
    e.preventDefault();
    if (mobile) { if (dir[1] < 0) { setMinimized(false); setSheet((s) => (s === 'min' ? 'normal' : 'full')); } else if (dir[1] > 0) setSheet((s) => { if (s === 'full') return 'normal'; setMinimized(true); return 'min'; }); return; }
    const r = panelRef.current?.getBoundingClientRect();
    if (!r) return;
    const next = clamp(r.left + dir[0], r.top + dir[1]);
    setPos(next);
    save(next);
    announce(T[langRef.current].moved);
  }

  // floating button: drag up and down along the left edge; a tap (< 6 px) still opens / closes
  function onPillDown(e: React.PointerEvent<HTMLButtonElement>) {
    pillDrag.current = { sy: e.clientY, y: e.currentTarget.getBoundingClientRect().top, id: e.pointerId, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPillMove(e: React.PointerEvent<HTMLButtonElement>) {
    const d = pillDrag.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = e.clientY - d.sy;
    if (!d.moved && Math.abs(dy) <= 6) return;
    d.moved = true;
    const s = insets();
    setPillY(Math.min(Math.max(d.y + dy, 8 + s.t), window.innerHeight - 64 - s.b));
  }
  function onPillUp(e: React.PointerEvent<HTMLButtonElement>) {
    const d = pillDrag.current;
    pillDrag.current = null;
    if (!d || d.id !== e.pointerId) return;
    if (d.moved) {
      suppressClick.current = true;
      setPillY((v) => { if (v !== null) try { localStorage.setItem(`${PILL_KEY}:${bucket()}`, String(Math.round(v))); } catch { /* ignore */ } return v; });
      announce(T[langRef.current].moved);
    }
  }
  function onPillKey(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const top = e.currentTarget.getBoundingClientRect().top + (e.key === 'ArrowUp' ? -1 : 1) * (e.shiftKey ? 80 : 20);
    const v = Math.min(Math.max(top, 8), window.innerHeight - 64);
    setPillY(v);
    try { localStorage.setItem(`${PILL_KEY}:${bucket()}`, String(Math.round(v))); } catch { /* ignore */ }
    announce(T[langRef.current].moved);
  }
  const busy = status === 'PROCESSING';
  const listening = status === 'LISTENING';
  const panel = (
    <section
      ref={panelRef}
      aria-label="BJC AI Voice Assistant"
      data-testid="voice-panel"
      data-minimized={minimized ? 'true' : 'false'}
      style={embedded ? undefined : mobile
        ? { left: 0, right: 0, bottom: 0, top: 'auto', maxHeight: sheet === 'full' ? 'calc(100dvh - 24px)' : 'calc(100dvh - 140px)', transform: sheetDy ? `translateY(${Math.max(-120, sheetDy)}px)` : undefined, paddingBottom: 'env(safe-area-inset-bottom)' }
        : { maxHeight: 'calc(100dvh - 140px)', ...(pos ? { left: pos.x, top: pos.y, bottom: 'auto', right: 'auto' } : {}) }}
      className={`${embedded ? 'card mx-auto max-w-xl' : mobile ? 'fixed z-[60] flex w-full flex-col rounded-t-2xl border border-line bg-surface shadow-2xl' : `fixed bottom-36 left-4 z-[60] flex w-[min(92vw,380px)] flex-col md:bottom-24 rounded-2xl border border-line bg-surface shadow-2xl ${dragging ? 'ring-2 ring-gold' : ''}`} overflow-hidden`}
    >
      {!embedded && mobile && <div aria-hidden className="flex justify-center bg-navy pt-2"><span className="h-1.5 w-12 rounded-full bg-white/50" /></div>}
      <header
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
        onPointerCancel={onDragEnd}
        onKeyDown={onHandleKey}
        onDoubleClick={(e) => { if (!embedded && isHandle(e.target as HTMLElement)) resetPos(); }}
        tabIndex={embedded ? undefined : 0}
        role={embedded ? undefined : 'group'}
        aria-label={embedded ? undefined : `${T[lang].moveLabel}. ${T[lang].drag}`}
        title={embedded ? undefined : T[lang].drag}
        data-testid="voice-header"
        className={`flex shrink-0 items-center gap-2 bg-navy px-3 py-3 text-white ${embedded ? '' : 'cursor-grab touch-none select-none active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-gold'}`}
      >
        {!embedded && <span aria-hidden data-drag-handle className="-ml-1 px-1 text-lg leading-none text-white/60" title={T[lang].drag}>⋮⋮</span>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={college.logoSrc} alt="" width={36} height={36} draggable={false} className="h-9 w-9 rounded-full bg-white" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">BJC AI Voice Assistant</p>
          <p className="text-xs text-white/70">Voice + text · {LANG_LABEL[lang]} · <span data-testid="voice-status">{CHIP[lang][status] ?? status}</span></p>
        </div>
        {!embedded && (
          <>
            <button type="button" data-drag-handle data-testid="voice-move" aria-label={T[lang].moveLabel} title={T[lang].drag} className="cursor-grab touch-none rounded-full px-1.5 text-base text-white/80 hover:text-white active:cursor-grabbing">⇅</button>
            <button type="button" onClick={resetPos} aria-label={T[lang].resetBtn} title={T[lang].resetBtn} data-testid="voice-reset" className="rounded-full px-1.5 text-base text-white/80 hover:text-white">↺</button>
            <button type="button" onClick={() => { setMinimized((v) => !v); if (mobile) setSheet((s) => (s === 'min' ? 'normal' : 'min')); }} aria-label={minimized ? T[lang].expand : T[lang].min} aria-expanded={!minimized} title={minimized ? T[lang].expand : T[lang].min} data-testid="voice-minimize" className="rounded-full px-1.5 text-lg leading-none text-white/80 hover:text-white">{minimized ? '▢' : '–'}</button>
            <button type="button" onClick={close} aria-label={T[lang].close} title={T[lang].close} className="rounded-full px-1.5 text-lg text-white/80 hover:text-white">×</button>
          </>
        )}
      </header>
      <span className="sr-only" aria-live="polite" data-testid="voice-announce">{said}</span>
      {/* body scrolls (right-side scrollbar); the conversation controls stay fixed at the bottom */}
      <div ref={bodyRef} tabIndex={embedded ? undefined : 0} aria-label="Voice assistant conversation" data-testid="voice-body" className={`${!embedded && minimized ? 'hidden' : 'flex'} ${embedded ? '' : 'bjc-scroll min-h-0 flex-1'} flex-col items-center gap-3 px-5 py-5 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold`} aria-hidden={!embedded && minimized ? true : undefined}>
        <div className="relative grid h-28 w-28 shrink-0 place-items-center">
          <span aria-hidden className={`absolute inset-0 rounded-full ${status === 'LISTENING' ? 'animate-ping bg-gold/30' : status === 'SPEAKING' ? 'animate-pulse bg-maroon/25' : busy ? 'animate-spin border-4 border-gold/40 border-t-gold' : ''}`} />
          <span aria-hidden className="relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-gold-100 to-white text-5xl shadow-inner dark:from-gold/30 dark:to-navy">👩‍💼</span>
        </div>
        {/* microphone: red only while listening; level bars only while listening */}
        <div className="flex shrink-0 items-center gap-2">
          <span role="img" data-testid="voice-mic" data-on={listening ? 'true' : 'false'} aria-label={listening ? BTN[lang].mic : BTN[lang].micOff} className={`grid h-7 w-7 place-items-center rounded-full text-sm ${listening ? 'bg-red-600 text-white' : 'bg-line text-muted grayscale'}`}>🎙</span>
          <div className="flex h-3 w-32 items-end justify-center gap-0.5" aria-hidden>
            {Array.from({ length: 12 }, (_, i) => <span key={i} className={`w-2 rounded-sm transition-all duration-75 ${listening && level * 12 > i ? 'bg-red-500' : 'bg-line'}`} style={{ height: `${4 + (i % 4) * 2}px` }} />)}
          </div>
        </div>
        <p role="status" aria-live="polite" data-testid="voice-status-text" className={`min-h-[2.5rem] text-sm ${status === 'ERROR' ? 'text-maroon' : 'text-heading'}`}>{status === 'ERROR' && error ? error : STATUS_TEXT[lang][status]}</p>

        <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Language">
          {(Object.keys(LANG_LABEL) as Lang[]).map((l) => (
            <button key={l} type="button" onClick={() => changeLang(l)} aria-pressed={lang === l} className={`rounded-full px-3 py-1 text-xs ${lang === l ? 'bg-navy text-white dark:bg-gold dark:text-navy-950' : 'border border-line text-muted hover:text-heading'}`}>{LANG_LABEL[l]}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted" title={BTN[lang].handsFreeHint}>
          <input type="checkbox" role="switch" checked={handsFree} onChange={toggleHandsFree} data-testid="voice-handsfree" className="accent-maroon" />
          {BTN[lang].handsFree}
          <span className="sr-only">{BTN[lang].handsFreeHint}</span>
        </label>
        {(heard || answer) && (
          <div className="w-full space-y-2 rounded-xl bg-bg p-3 text-left text-sm" aria-label="Captions" data-testid="voice-captions">
            {heard && <p><span className="text-xs font-semibold uppercase text-muted">You</span><br />{heard}</p>}
            {answer && <p><span className="text-xs font-semibold uppercase text-muted">Assistant</span>{priv && <span className="ml-2 text-[10px] font-semibold uppercase text-maroon dark:text-gold" title="From your own records; not saved in the conversation history">🔒 Private</span>}<br /><span className="whitespace-pre-wrap">{answer}</span></p>}
            {sources.length > 0 && <p className="text-xs text-muted">Sources: {sources.map((s, i) => <Link key={s.href + i} href={s.href} className="mr-2 underline">{s.label}</Link>)}</p>}
          </div>
        )}
        {suggestions.length > 0 && !['LISTENING', 'PROCESSING', 'REVIEW'].includes(status) && (
          <div className="flex flex-wrap justify-center gap-1.5" aria-label="Suggested follow-ups" data-testid="voice-suggestions">
            {suggestions.map((q) => <button key={q} type="button" onClick={() => { stopAudio(); void ask(q); }} className="rounded-full border border-navy/30 px-3 py-1 text-xs text-navy dark:border-white/30 dark:text-white">{q}</button>)}
          </div>
        )}
        {/* confirm or correct what was heard (REVIEW), or type instead of speaking */}
        <form onSubmit={sendTyped} className="flex w-full gap-2" data-testid="voice-typed">
          <label className="sr-only" htmlFor="voice-draft">{BTN[lang].type}</label>
          <input id="voice-draft" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={BTN[lang].type} maxLength={600} autoComplete="off" className={`input flex-1 py-2 text-sm ${status === 'REVIEW' ? 'ring-2 ring-gold' : ''}`} />
          <button className="btn-primary px-3 py-2 text-sm" disabled={!draft.trim() || busy}>{BTN[lang].send}</button>
        </form>
        <p className="text-[10px] leading-4 text-muted">
          AI assistant, not a person. Answers come only from verified college information; it never promises seats or ranks.
          {voiceKind === 'browser' && ' Using this device’s voice.'}{latency !== null && ` Answered in ${(latency / 1000).toFixed(1)} s.`}
        </p>
      </div>
      <div className={`${!embedded && minimized ? 'hidden' : 'block'} shrink-0 border-t border-line bg-surface px-4 py-3`} data-testid="voice-footer">
        {!supported ? (
          <p className="text-center text-sm text-muted">Voice conversations need Chrome, Edge or Safari. <Link href="/" className="underline">Use the chat assistant</Link> instead.</p>
        ) : (
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Conversation controls">
            {listening
              ? <button type="button" onClick={doneSpeaking} data-testid="voice-done" className="btn-primary px-5 py-2.5">✓ {BTN[lang].done}</button>
              : <button type="button" onClick={askQuestion} disabled={status === 'CONNECTING'} data-testid="voice-ask" className="btn-primary px-5 py-2.5 disabled:opacity-40">🎙 {BTN[lang].ask}</button>}
            <button type="button" onClick={stop} disabled={!['CONNECTING', 'LISTENING', 'PROCESSING', 'SPEAKING'].includes(status)} data-testid="voice-stop" className="btn-outline px-4 py-2.5 disabled:opacity-40">⏹ {BTN[lang].stop}</button>
            {!embedded && <button type="button" onClick={close} className="btn-outline px-4 py-2.5">✕ Close</button>}
            <button type="button" onClick={toggleMute} aria-pressed={muted} className="btn-outline px-4 py-2.5">{muted ? '🔇 Unmute' : '🔊 Mute'}</button>
            {answer && <button type="button" onClick={replay} disabled={['CONNECTING', 'LISTENING', 'PROCESSING'].includes(status)} data-testid="voice-replay" className="btn-outline px-4 py-2.5 disabled:opacity-40">↺ {BTN[lang].replay}</button>}
            {!embedded && mobile && <button type="button" onClick={() => { setMinimized(false); setSheet((v) => (v === 'full' ? 'normal' : 'full')); }} aria-pressed={sheet === 'full'} className="btn-outline px-4 py-2.5">⤢ {BTN[lang].full}</button>}
            {(heard || answer) && <button type="button" onClick={restart} className="px-2 py-2.5 text-xs text-muted underline">Clear conversation</button>}
          </div>
        )}
      </div>    </section>
  );

  if (embedded) return panel;
  if (pathname === '/voice-assistant') return null; // the page shows the agent itself
  return (
    <>
      {open && panel}
      <button
        type="button"
        data-testid="voice-pill"
        onPointerDown={onPillDown}
        onPointerMove={onPillMove}
        onPointerUp={onPillUp}
        onPointerCancel={onPillUp}
        onKeyDown={onPillKey}
        onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } if (open) close(); else { setMinimized(false); setOpen(true); } }}
        aria-expanded={open}
        aria-describedby="voice-pill-hint"
        style={pillY !== null ? { top: pillY, bottom: 'auto' } : undefined}
        className="fixed bottom-20 left-4 z-40 flex h-14 touch-none select-none items-center gap-2 rounded-full bg-maroon px-4 md:bottom-6 md:left-6 font-semibold text-white shadow-lg transition hover:brightness-110"
      >
        <span aria-hidden>🎙️</span> {open ? T[lang].pillClose : T[lang].pill}
      </button>
      <span id="voice-pill-hint" className="sr-only">{T[lang].pillHint}</span>
    </>
  );
}
