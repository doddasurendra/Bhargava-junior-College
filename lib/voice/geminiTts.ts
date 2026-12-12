import 'server-only';

/**
 * Gemini text-to-speech, the server voice used when Azure is not set up and the visitor's device has no voice
 * for the answer's language (most Windows PCs have no Telugu voice). Same key as the voice assistant
 * (GOOGLE_AI_STUDIO_API_KEY, else GEMINI_API_KEY). Model: GEMINI_TTS_MODEL, else the known TTS models, else the
 * first "tts" model the key can list. Returns a WAV file (Gemini sends raw 16-bit PCM, 24 kHz mono).
 */
const key = () => process.env.GOOGLE_AI_STUDIO_API_KEY || process.env.GEMINI_API_KEY || '';
export const geminiTtsConfigured = () => !!key() && process.env.ASSISTANT_DISABLED !== '1';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
let working: string | null = null;
let listed: string[] | null = null;

async function ttsModelsFromApi(): Promise<string[]> {
  if (listed) return listed;
  try {
    const r = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key() }, signal: AbortSignal.timeout(8_000) });
    const j = (await r.json().catch(() => null)) as { models?: { name: string; supportedGenerationMethods?: string[] }[] } | null;
    listed = (j?.models ?? []).filter((m) => /tts/i.test(m.name) && (m.supportedGenerationMethods ?? []).includes('generateContent')).map((m) => m.name.replace(/^models\//, ''));
  } catch {
    listed = [];
  }
  return listed;
}

/** WAV header around raw little-endian 16-bit PCM. */
export function pcmToWav(pcm: Uint8Array, rate = 24_000, channels = 1): Uint8Array {
  const out = new Uint8Array(44 + pcm.length);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * channels * 2, true); v.setUint16(32, channels * 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

async function once(model: string, text: string, signal?: AbortSignal) {
  const r = await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.GEMINI_TTS_VOICE || 'Kore' } } } },
    }),
    signal,
  });
  const j = (await r.json().catch(() => null)) as { error?: { message?: string }; promptFeedback?: { blockReason?: string }; candidates?: { finishReason?: string; content?: { parts?: { text?: string; inlineData?: { data?: string; mimeType?: string } }[] } }[] } | null;
  if (!r.ok) throw Object.assign(new Error(`Gemini TTS ${r.status} ${String(j?.error?.message ?? '').slice(0, 160)}`), { status: r.status });
  const part = j?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!part?.data) {
    const c = j?.candidates?.[0];
    const why = `finish=${c?.finishReason ?? '-'} block=${j?.promptFeedback?.blockReason ?? '-'} parts=${(c?.content?.parts ?? []).map((p) => (p.text ? 'text' : p.inlineData ? 'data' : '?')).join(',') || 'none'}`;
    throw Object.assign(new Error(`Gemini TTS: no audio (${why})`), { status: 204 });
  }
  const rate = Number(/rate=(\d+)/.exec(part.mimeType ?? '')?.[1] ?? 24_000);
  return pcmToWav(new Uint8Array(Buffer.from(part.data, 'base64')), rate);
}

/** Speech for `text` as WAV bytes. Throws when no model works, so the caller can fall back. */
export async function geminiTts(text: string, signal?: AbortSignal): Promise<Uint8Array> {
  const tried = new Set<string>();
  // newest first (higher version number), flash before pro (cheaper, separate quota); the old 2.5 preview last
  const ver = (m: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(m)?.[1] ?? 0) - (/pro/.test(m) ? 0.01 : 0) - (/lite/.test(m) ? 0.001 : 0);
  const candidates = async () => [...new Set([working, process.env.GEMINI_TTS_MODEL, ...(await ttsModelsFromApi()).sort((a, b) => ver(b) - ver(a)), 'gemini-2.5-flash-preview-tts'].filter((m): m is string => !!m))];
  let last: unknown = new Error('Gemini TTS: no model');
  const list = await candidates();
  console.log('[voice] gemini tts models', list.join(','));
  for (const model of list) {
    if (tried.has(model)) continue;
    tried.add(model);
    try {
      const wav = await once(model, text, signal);
      working = model;
      return wav;
    } catch (e) {
      last = e;
      const status = (e as { status?: number }).status;
      console.error('[voice] gemini tts failed', model, (e as Error).message);
      if (![204, 400, 404, 429, 500, 503].includes(status ?? 0)) break; // 429: quota is per model, try the next // quota / key: stop
    }
  }
  throw last;
}
