# Voice assistant: why it talked by itself, and the fix

Date: 2 December 2026. Files: `components/VoiceAgent.tsx` (website voice assistant, floating button + `/voice-assistant`),
`components/openbook/client.tsx` (Open Book voice tutor), `app/api/voice/turn/route.ts`, `lib/assistant/voiceGemini.ts`.

How it works: browser Web Speech API (speech-to-text) → `POST /api/voice/turn` (LLM answer from the college
knowledge base) → Azure neural voice (`/api/voice/tts`) or the browser voice. It is **not** a realtime/conversational
voice API, so there was no server-side "auto response" or turn detection to switch off. The loop was in our browser code.

## The real cause (checked against the old code, commit 6369d47)

| Suspect | Happened? | Where |
|---|---|---|
| Mic stays on while the assistant speaks (echo loop) | **YES, main cause** | `VoiceAgent.tsx:213` `r.continuous = true`, and `:241` `onend` → `r.start()` restarted recognition forever while the session was on. The mic was never off, including while the answer was playing. |
| Its own voice / TV not filtered | **YES** | `:222-228` "barge-in" kept listening during SPEAKING. The only echo check was "60 % of the words match the answer text". That misses paraphrases, partial phrases, Telugu/Hindi spellings and any TV or other person. Anything that got through stopped the answer and became a new question. |
| Any sound sent as a question | **YES** | `:229` `said.split(/\s+/).length >= 1` is always true, so every final result (one noise word, "hmm", a cough the recogniser turned into a word) called `ask()`. No minimum length, confidence or filler check. |
| Automatically listens again after an answer | **YES** | `speak()` `done()` (`:139`) and the muted branch (`:131`) set status back to LISTENING, and recognition was still running. So after every answer it took whatever it heard next (noise, TV, people) as the next question. |
| Continuous / conversational mode | **YES** (browser side) | `continuous = true` plus auto-restart, as above. Server side: not a realtime API, so nothing to switch off. |
| System prompt asks follow-ups / speaks proactively | **Partly** | The voice prompt (`voiceGemini.ts`) had no "don't ask follow-ups" rule. The shared greeting ends with "How can I help you today?". If Gemini isn't configured, the voice route falls back to the chat rules, which say "ask for missing details one at a time". Checked on live: `POST /api/voice/turn` "What are the hostel timings?" → `fallback: false` (LLM path), and that answer had no follow-up question. |
| Greeting spoken when the panel opens | No | Opening the panel only showed text. |
| Silence / short sound sent as a question | **YES** | Same as "any sound sent as a question": nothing checked duration or filler words. |
| Open Book voice tutor | Not looping, but rough | One recognition per tap, no auto-restart. But the mic button while listening called `stopSpeaking` instead of stopping recognition, there was no Stop button, no echo guard and no noise filter. |
| Student app (`/app`) | No voice assistant there | Searched: the website voice assistant is only on the public site (`app/(site)/layout.tsx`, `/voice-assistant`, knowledge-base page). The student app's voice feature is the Open Book voice tutor, fixed below. |

**In short:** the microphone was always on and auto-restarting, it listened while it spoke, and it sent every
recognised sound as a question. Its own voice and background noise became "questions", each answer triggered
the next one, and it held a conversation with itself.

A note on the echo flags: `getUserMedia({ echoCancellation, noiseSuppression, autoGainControl })` was already on,
and it is still on. But those flags apply to *our* microphone stream (the level meter), **not** to the stream the
browser's SpeechRecognition opens for itself. They help on some devices, but they are not what fixes the echo.
The fix is structural: the recogniser does not exist while the assistant is speaking.

## The fix: strict turn-taking

1. **Tap to ask** (default). "🎙 Ask a question" turns the mic on (status *Listening…*, red mic icon). Listening ends
   after 1.5 s of silence once speech started, on **Done**, after 30 s at most, or after 8 s with nothing heard.
   The mic is released at once → *Thinking…* → answer spoken and shown as text → *Answered. Tap to ask another
   question.* Then nothing more happens. The recogniser never restarts itself (`onend` only finishes the capture).
2. **Never listens while speaking.** Recognition is aborted before any audio plays (`speak()` calls
   `abortListening()` first). A new capture can start only after the voice ends **plus 500 ms**
   (`ECHO_GUARD_MS`), including when "Ask a question" interrupts an answer. Each capture has a session id, so late
   events from an old recogniser are ignored. A one-shot latch means one capture sends at most one question.
3. **Only a real question starts an answer** (`lib/voice/turnTaking.ts` → `rejectReason`):
   - empty text, filler only ("um", "hmm", "हम्म", "అ" …)
   - less than 0.7 s of voiced audio (measured from the mic level)
   - recogniser confidence under 0.4 (0 = "not reported", common for te-IN/hi-IN, is not treated as low)

   Any of these → it says once, in the chosen language: "Sorry, I didn't catch that. Tap 'Ask a question' and try
   again." Then it stops. In hands-free mode a rejected sound is ignored silently.
4. **No automatic speech.** Opening the panel shows text only. No timers that speak, no replay.
5. **AI side.** Exactly one `/api/voice/turn` request per accepted question; nothing chains a second one.
   The voice prompt now says: "Answer only the user's question, briefly. Do not ask follow-up questions. Do not
   continue speaking after the answer." The voice route also strips trailing invitations ("Is there anything else…?",
   "How can I help?", Telugu/Hindi equivalents) from the spoken answer and caption, whichever AI path answered.
6. **Stop** silences at once, mic off, status *Ready*. "Ask a question" while it is speaking stops the answer and
   listens to the new question (after the 500 ms guard).
7. **Hands-free switch** (off by default). After each answer it waits for the next spoken question (still mic-off
   while speaking + 500 ms; noise ignored silently). It turns itself off after 60 s with no question.
8. **Status always on screen:** Ready · Listening… · Thinking… · Speaking… · Answered (in English, Telugu or Hindi).
   The mic icon is red only while listening.
9. **Open Book voice tutor:** the mic button now stops recognition while listening (it used to call `stopSpeaking`),
   there is a ⏹ Stop button, the mic waits 500 ms after the tutor's voice, the same noise filter applies, and the
   answer is spoken once.

## Tests

See the results section in the commit / reply. Automated:
- `lib/voice/turnTaking.test.ts`: real questions accepted (EN/TE/HI); silence, filler, cough-length sounds and
  unsure recognition rejected; trailing invitations removed.
- `tests/e2e/voice-turn-taking.spec.ts`: scripted fake recogniser and voice in real Chrome, against the real server:
  - opening the panel says nothing
  - one question → exactly one request → one answer → *Answered*, mic off
  - the assistant's own words "heard" while speaking are not picked up (no recogniser is running)
  - 30 s idle with a "TV" talking: nothing happens
  - second question → one more answer
  - a "hmm" cough → no request, "didn't catch that" said once
  - Stop is silent at once
  - Ask while speaking interrupts and listens
  - Telugu uses te-IN
  - no microphone start while speaking or within 500 ms after
- `tests/e2e/logo-voice.spec.ts`: Ask / Stop / Close; microphone released.

**Needs a person to check** (a test browser cannot do this): a real YouTube video near the laptop speakers, a real
cough, and real spoken Telugu/Hindi on a phone with a Bluetooth speaker.
