import { z } from 'zod';
import { clientIp, fail, parseBody, rateLimit } from '@/lib/api';
import { azureConfigured, azureTts } from '@/lib/voice/speech';
import { geminiTts, geminiTtsConfigured } from '@/lib/voice/geminiTts';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** `fallback`: the visitor's device has no voice for this language, so a server voice is needed. */
const schema = z.object({ text: z.string().trim().min(1).max(1500), lang: z.enum(['en', 'te', 'hi']), fallback: z.boolean().optional() });

/**
 * Female voice for the voice agent and chat read-aloud. Keys stay on the server.
 * 1. Azure neural voice when AZURE_SPEECH_KEY + AZURE_SPEECH_REGION are set.
 * 2. Otherwise, only when the device has no voice for the language (e.g. Telugu on Windows): Gemini TTS.
 * 3. Otherwise 204 with `x-tts: browser`, and the page uses the device's own voice.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!rateLimit(`tts:${ip}`, 30, 60_000)) return fail('Too many requests.', 429);
  const parsed = await parseBody(req, schema);
  if ('spam' in parsed || 'error' in parsed) return fail('error' in parsed ? parsed.error : 'Bad request');
  const { text, lang, fallback } = parsed.data;
  if (azureConfigured()) {
    try {
      const audio = await azureTts(text, lang, AbortSignal.timeout(15_000));
      return new Response(audio, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store', 'x-tts': 'azure' } });
    } catch (e) {
      console.error('[voice] tts failed', (e as Error).message);
    }
  }
  if (fallback && geminiTtsConfigured()) {
    try {
      const wav = await geminiTts(text, AbortSignal.timeout(25_000));
      return new Response(wav as unknown as BodyInit, { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store', 'x-tts': 'gemini' } });
    } catch {
      /* logged in geminiTts */
    }
  }
  return new Response(null, { status: 204, headers: { 'x-tts': fallback ? 'none' : 'browser' } });
}
