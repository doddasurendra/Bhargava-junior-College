'use client';
import { deviceVoiceFor, langOfText, loadVoices, LOCALE } from '@/lib/voice/deviceVoice';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { college } from '@/content/college';
import { CHIPS, GREETING, reply as localReply, type BotFacts } from '@/lib/chat/faqBot';
import { getAttribution, postJson } from '@/lib/attribution';
import { Consent, PhoneInput } from './forms';

type Line = { key: string; from: 'user' | 'bot' | 'staff' | 'system'; text: string; links?: { label: string; href: string }[]; name?: string | null; quick?: boolean; /** personal answer: shown only here, never stored */ priv?: boolean; suggestions?: string[]; /** the question that produced this answer (Regenerate) */ q?: string };
type Ctx = Record<string, unknown>;
type Opening = { role: 'visitor' | 'parent' | 'student'; name: string | null; chips: { label: string; ask: string }[] };
const MIC_LANGS = [['en-IN', 'EN'], ['te-IN', 'తె'], ['hi-IN', 'हि']] as const;
type Session = { c: string; t: string; mode: 'bot' | 'live' };
type Stage = 'bot' | 'form' | 'live' | 'closed';

type SpeechRec = { lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void };
const SESSION_KEY = 'bjc_chat';
const store = {
  get: (): Session | null => {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      return s?.c && s?.t ? { mode: 'live', ...s } : null;
    } catch {
      return null;
    }
  },
  set: (s: Session | null) => {
    try {
      if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  },
};

interface TurnResponse {
  c: string;
  t: string;
  reply: string;
  links: { label: string; href: string }[];
  fallback: boolean;
  needsConsent: boolean;
  consent: boolean;
  live: boolean;
  handoffForm: { reason: string } | null;
  suggestions?: string[];
  ctx?: Ctx;
  private?: boolean;
}

