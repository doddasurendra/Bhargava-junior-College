import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const keep = { ...process.env };
afterEach(() => { process.env = { ...keep }; vi.unstubAllGlobals(); vi.resetModules(); });
const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const grounded = (titles: string[]) => reply({ candidates: [{ content: { parts: [{ text: 'Bernoulli: P + ½ρv² + ρgh is constant along a streamline.' }] }, finishReason: 'STOP', groundingMetadata: { webSearchQueries: ['bernoulli principle example'], searchEntryPoint: { renderedContent: '<div>chips</div>' }, groundingChunks: titles.map((t, i) => ({ web: { uri: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/${i}`, title: t } })) } }] });

describe('Google Search grounding for students', () => {
  it('refuses unsafe topics before searching', async () => {
    const { unsafeQuery } = await import('./googleSearch');
    expect(unsafeQuery('Explain Bernoulli’s principle with an example')).toBeNull();
    expect(unsafeQuery('free pdf download of HC Verma')).toBe('piracy');
    expect(unsafeQuery('jee main paper leak 2027')).toBe('leaked papers');
    expect(unsafeQuery('best betting app')).toBe('gambling');
    expect(unsafeQuery('i want to end my life')).toBe('self-harm');
    expect(unsafeQuery('porn')).toBe('adult');
  });

  it('sends the google_search tool, returns numbered sources + suggestions, withholds answers citing blocked sites', async () => {
    process.env.GOOGLE_AI_STUDIO_API_KEY = 'test-key';
    let body: Record<string, unknown> = {};
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { body = JSON.parse(String(init.body)); return grounded(['ncert.nic.in', 'en.wikipedia.org']); }));
    const G = await import('./googleSearch');
    const policy = { allow: ['ncert.nic.in', '.gov.in'], block: ['libgen.is', 'pornhub.com'] };
    const ok = await G.webStudyAnswer('Explain Bernoulli’s principle', 'en', policy);
    expect(body).toMatchObject({ tools: [{ google_search: {} }] });
    expect(String((body.systemInstruction as { parts: { text: string }[] }).parts[0].text)).toContain('ncert.nic.in');
    expect(ok.answer).toMatchObject({ sources: [{ title: 'ncert.nic.in' }, { title: 'en.wikipedia.org' }], suggestionsHtml: '<div>chips</div>' });
    vi.stubGlobal('fetch', vi.fn(async () => grounded(['ncert.nic.in', 'libgen.is'])));
    expect(await G.webStudyAnswer('physics book', 'en', policy)).toEqual({ answer: null, withheld: 'blocked source libgen.is' });
    vi.stubGlobal('fetch', vi.fn(async () => grounded(['free-torrent-books.net'])));
    expect((await G.webStudyAnswer('physics book', 'en', policy)).answer).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => reply({ candidates: [{ content: { parts: [{ text: "I couldn't find a reliable source for this." }] }, finishReason: 'STOP' }] })));
    expect(await G.webStudyAnswer('obscure', 'en', policy)).toEqual({ answer: null, withheld: 'no web sources' });
  });
});
