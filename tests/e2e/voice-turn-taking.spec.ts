import { expect, test, type Page } from '@playwright/test';

/**
 * Strict turn-taking for the BJC AI Voice Assistant: one question → one answer → stop.
 * The browser's speech recogniser and speech synthesis are replaced by scripted fakes so the test can prove,
 * mechanically, that the microphone is never listening while the assistant speaks, nothing is said unasked, and
 * each question makes exactly one /api/voice/turn request. The answers come from the real server.
 */
test.use({ permissions: ['microphone'], launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

type Ev = [string, number, string?];
declare global {
  interface Window { __v: { log: Ev[]; loud: boolean; rec: null | { lang: string; say: (t: string, c: number) => void } } }
}

async function fakes(p: Page) {
  await p.addInitScript(() => {
    const v: Window['__v'] = { log: [], loud: false, rec: null };
    window.__v = v;
    const now = () => performance.now();
    // recogniser: only delivers speech while started and not stopped (like a real microphone capture)
    class FakeRec {
      lang = ''; continuous = false; interimResults = false;
      onresult: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null; onend: (() => void) | null = null;
      private live = false;
      start() { this.live = true; v.log.push(['start', now(), this.lang]); v.rec = this as never; }
      stop() { if (!this.live) return; this.live = false; v.log.push(['stop', now()]); setTimeout(() => this.onend?.(), 30); }
      abort() { const was = this.live; this.live = false; v.log.push(['abort', now()]); if (was) setTimeout(() => this.onend?.(), 0); }
      say(t: string, c: number) {
        if (!this.live) return;
        const r = Object.assign([{ transcript: t, confidence: c }], { isFinal: true });
        this.onresult?.({ resultIndex: 0, results: [r] });
      }
    }
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeRec;
    (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRec;
    // loud microphone signal while the "person" is talking (drives the voiced-duration check)
    const orig = AnalyserNode.prototype.getByteTimeDomainData;
    AnalyserNode.prototype.getByteTimeDomainData = function (buf: Uint8Array<ArrayBuffer>) { orig.call(this, buf); if (v.loud) buf[0] = 255; };
    // speech synthesis: logs speak / end; each answer "plays" for 3 s
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
      v.log.push(['speak', now(), u.text]);
      const id = setTimeout(() => { v.log.push(['speakEnd', now()]); u.onend?.(new Event('end') as SpeechSynthesisEvent); }, 3000);
      (v as unknown as { cur: number }).cur = id as unknown as number;
    };
    speechSynthesis.cancel = () => { const id = (v as unknown as { cur?: number }).cur; if (id) { clearTimeout(id); (v as unknown as { cur?: number }).cur = 0; v.log.push(['cancel', now()]); } };
  });
}

/** The person talks: loud mic for `ms`, then the recogniser hears `text`. */
async function talk(p: Page, text: string, ms = 1200, conf = 0.9) {
  await p.evaluate(() => { window.__v.loud = true; });
  await p.waitForTimeout(ms);
  await p.evaluate(([t, c]) => { window.__v.rec?.say(t as string, c as number); window.__v.loud = false; }, [text, conf]);
}
const log = (p: Page) => p.evaluate(() => window.__v.log);
const count = (l: Ev[], k: string) => l.filter((e) => e[0] === k).length;
/** No recogniser start while speaking or within 500 ms after the voice ended. */
function noListenWhileSpeaking(l: Ev[]) {
  let speakingFrom = -1;
  let quietAt = -Infinity;
  for (const [k, t] of l) {
    if (k === 'speak') speakingFrom = t;
    if ((k === 'speakEnd' || k === 'cancel') && speakingFrom >= 0) { quietAt = t; speakingFrom = -1; }
    if (k === 'start') {
      expect(speakingFrom, 'mic started while the assistant was speaking').toBe(-1);
      expect(t - quietAt, 'mic started within 500 ms of the voice ending').toBeGreaterThanOrEqual(495);
    }
  }
}

test('voice: one question → one answer → silence; no self-listening; Stop; cough ignored; Telugu', async ({ browser }) => {
  test.setTimeout(180_000);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
  const p = await ctx.newPage();
  await fakes(p);
  const turns: string[] = [];
  const tts: string[] = [];
  p.on('request', (r) => { if (r.url().includes('/api/voice/turn')) turns.push(r.postData() ?? ''); if (r.url().includes('/api/voice/tts')) tts.push(r.url()); });
  await p.route('**/api/voice/tts', (r) => r.fulfill({ status: 404, body: '' })); // use the (fake) browser voice
  await p.goto('/about', { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => {
    const w = window as unknown as { __tracks: MediaStreamTrack[] };
    w.__tracks = [];
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { const s = await orig(c); w.__tracks.push(...s.getTracks()); return s; };
  });
  const liveTracks = () => p.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.filter((t) => t.readyState === 'live').length);

  // 1. Opening the panel says nothing and does not listen
  await p.getByRole('button', { name: /Voice assistant/ }).click();
  const panel = p.locator('section[aria-label="BJC AI Voice Assistant"]');
  const status = panel.getByTestId('voice-status');
  await expect(status).toHaveText('Ready');
  await p.waitForTimeout(2000);
  let l = await log(p);
  expect(count(l, 'speak') + count(l, 'start') + turns.length + tts.length).toBe(0);
  await expect(panel.getByTestId('voice-mic')).toHaveAttribute('data-on', 'false');

  // 2. Ask → exactly one answer → Answered, mic off
  await panel.getByTestId('voice-ask').click();
  await expect(status).toHaveText('Listening…');
  await expect(panel.getByTestId('voice-mic')).toHaveAttribute('data-on', 'true');
  expect(await liveTracks()).toBe(1);
  await talk(p, 'What are the hostel timings?');
  await expect(status).toHaveText(/Thinking…|Speaking…/, { timeout: 5000 });
  await expect(status).toHaveText('Speaking…', { timeout: 60_000 });
  expect(await liveTracks()).toBe(0); // mic released before the answer is spoken
  // the assistant's own voice reaching the microphone: there is no recogniser running to hear it
  await p.evaluate(() => window.__v.rec?.say('Students wake up at 5:30 AM', 0.95));
  await expect(status).toHaveText('Answered', { timeout: 10_000 });
  expect(turns.length).toBe(1);
  await expect(panel.getByTestId('voice-captions')).toContainText(/AM|PM|hostel/i);

  // 3. 30 s of silence: nothing said, nothing heard, nothing sent
  const before = await log(p);
  await p.evaluate(() => window.__v.rec?.say('play the next video', 0.9)); // a TV / YouTube nearby while idle
  await p.waitForTimeout(30_000);
  l = await log(p);
  expect(l.length).toBe(before.length);
  expect(turns.length).toBe(1);
  await expect(status).toHaveText('Answered');
  expect(await liveTracks()).toBe(0);

  // 4. Second question → one more answer
  await panel.getByTestId('voice-ask').click();
  await expect(status).toHaveText('Listening…');
  await talk(p, 'What are the college fees?');
  await expect(status).toHaveText('Answered', { timeout: 60_000 });
  expect(turns.length).toBe(2);

  // 5. A cough / click: no question sent; "didn't catch that" said once, then silence
  await panel.getByTestId('voice-ask').click();
  await expect(status).toHaveText('Listening…');
  await talk(p, 'hmm', 250);
  await expect(status).toHaveText('Answered', { timeout: 10_000 });
  expect(turns.length).toBe(2);
  l = await log(p);
  expect(l.filter((e) => e[0] === 'speak').at(-1)?.[2]).toMatch(/couldn't understand that clearly/);

  // 6. Stop while speaking: silent at once, mic off, nothing more
  await panel.getByTestId('voice-ask').click();
  await expect(status).toHaveText('Listening…');
  await talk(p, 'Where is the college?');
  await expect(status).toHaveText('Speaking…', { timeout: 60_000 });
  await panel.getByTestId('voice-stop').click();
  await expect(status).toHaveText('Ready');
  const afterStop = (await log(p)).length;
  await p.waitForTimeout(4000);
  expect(count((await log(p)).slice(afterStop), 'speak') + count((await log(p)).slice(afterStop), 'start')).toBe(0);
  expect(await liveTracks()).toBe(0);

  // 7. Ask while speaking: the answer stops, then (after the echo guard) it listens to the new question
  await panel.getByTestId('voice-ask').click();
  await expect(status).toHaveText('Listening…');
  await talk(p, 'What are the office timings?');
  await expect(status).toHaveText('Speaking…', { timeout: 60_000 });
  await panel.getByTestId('voice-ask').click();
  await expect(status).toHaveText('Listening…');
  await panel.getByTestId('voice-stop').click();

  // 8. Telugu: recogniser in te-IN, one answer
  await panel.getByRole('button', { name: 'తెలుగు' }).click();
  await panel.getByTestId('voice-ask').click();
  await expect(status).toHaveText('వింటోంది…');
  await talk(p, 'హాస్టల్ సమయాలు ఏమిటి', 1200, 0);
  await expect(status).toHaveText('సమాధానం ఇచ్చింది', { timeout: 60_000 });
  l = await log(p);
  expect(l.filter((e) => e[0] === 'start').at(-1)?.[2]).toBe('te-IN');
  expect(turns.length).toBe(5);

  noListenWhileSpeaking(await log(p));
  console.log(`voice turn-taking: ${turns.length} questions → ${turns.length} requests; ${count(l, 'speak')} spoken replies; ${count(l, 'start')} mic captures, none while speaking`);
  await ctx.close();
});
