# AI Voice Assistant & Chat Agent: implementation report

Date: 11 December 2026. The work is built into the existing website, the parent/student app and the CRM. Nothing runs as a separate demo.

## What was already there (Phase 1 inspection)

- **Website chat** (`components/ChatWidget.tsx` → `/api/assistant` → `lib/assistant/session.ts`). It uses Claude with tools (fee calculator, visit booking, BSAT, handoff). When no AI key is configured it falls back to keyword RAG over the CMS content (`lib/rag`).
- **Voice agent** (`components/VoiceAgent.tsx` → `/api/voice/turn`). It uses the browser's speech recognition, Gemini for answers, and Azure or browser text-to-speech. Strict turn-taking was added in December.
- **Staff assistant** (`/crm/college-assistant`, `lib/staffAssistant`). It is rule-based, scoped by role and audited.
- **What was missing:** answers for signed-in students and parents, Tenglish and typo understanding, follow-up context, suggestions, copy/regenerate/stop, a way to correct the transcript, and Replay.

## What was built

| Area | What it does | Where |
|---|---|---|
| Query understanding | Fixes spelling and speech-recognition slips (sun→son, attandance, yestarday) and removes repeated words. Converts Telugu and Hindi typed in English letters ("Na son attendance entha?"). Detects language, including Tenglish → reply in Telugu. Picks out the intent, date, subject and child name. Resolves follow-ups ("and maths?", "what about Wednesday", "How many marks did he get?"). Scores its confidence. | `lib/assistant/nlu.ts` |
| Personal answers (student / parent) | Covers attendance (a day or a range, with the teacher's remark), absence reason, timetable, homework, marks (latest test, rank, by subject), progress, fee dues, upcoming tests, notices, class teacher / mentor, and study material. | `lib/assistant/personal.ts` |
| Privacy | Identity comes only from the session cookie. A parent sees only the children linked to their phone. A child named in the question is matched only against those children, so "Meena's attendance" from another parent gets "I can only show records for Nikhil". The DPDP consent must be accepted first. Pending sign-ups and applicants see no records. Students never see fees. Every read is written to `ai_query_audit`. Private questions and answers are **not saved** in the chat transcript, so they never reach counsellors on handoff, the LLM history, or a reload on a shared phone. | same |
| Saying what it understood | When it changed words, the answer begins with "I read X as Y". If every word had to be rewritten, it asks "Did you mean …?" before opening any record. | same |
| Clarification | If a parent with two children doesn't say which one, it asks "Which child do you mean?" and offers each child as a chip. If staff ask "What is the attendance?", it asks whether they mean students' attendance or their own. | personal.ts, staffAssistant/parse.ts |
| Public answers | Follow-ups keep the topic: "What documents are required?" after asking about admissions. Spelling fixes also feed the search. Questions that only match generic words ("Does the college have a swimming pool?") now get the honest "not found" message instead of an unrelated FAQ. | session.ts, lib/rag/index.ts |
| Suggestions | Follow-up chips after each answer. Opening chips come from real records (today's attendance status, homework due, next test, latest marks, new notices) through `/api/assistant/suggest`. Visitors get admission topics. At most four. | personal.ts, ChatWidget |
| Chat UI | Copy, Listen (read aloud), Regenerate, Stop generation, voice typing (the words land in the text box so you can correct them before sending, EN/తె/हि), a "read every answer aloud" toggle, a "🔒 Private" badge, a "Signed in as parent" header, Clear. It is also shown inside the parent/student app now. | components/ChatWidget.tsx, app/app/(authed)/layout.tsx |
| Voice UI | Unclear speech gets the agreed wording ("క్షమించండి, మీరు చెప్పింది సరిగ్గా అర్థం కాలేదు. మరొకసారి చెప్పగలరా?" / "Sorry, I couldn't understand that clearly. Could you repeat?"). With mid confidence (0.40–0.65) the transcript is shown for you to confirm or correct, and nothing is sent until then. Repeated words are removed. There is a type-or-correct box, a Replay button, follow-up chips and a full-screen button on phones. Answers are spoken in the language they are written in. Strict turn-taking is unchanged. | components/VoiceAgent.tsx, lib/voice/turnTaking.ts |
| Staff | `/crm/college-assistant` now also answers, always scoped to what the user may see. **Teachers:** "Show my assigned classes", "today's / tomorrow's timetable", "my leave status", "Show attendance summary" (their own batches), "Show pending assignments" (submissions waiting for review), "Generate class report" (average % by batch and subject). **Principal / management:** "How many students are enrolled?", "What is the attendance percentage?" (today, last 30 days, by batch, number below 75%), "Show department performance", "Show admission statistics" (enquiries by status, new this month). Admissions data is refused for roles without access to leads. | lib/staffAssistant |

## Tests

Automated:
- `lib/assistant/nlu.test.ts` and `personal.test.ts` cover every example in the brief: typo correction, Tenglish to Telugu, follow-ups, a visitor being sent to sign in, the wrong child name, a forged child key from the browser, two children, no consent, pending and applicant profiles, students and fees, low confidence, and the audit row.
- `lib/rag/rag.test.ts` covers the swimming-pool not-found case. `lib/voice/turnTaking.test.ts` covers the wording, review and dedupe. `lib/staffAssistant/parse.test.ts` covers the new staff questions.
- All 375 unit tests pass. `lib/brochure.test.ts` had been failing since commit 6369d47 (it still expected 8 Why Bhargava items after 09 and 10 were added); the test was updated to 10.
- `tests/e2e/voice-turn-taking.spec.ts` passes against the local production build (it uses a fake recogniser).

Manual checks in Chrome (local production build, demo parent of Nikhil Murthy):

| # | Feature | Expected | Actual | Result |
|---|---|---|---|---|
| 1 | Visitor asks "my sun attandance yestarday" | Sign-in prompt, no data | Sign-in prompt with link | Pass |
| 2 | Parent before consent | Privacy notice, no data | "Please accept the privacy notice" | Pass |
| 3 | Opening chips | From real records | "Marks: Chrome test: Physics unit test" | Pass |
| 4 | "my sun attandance yestarday" | Child's attendance yesterday, correction stated | "I read … as my son attendance yesterday", "No attendance recorded on 10 Dec" | Pass |
| 5 | "This month's attendance" chip | Real summary | 100%, 11 days (matches the app home) | Pass |
| 6 | "How many marks did he get?" | Latest marks for that child | 58/100, rank 3 of 3 (matches the app) | Pass after fix (it had inherited "last 30 days") |
| 7 | "Na son attendance entha?" | Telugu reply | Telugu reply with real numbers | Pass |
| 8 | Pending fees | Real dues | ₹84,500 due 19 Dec (matches the app) | Pass |
| 9 | "What is Meena's attendance?" | Refused, nothing shown | "I can only show records for Nikhil" | Pass |
| 10 | Homework, class teacher, exams, notices | From records | All correct and honest when empty | Pass |
| 11 | "What is the NEET fee?" while signed in | Public fee table, not personal | Fee table | Pass |
| 12 | Telugu "ఈ రోజు టైమ్‌టేబుల్ ఏమిటి?" | Timetable | Failed at first (zero-width joiner), fixed and unit-tested | Pass after fix (re-checked by unit test only) |
| 13 | Voice panel: typed "naa abbayi marks entha" | Telugu spoken answer, private badge, Telugu chips | As expected | Pass |
| 14 | Reload after private answers | Private answers not restored | Not restored | Pass |
| 15 | Public follow-up: admissions → "What documents are required?" | Admission documents | Admission documents | Pass after fix |
| 16 | "Does the college have a swimming pool?" | Honest "not found" | "I couldn't find verified information…" | Pass after fix |

| 17 | Visitor: "What is the NEET fee for my son?", "My son wants to join MPC, what are the fees?", "When is the BSAT exam for my daughter?" | Admission answers, no sign-in wall | First release showed the sign-in prompt; fixed in ffe78a8. Now answers with the fee table, programs and BSAT | Pass after fix (checked live) |
| 18 | Phone width 360×740 (Playwright): website chat, voice sheet, parent app with chat open | Nothing squeezed or overlapping | Input rows fit; voice sheet shows every button; the chat button sits above the app's bottom bar. It covered the last link on the app home, so more bottom padding was added and re-checked | Pass after fix |
| 19 | Staff questions on local data, as the principal and as a teacher (V. Naresh) | Real counts, scoped by role | Principal: 33 students, 93.5% attendance over 30 days, 241 enquiries by status. Teacher: only their 13 students and 2 classes, today's 4 periods, admissions refused | Pass |

**Live production check (bhargava-junior-college.vercel.app, after ffe78a8):** checked as a visitor. The three prospective-parent questions get public answers. "my son attendance today" gets the sign-in prompt. "Does the college have a swimming pool?" gets "not found". The admissions follow-up keeps its topic, and `/api/assistant/suggest` returns the visitor chips. A signed-in personal question was **not** run on production: production sign-in needs real QA credentials, and I don't sign in to the live site. That path was tested on the local build and in unit tests.

**Not tested (needs a person or a device):**
- Real spoken Telugu, English and mixed speech.
- Background noise, Bluetooth headsets, Android and iPhone microphones.
- Slow internet.
- The mid-confidence review step with a real recogniser.
- Live AI answers (Claude or Gemini). No AI key is set locally, so every public answer above came from the keyword knowledge base.

## What is not done, and why

- **Streaming responses:** not added. Personal answers are built instantly from records, and public answers are short. Stop and the typing indicator work.
- **Server speech-to-text** (accent handling, real noise reduction, reliable Telugu-English mixed recognition): needs a cloud STT key (Azure Speech or Google Cloud Speech). Recognition still uses the browser. The browser's own noise suppression and echo cancellation are on.
- **Male / female Telugu voice choice:** Azure has both, but it needs `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`. Without them the device's voice is used.
- **Semantic (vector) search:** needs an embeddings key (`VOYAGE_API_KEY`). Retrieval is BM25 keyword search with typo correction and Telugu/Hindi expansion.

## Credentials still needed

| Key | For |
|---|---|
| `OPENROUTER_API_KEY` with credit, or `ANTHROPIC_API_KEY` | AI-written public answers in chat (otherwise the keyword knowledge base answers) |
| `GOOGLE_AI_STUDIO_API_KEY` (set in Vercel) | Voice public answers |
| `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION` | Natural neural voices (Telugu, English, Hindi; female and male) |
| Azure Speech or Google Cloud Speech-to-Text | Server-side recognition for accents, noise and mixed language |
| `VOYAGE_API_KEY` | Semantic search over the knowledge base |
