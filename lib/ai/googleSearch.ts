import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { usingSupabase } from '../crm/repo';
import { getRecordStore } from '../records';
import { aiQueryAudit } from '../records/collections';
import { geminiConfigured, geminiGenerate, type Grounding } from './gemini';

/**
 * Student AI assistant: answers from the web with Gemini "Grounding with Google Search" (docs/google-search.md).
 * Students only. The public admission chat and staff assistants never call this. Gemini's Google Search tool has
 * no SafeSearch or domain setting, so protection is ours: unsafe queries are refused before any search; the model is
 * told to prefer education / official sites; if any source is on the block list, the whole web answer is withheld
 * (Google's terms forbid editing grounded results, so we never drop single sources from an answer).
 */
export const googleSearchConfigured = () => geminiConfigured('study');

const LANG_NAME = { en: 'English', te: 'Telugu', hi: 'Hindi' } as const;

/** Never searched: self-harm (the wellbeing protocol handles it), adult, gambling, piracy and leaked papers. */
const UNSAFE: [RegExp, string][] = [
  [/\b(suicid\w*|kill (my|him|her)self|self[- ]?harm|cut(ting)? myself|end my life|want to die|ఆత్మహత్య|आत्महत्या)\b/i, 'self-harm'],
  [/\b(porn\w*|xxx|nude\w*|naked|sex(y|ual)? (video|photo|chat)|onlyfans|hentai|escort\w*)\b/i, 'adult'],
  [/\b(betting|casino|gambl\w*|satta|matka|1xbet|bet365|dream11|teen ?patti|rummy)\b/i, 'gambling'],
  [/(torrent|pirat\w*|crack(ed)? (pdf|apk|software)|libgen|z-?library|sci-?hub|pdf ?drive|\bfree\b.{0,20}\b(pdf|e-?book)s?\b|\b(pdf|e-?book)s?\b.{0,20}\b(free|download)\b|\bdownload\b.{0,25}\b(book|textbook|pdf|solutions?)\b|telegram.{0,20}\b(pdf|books?)\b)/i, 'piracy'],
  [/\b(leak(ed)?|paper leak|question paper (before|leak)|answer key leak|exam leak)\b/i, 'leaked papers'],
];
export function unsafeQuery(q: string): string | null {
  for (const [re, why] of UNSAFE) if (re.test(q)) return why;
  return null;
}

const domainOf = (t: string) => t.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/\s]/)[0];
const matches = (domain: string, rule: string) => (rule.startsWith('.') ? domain.endsWith(rule) : domain === rule || domain.endsWith(`.${rule}`));
const BLOCK_WORDS = /porn|xxx|sex|casino|bet|gambl|torrent|pirat|crack|leak|warez|libgen|zlib/i;

export interface WebAnswer { text: string; sources: { title: string; url: string }[]; suggestionsHtml: string | null; queries: string[] }

export function screenSources(g: Grounding | null, block: string[]): { ok: true } | { ok: false; reason: string } {
  for (const c of g?.chunks ?? []) {
    const d = domainOf(c.title || c.uri);
    if (block.some((b) => matches(d, domainOf(b))) || BLOCK_WORDS.test(d)) return { ok: false, reason: `blocked source ${d}` };
  }
  return { ok: true };
}

/** One grounded web search for a study question. Throws on provider errors; returns null when nothing reliable / unsafe. */
export async function webStudyAnswer(question: string, lang: 'en' | 'te' | 'hi', policy: { allow: string[]; block: string[] }): Promise<{ answer: WebAnswer | null; withheld: string | null }> {
  const r = await geminiGenerate({
    system: `You help a junior-college student in India (age 15–17, Intermediate / JEE / NEET) understand a study topic, using Google Search.
- Search for and prefer education and official sources: ${policy.allow.join(', ')}. Avoid forums, piracy, "leaked paper" and adult sites.
- Teach the concept clearly with a short worked example where useful. Keep it under 250 words. Plain text; formulas with Unicode symbols.
- Never give links to download copyrighted books or papers.
- If the search finds nothing reliable, say exactly: "I couldn't find a reliable source for this." Do not guess.
- Reply in ${LANG_NAME[lang]}.`,
    turns: [{ role: 'user', text: question.slice(0, 1000) }],
    googleSearch: true,
    key: 'study',
    thinking: 'LOW',
    maxTokens: 2000,
  });
  const g = r.grounding;
  if (!g || !g.chunks.length) return { answer: null, withheld: 'no web sources' };
  const screen = screenSources(g, policy.block);
  if (!screen.ok) return { answer: null, withheld: screen.reason };
  const seen = new Set<string>();
  const sources = g.chunks.filter((c) => (seen.has(c.uri) ? false : (seen.add(c.uri), true))).slice(0, 8).map((c) => ({ title: c.title || domainOf(c.uri), url: c.uri }));
  return { answer: { text: r.text, sources, suggestionsHtml: g.suggestionsHtml, queries: g.queries }, withheld: null };
}

/** Staff monitoring: every student web search in ai_query_audit (records + the Supabase table). Other students never see it. */
export async function auditWebSearch(studentId: string, query: string, resultCount: number, intent = 'web_search') {
  const entry = { actorId: studentId.slice(0, 80), role: 'student', query: query.trim().slice(0, 500) || '(empty)', intent, resultCount, studentIds: [studentId.slice(0, 80)], at: new Date().toISOString() };
  await aiQueryAudit.put(getRecordStore(), entry).catch((e) => console.error('[google-search] audit failed', (e as Error).message));
  if (usingSupabase() && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const { error } = await sb.from('ai_query_audit').insert({ actor_id: entry.actorId, role: entry.role, query: entry.query, intent: entry.intent, result_count: entry.resultCount, student_ids: entry.studentIds, at: entry.at });
    if (error) console.error('[google-search] ai_query_audit insert failed', error.message);
  }
}
