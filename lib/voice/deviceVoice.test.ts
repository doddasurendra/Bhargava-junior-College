import { describe, expect, it, vi } from 'vitest';
import { deviceVoiceFor, langOfText } from './deviceVoice';

vi.mock('server-only', () => ({}));

const v = (name: string, lang: string) => ({ name, lang }) as SpeechSynthesisVoice;
// the voices Chrome on a typical Windows PC has: no Telugu at all
const windowsChrome = [v('Microsoft David - English (United States)', 'en-US'), v('Microsoft Zira - English (United States)', 'en-US'), v('Google UK English Female', 'en-GB'), v('Google हिन्दी', 'hi-IN')];

describe('device voice', () => {
  it('speaks in the script the answer is written in', () => {
    expect(langOfText('Fees are one lakh')).toBe('en');
    expect(langOfText('ఫీజు ఒక లక్ష')).toBe('te');
    expect(langOfText('फीस एक लाख')).toBe('hi');
  });
  it('finds a female English and a Hindi voice, and reports no Telugu voice', () => {
    expect(deviceVoiceFor('en', windowsChrome)?.name).toMatch(/Zira|Female/);
    expect(deviceVoiceFor('hi', windowsChrome)?.name).toBe('Google हिन्दी');
    expect(deviceVoiceFor('te', windowsChrome)).toBeNull();
  });
});

describe('gemini tts wav', () => {
  it('wraps 16-bit PCM in a valid WAV header', async () => {
    const { pcmToWav } = await import('./geminiTts');
    const wav = pcmToWav(new Uint8Array([1, 2, 3, 4]), 24_000);
    const d = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    expect(d.getUint32(24, true)).toBe(24_000);
    expect(d.getUint32(40, true)).toBe(4);
    expect(wav.length).toBe(48);
  });
});
