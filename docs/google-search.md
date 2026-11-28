# Google Search for the AI Student Assistant

## Choice: Gemini API "Grounding with Google Search" (option a)

Checked on 28 Nov 2026 against Google's official documentation:

| Option | Status | Decision |
|---|---|---|
| (a) Gemini API – Grounding with Google Search (`tools: [{ google_search: {} }]`) | Available. Gemini 3 and newer: 5,000 free search requests per month (shared), then $14 per 1,000 search requests; default 1,500 requests/day per project (paid tier). | **Chosen.** The project already uses Gemini (`GOOGLE_AI_STUDIO_API_KEY`) for the voice assistant and question generation, so no new account or key is needed. |
| (b) Programmable Search Engine / Custom Search JSON API | "The Custom Search JSON API is closed to new customers"; existing customers must move off by 1 January 2027. | Not possible for a new integration. |
| (c) Our other LLM provider's web search | Claude (via OpenRouter) web search is not Google, and the OpenRouter key has a low credit limit. | Not used. |

## What the code does (`lib/ai/googleSearch.ts`, `lib/openbook/assistant.ts`)

- **Students only.** The Open Book AI Study Assistant and the Voice Tutor ("Explain a concept") can search. The public admission chat (`lib/assistant`) and staff assistants never call Google: college facts come only from the knowledge base.
- **Order:** Open Book passages first (with page citations). Google runs only when the books don't answer (`found = false`) or the student taps **🔍 Search Google** on an answer. The 🔍 Google toggle (on by default) turns it off.
- **Display:** two clearly labelled sections, "From BJC Open Book" and "From the web (Google)", the latter with numbered source links (new tab) and Google's Search Suggestions.
- **Key:** server-side only (`GOOGLE_AI_STUDIO_API_KEY`, Vercel Production + Preview, `.env.local`). The browser never sees it; all calls are made from server actions.

## Safety for students (15–17)

Gemini's Google Search tool has **no SafeSearch switch and no domain allow/exclude setting** (not in the docs as of 28 Nov 2026). So:

1. **Before searching:** questions about self-harm (handled by the wellbeing protocol: counsellor + helpline, no web search), adult content, gambling, piracy/"free PDF" downloads and leaked papers are refused (`unsafeQuery`).
2. **The model is instructed** to prefer education and official sources (editable allow list: ncert.nic.in, nta.ac.in, jeeadv.ac.in, nptel.ac.in, swayam.gov.in, ndl.iitkgp.ac.in, khanacademy.org, wikipedia.org, .gov.in, .ac.in, .edu …) and never to give download links for copyrighted books or papers.
3. **After searching:** if any source is on the block list (editable) or looks like an adult / gambling / piracy / leak site, the **whole web answer is withheld** and the student is told why. (Google's terms forbid modifying grounded results, so single sources are never silently removed.)
4. **Live exams:** while a student has an exam in progress, the assistant and Google search are off.

Admins edit the on/off switch, the daily limit and both lists on **Open Book › Settings › Google Search for students**.

## Limits, cost, logging

- **Per-student daily limit** (default 30 searches/day, `ob_usage` counter `web`).
- **No 24-hour cache of results.** The Gemini API Additional Terms (effective 23 Mar 2026) say developers "will not … cache … Grounded Results or Search Suggestions" and must "display the Grounded Results with the associated Search Suggestion(s) to the end user who submitted the prompt". So repeat questions are not answered from a cache; the daily limit controls cost instead. Grounded answers are kept only in that student's own chat history (allowed for display), which the student can delete.
- **Usage counter:** Open Book › Settings (Status) and Knowledge › Supabase (Integration Centre): searches today, this month, and number of students.
- **Audit:** every search is written to `ai_query_audit` (role `student`, intent `web_search` or `web_search_withheld`, result count) for staff monitoring; no other student can see it.