export function ChatWidget({ facts }: { facts: BotFacts }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([{ key: 'g', from: 'bot', text: GREETING.text }]);
  const [stage, setStage] = useState<Stage>('bot');
  const [session, setSession] = useState<Session | null>(null);
  const [agent, setAgent] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [needsConsent, setNeedsConsent] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [unread, setUnread] = useState(0);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastAt = useRef<string | null>(null);
  const seen = useRef(new Set<string>());
  const scroller = useRef<HTMLDivElement>(null);
  // conversation context (last intent / child / topic / language) echoed to the server; hints only
  const ctx = useRef<Ctx>({});
  const inflight = useRef<AbortController | null>(null);
  const [opening, setOpening] = useState<Opening | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [readAloud, setReadAloud] = useState(false);
  const [micLang, setMicLang] = useState<(typeof MIC_LANGS)[number][0]>('en-IN');
  const [listening, setListening] = useState(false);
  const recRef = useRef<{ stop: () => void; abort: () => void } | null>(null);

  // Opening suggestions from the signed-in user's real records (visitors get admission topics).
  useEffect(() => {
    if (!open || opening) return;
    fetch('/api/assistant/suggest').then((r) => r.json()).then((d) => d?.ok && setOpening(d as Opening)).catch(() => undefined);
  }, [open, opening]);
  useEffect(() => () => { inflight.current?.abort(); recRef.current?.abort(); if ('speechSynthesis' in window) window.speechSynthesis.cancel(); }, []);

  const saveSession = (s: Session | null) => {
    setSession(s);
    store.set(s);
  };

  // The platform bar's "AI assistant" button (and anything else) opens the chat with this event.
  useEffect(() => {
    const openChat = () => setOpen(true);
    window.addEventListener('bjc:open-chat', openChat);
    return () => window.removeEventListener('bjc:open-chat', openChat);
  }, []);

  // Restore after a reload: the server holds the transcript (both bot and live chats).
  useEffect(() => {
    const s = store.get();
    if (s) {
      setSession(s);
      setLines([]);
      if (s.mode === 'live') setStage('live');
    }
  }, []);

  // Proactive nudge after 20 s on fee and program pages (brief §5.2), once per browser session.
  useEffect(() => {
    if (open || !/^\/(fees|programs)/.test(pathname)) return;
    try {
      if (sessionStorage.getItem('bjc_chat_nudge')) return;
    } catch {
      return;
    }
    const t = setTimeout(() => {
      setNudge(true);
      try {
        sessionStorage.setItem('bjc_chat_nudge', '1');
      } catch {
        /* ignore */
      }
    }, 20_000);
    return () => clearTimeout(t);
  }, [pathname, open]);

  // Auto-scroll to the newest message unless the visitor scrolled up to read; then offer "↓ New message".
  const atBottom = useRef(true);
  const [newBelow, setNewBelow] = useState(false);
  const toBottom = (smooth = true) => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); setNewBelow(false); };
  const onScroll = () => { const el = scroller.current; if (!el) return; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; if (atBottom.current) setNewBelow(false); };
  useEffect(() => {
    const mine = lines[lines.length - 1]?.from === 'user';
    if (atBottom.current || mine) toBottom(); else setNewBelow(true);
  }, [lines, stage, typing, needsConsent]); // eslint-disable-line react-hooks/exhaustive-deps

  const poll = useCallback(async () => {
    if (!session) return;
    const q = new URLSearchParams({ c: session.c, t: session.t, ...(lastAt.current ? { after: lastAt.current } : {}) });
    const res = await fetch(`/api/chat/messages?${q}`).catch(() => null);
    if (!res) return;
    if (res.status === 404) {
      saveSession(null);
      setStage('bot');
      setLines([{ key: 'g', from: 'bot', text: GREETING.text }]);
      return;
    }
    const d = await res.json().catch(() => null);
    if (!d?.ok) return;
    setAgent(d.agent);
    if (d.status === 'closed') setStage('closed');
    else if (d.status !== 'bot' && session.mode === 'bot') {
      saveSession({ ...session, mode: 'live' });
      setStage('live');
    }
    const fresh: Line[] = [];
    for (const m of d.messages as { id: string; author: string; text: string; at: string; name: string | null }[]) {
      if (seen.current.has(m.id)) continue;
      seen.current.add(m.id);
      lastAt.current = m.at;
      fresh.push({ key: m.id, from: m.author === 'contact' ? 'user' : (m.author as Line['from']), text: m.text, name: m.name });
    }
    if (fresh.length) {
      setLines((l) => [...l.filter((x) => !x.key.startsWith('pending-')), ...fresh]);
      if (!open) setUnread((n) => n + fresh.filter((f) => f.from === 'staff').length);
    }
  }, [session, open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bot chats load their transcript once; live chats keep polling for the counsellor's replies.
  const restored = useRef(false);
  useEffect(() => {
    if (!session) return;
    if (session.mode === 'bot') {
      if (!restored.current) {
        restored.current = true;
        poll();
      }
      return;
    }
    poll();
    const id = setInterval(poll, open ? 4000 : 15000);
    return () => clearInterval(id);
  }, [session, open, poll]);

  function goLive(s: { c: string; t: string }) {
    seen.current = new Set();
    lastAt.current = null;
    restored.current = true;
    setLines([]);
    setStage('live');
    setNeedsConsent(false);
    saveSession({ c: s.c, t: s.t, mode: 'live' });
  }

  async function ask(text: string, opts: { consent?: true } = {}) {
    setLines((l) => [...l, { key: `pending-u${Date.now()}`, from: 'user', text }]);
    setTyping(true);
    setError(null);
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    let r: { ok: boolean; error?: string } & Partial<TurnResponse>;
    try {
      const res = await fetch('/api/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal, body: JSON.stringify({ c: session?.c, t: session?.t, text, ...opts, attribution: getAttribution(), ctx: ctx.current }) });
      const data = await res.json().catch(() => ({}));
      r = { ...data, ok: res.ok && data.ok !== false, error: data.error ?? (res.ok ? undefined : 'Something went wrong. Please try again.') };
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        setTyping(false);
        setLines((l) => [...l, { key: `stop${Date.now()}`, from: 'system', text: 'Stopped.' }]);
        return;
      }
      r = { ok: false, error: 'Network error. Please check your connection and try again.' };
    }
    if (inflight.current !== ctrl) return; // a newer question replaced this one
    inflight.current = null;
    setTyping(false);
    if (!r.ok || !r.c || !r.t) {
      if (r.error?.includes('counsellor now')) return poll();
      // Network or server trouble: answer locally from site content.
      const fb = localReply(text, facts);
      setLines((l) => [...l, { key: `fb${Date.now()}`, from: 'bot', text: fb.text, links: fb.links, quick: true }]);
      if (fb.intent === 'handoff') setStage('form');
      return;
    }
    const s: Session = { c: r.c, t: r.t, mode: 'bot' };
    if (!session) {
      restored.current = true;
      saveSession(s);
    }
    if (r.ctx) ctx.current = r.ctx;
    setLines((l) => [...l, { key: `b${Date.now()}`, from: 'bot', text: r.reply ?? '', links: r.links, quick: Boolean(r.fallback) && !r.private, priv: Boolean(r.private), suggestions: r.suggestions, q: text }]);
    if (readAloud) speakText(r.reply ?? '');
    setNeedsConsent(Boolean(r.needsConsent));
    if (r.live) goLive(s);
    else if (r.handoffForm) {
      setReason(r.handoffForm.reason);
      setStage('form');
    }
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || typing) return;
    setInput('');
    if (stage === 'live' && session) {
      setLines((l) => [...l, { key: `pending-${Date.now()}`, from: 'user', text }]);
      const r = await postJson('/api/chat/messages', { c: session.c, t: session.t, text });
      if (!r.ok) setError(r.error ?? 'Not sent.');
      poll();
      return;
    }
    await ask(text);
  }

  async function handoff(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const transcript = lines.filter((l) => l.from === 'user' || l.from === 'bot').map((l) => ({ from: l.from as 'user' | 'bot', text: l.text }));
    const r = await postJson<{ conversationId: string; token: string }>('/api/chat/handoff', {
      name,
      phone,
      consent,
      question: reason ?? undefined,
      transcript: session ? [] : transcript,
      c: session?.c,
      t: session?.t,
      attribution: getAttribution(),
    });
    setBusy(false);
    if (!r.ok || !r.conversationId || !r.token) return setError(r.error ?? 'Could not reach a counsellor. Please call us.');
    goLive({ c: r.conversationId, t: r.token });
  }

  /** Stop generation: cancels the pending answer. */
  function stopAnswer() {
    inflight.current?.abort();
  }

  async function copy(l: Line) {
    try {
      await navigator.clipboard.writeText(l.text);
      setCopied(l.key);
      setTimeout(() => setCopied((k) => (k === l.key ? null : k)), 1500);
    } catch {
      /* clipboard blocked */
    }
  }

  /** Reads an answer aloud (server voice when configured or when this device has no voice for the language, else this device's voice). */
  async function speakText(text: string) {
    if (!text) return;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    const lang = langOfText(text);
    const clean = text.replace(/https?:\/\/\S+/g, '').replace(/[•*_#]/g, '').replace(/₹\s?/g, 'rupees ');
    const voice = deviceVoiceFor(lang, await loadVoices());
    try {
      const res = await fetch('/api/voice/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: clean.slice(0, 1500), lang, fallback: !voice }) });
      if (res.status === 200) return void new Audio(URL.createObjectURL(await res.blob())).play().catch(() => undefined);
    } catch {
      /* fall back to the browser voice */
    }
    if (!voice || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(clean);
    u.voice = voice;
    u.lang = voice.lang || LOCALE[lang];
    u.rate = 0.97;
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(u);
  }

  /**
   * Voice input for the chat: the recognised words go into the text box (not sent), so the person can check and
   * correct the transcript before pressing Send.
   */
  function dictate() {
    if (listening) return recRef.current?.stop();
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) return setError('Voice typing needs Chrome, Edge or Safari.');
    const r = new Ctor();
    r.lang = micLang;
    r.interimResults = true;
    r.continuous = false;
    const before = input ? `${input.trim()} ` : '';
    r.onresult = (e) => {
      let t = '';
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      setInput(`${before}${t}`.replace(/\b(\w+)( \1\b)+/gi, '$1'));
    };
    r.onerror = (e) => { if (e.error === 'not-allowed') setError('Microphone is blocked for this site. Allow it in the browser settings.'); };
    r.onend = () => { setListening(false); recRef.current = null; };
    recRef.current = r;
    setError(null);
    setListening(true);
    try { r.start(); } catch { setListening(false); }
  }

  function newChat() {
    inflight.current?.abort();
    ctx.current = {};
    saveSession(null);
    restored.current = false;
    setAgent(null);
    setStage('bot');
    setNeedsConsent(false);
    setLines([{ key: 'g', from: 'bot', text: GREETING.text }]);
  }

  const lastBot = [...lines].reverse().find((l) => l.from === 'bot');
  const lastBotKey = lastBot?.key;

  if (pathname.startsWith('/crm')) return null;

  return (
    <>
      {nudge && !open && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setNudge(false);
          }}
          className="fixed bottom-[9.5rem] right-4 z-40 max-w-[220px] animate-rise rounded-2xl rounded-br-sm bg-surface px-4 py-3 text-left text-sm shadow-lg ring-1 ring-line md:bottom-24 md:right-6"
        >
          {pathname.startsWith('/fees') ? 'Questions about fees or scholarships? Ask me.' : 'Not sure which program fits? Ask me.'}
        </button>
      )}

      <button
        type="button"
        aria-label={open ? 'Close chat' : 'Ask admissions'}
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          setNudge(false);
          setUnread(0);
        }}
        data-floating-widget="chat"
        className="fixed bottom-20 right-4 z-40 flex h-14 items-center gap-2 rounded-full bg-navy pl-1.5 pr-4 text-white shadow-lg transition hover:bg-navy-800 md:bottom-6 md:right-6"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={college.logoSrc} alt="" width={44} height={44} className="h-11 w-11 rounded-full bg-white" />
        <span className="text-sm font-semibold">{open ? 'Close' : '💬 Chat assistant'}</span>
        {unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-maroon px-1 text-[11px] font-bold">{unread}</span>}
      </button>

      {open && (
        <section role="dialog" aria-label="Bhargava Admission Assistant" data-floating-widget="chat-panel" className="fixed inset-x-2 bottom-[9.5rem] z-50 flex max-h-[calc(100dvh-140px)] min-h-[320px] animate-rise resize-y flex-col overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-line md:inset-x-auto md:bottom-24 md:right-6 md:h-[560px] md:w-[380px]">
          <header className="flex shrink-0 items-center gap-3 bg-navy px-4 py-3 text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={college.logoSrc} alt="" width={36} height={36} className="h-9 w-9 rounded-full bg-white" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{stage === 'live' && agent ? agent : opening && opening.role !== 'visitor' ? 'Bhargava Assistant' : 'Bhargava Admission Assistant'}</p>
              <p className="text-xs text-white/70">{stage === 'live' ? (agent ? 'Admissions team' : 'Waiting for a counsellor…') : opening && opening.role !== 'visitor' ? `Signed in as ${opening.role} · English, తెలుగు, हिंदी` : 'Online · English, తెలుగు, हिंदी'}</p>
            </div>
            <button type="button" onClick={() => { setReadAloud((v) => !v); if ('speechSynthesis' in window) window.speechSynthesis.cancel(); }} aria-pressed={readAloud} title="Read answers aloud (voice and text together)" className="rounded-full px-2 py-1 text-sm text-white/80 hover:text-white">
              {readAloud ? '🔊' : '🔈'}
            </button>
            {(stage === 'bot' || stage === 'form') && (session || lines.length > 1) && (
              <button type="button" onClick={newChat} className="rounded-full px-2 py-1 text-[11px] text-white/80 underline hover:text-white">
                Clear
              </button>
            )}
          </header>

          <div className="relative flex min-h-0 flex-1 flex-col">
          <div ref={scroller} onScroll={onScroll} tabIndex={0} aria-label="Conversation" data-testid="chat-scroll" className="bjc-scroll min-h-0 flex-1 space-y-2 bg-bg p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold" aria-live="polite">
            {lines.map((l) => (
              <div key={l.key} className={`flex ${l.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                {l.from === 'system' ? (
                  <p className="mx-auto max-w-[90%] rounded-lg bg-gold-100 px-3 py-1.5 text-center text-xs text-navy">{l.text}</p>
                ) : (
                  <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${l.from === 'user' ? 'rounded-br-sm bg-navy text-white' : 'rounded-bl-sm bg-surface text-ink ring-1 ring-line'}`}>
                    {l.from === 'staff' && l.name && <p className="mb-0.5 text-[11px] font-semibold text-maroon dark:text-gold">{l.name}</p>}
                    {l.quick && <p className="mb-0.5 text-[10px] uppercase tracking-wider text-muted">Quick answer</p>}
                    {l.priv && <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-maroon dark:text-gold" title="Shown only to you; not saved in the chat history">🔒 Private · from your records</p>}
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{l.text}</p>
                    {l.links && l.links.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {l.links.map((k) => (
                          <Link key={k.href} href={k.href} onClick={() => setOpen(false)} className="rounded-full bg-gold-100 px-2.5 py-1 text-xs font-semibold text-navy hover:bg-gold-300">
                            {k.label} →
                          </Link>
                        ))}
                      </div>
                    )}
                    {l.from === 'bot' && l.key !== 'g' && (
                      <div className="mt-1.5 flex gap-3 text-[11px] text-muted">
                        <button type="button" onClick={() => copy(l)} aria-label="Copy answer" className="hover:text-heading">{copied === l.key ? '✓ Copied' : '⧉ Copy'}</button>
                        <button type="button" onClick={() => speakText(l.text)} aria-label="Read answer aloud" className="hover:text-heading">🔊 Listen</button>
                        {l.q && l.key === lastBotKey && !typing && (
                          <button type="button" onClick={() => ask(l.q!)} aria-label="Regenerate answer" className="hover:text-heading">↻ Regenerate</button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {stage === 'bot' && !typing && lastBot?.suggestions && lastBot.suggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Suggested follow-ups">
                {lastBot.suggestions.map((sug) => (
                  <button key={sug} type="button" onClick={() => ask(sug)} className="rounded-full border border-navy/30 bg-surface px-3 py-1 text-xs font-medium text-navy hover:border-gold dark:border-white/30 dark:text-white">
                    {sug}
                  </button>
                ))}
              </div>
            )}

            {typing && (
              <div className="flex justify-start" aria-label="Assistant is typing">
                <span className="rounded-2xl rounded-bl-sm bg-surface px-3 py-2 text-sm text-muted ring-1 ring-line">
                  <span className="inline-block animate-pulse">●●●</span>
                </span>
              </div>
            )}

            {needsConsent && stage === 'bot' && !typing && (
              <div className="rounded-xl bg-surface p-3 text-xs leading-5 text-muted ring-1 ring-line">
                <p>
                  {college.name} may contact you by call, SMS and WhatsApp about admissions and store the details you share for that purpose (DPDP Act 2023).
                </p>
                <button type="button" className="btn-primary mt-2 w-full py-2" onClick={() => ask('I agree', { consent: true })}>
                  I agree
                </button>
              </div>
            )}

            {stage === 'bot' && lines.length <= 1 && !typing && opening && opening.role !== 'visitor' && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] text-muted">{opening.role === 'parent' ? `For ${opening.name}, from today's records:` : 'From your records today:'}</p>
                <div className="flex flex-wrap gap-1.5">
                  {opening.chips.map((c) => (
                    <button key={c.label} type="button" onClick={() => ask(c.ask)} className="rounded-full border border-maroon/40 bg-surface px-3 py-1 text-xs font-medium text-maroon hover:border-gold dark:border-gold/50 dark:text-gold">
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {stage === 'bot' && lines.length <= 1 && !typing && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {CHIPS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => (c.intent === 'handoff' ? setStage('form') : ask(c.label))}
                    className="rounded-full border border-navy/30 bg-surface px-3 py-1 text-xs font-medium text-navy hover:border-gold dark:border-white/30 dark:text-white"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}

            {stage === 'form' && (
              <form onSubmit={handoff} className="space-y-2 rounded-xl bg-surface p-3 ring-1 ring-line">
                <p className="text-xs font-semibold text-heading">Connect me to a counsellor</p>
                <input className="input py-2 text-sm" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} autoComplete="name" />
                <PhoneInput value={phone} onChange={setPhone} />
                <Consent checked={consent} onChange={setConsent} />
                {error && <p className="text-xs font-medium text-maroon">{error}</p>}
                <div className="flex gap-2">
                  <button className="btn-primary flex-1 py-2" disabled={busy}>
                    {busy ? 'Connecting…' : 'Connect me'}
                  </button>
                  <button type="button" className="btn-outline py-2" onClick={() => setStage('bot')}>
                    Back
                  </button>
                </div>
              </form>
            )}

            {stage === 'closed' && (
              <div className="rounded-xl bg-surface p-3 text-center text-sm ring-1 ring-line">
                <p>This chat has ended. Thank you!</p>
                <button type="button" className="mt-2 text-xs font-semibold text-maroon underline dark:text-gold" onClick={newChat}>
                  Start a new chat
                </button>
              </div>
            )}
            {error && stage !== 'form' && <p className="text-center text-xs text-maroon">{error}</p>}
          </div>
          {newBelow && <button type="button" data-testid="chat-new-message" onClick={() => toBottom()} className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white shadow-lg dark:bg-gold dark:text-navy-950">↓ New message</button>}
          </div>

          {(stage === 'bot' || stage === 'live') && (
            <form onSubmit={send} className="flex shrink-0 gap-2 border-t border-line p-2">
              <label className="sr-only" htmlFor="chat-input">
                Message
              </label>
              <input
                id="chat-input"
                className="input py-2 text-sm"
                placeholder={stage === 'live' ? 'Message the counsellor…' : 'Ask in English, తెలుగు or हिंदी…'}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={1000}
                autoComplete="off"
              />
              {stage === 'bot' && (
                <>
                  <select aria-label="Voice typing language" value={micLang} onChange={(e) => setMicLang(e.target.value as typeof micLang)} className="w-12 shrink-0 rounded-lg border border-line bg-surface px-1 text-xs">
                    {MIC_LANGS.map(([v, lbl]) => <option key={v} value={v}>{lbl}</option>)}
                  </select>
                  <button type="button" onClick={dictate} aria-pressed={listening} aria-label={listening ? 'Stop voice typing' : 'Voice typing: speak, check the text, then send'} title="Speak; the words appear in the box so you can correct them before sending" className={`shrink-0 rounded-full px-3 py-2 text-sm ${listening ? 'animate-pulse bg-red-600 text-white' : 'border border-line text-heading'}`}>
                    🎙
                  </button>
                </>
              )}
              {typing ? (
                <button type="button" onClick={stopAnswer} className="btn-outline px-3 py-2 text-sm" aria-label="Stop generating">
                  ■ Stop
                </button>
              ) : (
                <button className="btn-primary px-4 py-2" aria-label="Send">
                  ➤
                </button>
              )}
            </form>
          )}
          {stage === 'bot' && (
            <p className="shrink-0 px-3 pb-2 text-[10px] leading-4 text-muted">
              AI assistant answering from our published information; it can make mistakes, and we never promise ranks or seats.{' '}
              <button type="button" className="underline" onClick={() => setStage('form')}>
                Talk to a person
              </button>{' '}
              or call <a href={`tel:${college.phones[0].tel}`} className="underline">{college.phones[0].display}</a>.
            </p>
          )}
        </section>
      )}
    </>
  );
}
