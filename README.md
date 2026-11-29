# Bayaan — *Aap boliye. Bayaan hum likhenge.*

**Voice-first police complaints for India.** Just start speaking, in **Kannada, Hindi or English, or a mix** of them. There is no language to choose: Bayaan detects the language from your voice and answers **the same way you talk** (Kannada + English gets a Kannada + English reply). It asks a few short spoken questions, writes a formal complaint with suggested BNS sections from a verified list, reads it back for voice corrections, gives you the words to say at the station under BNSS Section 173, files it on an e-FIR portal (simulated) and sends status updates on Telegram.

Built for *India Runs on Voice* (Scaler × Wispr Flow), Civic services track.

## Try it

- **Live demo:** https://bayaan-v46e.onrender.com (free tier: the first load after idle can take ~50 s)
- **Officer desk PIN** (simulated police side, to register the FIR): **`bharat2026`** (live demo and local runs)
- On a phone: open the link in Chrome or Safari, tap **Start speaking**, allow the microphone, and talk.

## Run it (one command)

```bash
docker compose up --build
```

Open **http://localhost:3000**. The app starts **without any keys**: every page works, and the voice conversation shows a "key not set" message until a key is added. The officer desk PIN is `bharat2026` (set `PORTAL_OFFICER_PIN` to change it).

To enable speech and the AI, copy `.env.example` to `.env`, set **`SARVAM_API_KEY`** and/or **`GROQ_API_KEY`**, and run `docker compose up --build` again. Complaints are kept in the `bayaan-data` Docker volume.

### Without Docker

```bash
npm install
cp .env.example .env.local   # add keys
npm run dev                  # http://localhost:3000
npm run seed                 # optional: a ready-made demo case, BAY-DEMO01
```

## Services: one job, one provider, one fallback

| Job | Plan A | If it is costly or down → Plan B | Env vars |
|---|---|---|---|
| Hear (speech → text, **language auto-detected**, code-mix kept) | Sarvam Saaras v4 (`mode=codemix`, `language_code=unknown`) | Groq Whisper large-v3 (auto-detect) | `SARVAM_API_KEY`, `GROQ_API_KEY` |
| Think (questions + facts) | Groq `openai/gpt-oss-120b`, streamed | `gpt-oss-20b` → Sarvam-105B | `GROQ_API_KEY`, `GROQ_MODEL`, `SARVAM_LLM_MODEL` |
| Speak (text → voice, voice follows the reply's script) | Sarvam Bulbul v4-flash (`bulbul:v3` backup) | the phone's built-in voice | `SARVAM_API_KEY` |
| Translate the letter (local copy) | Sarvam Translate | the LLM | `SARVAM_API_KEY` |
| Store cases | Upstash Redis (hosts without a disk, e.g. Render) | local file `.data/db.json` | `UPSTASH_REDIS_REST_URL/TOKEN` |
| Status updates | Telegram bot (webhook on the server) | the `/track` page | `TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` |

Where each decision lives: language detection in `lib/language.ts` (nowhere else), speech in `lib/sarvam.ts` + `lib/groq.ts`, the model chain in `lib/llm.ts`, storage in `lib/store.ts`, limits in `lib/security.ts` + `lib/budget.ts`.

### Where it runs

| Place | For | Notes |
|---|---|---|
| **Render** (`render.yaml`) | the public demo link | no access code; protected by rate limits + daily caps; set Upstash; Telegram uses the webhook |
| **Docker** (`docker compose up`) | judges running it locally | starts without keys; officer PIN `bharat2026` |
| **Local + Cloudflare tunnel** (`npm run tunnel`) | private phone testing | refuses to start without `BAYAAN_ACCESS_CODE` |

One Telegram bot can deliver to only one place: the **webhook** for Render, or **polling** (`node scripts/telegram-poll.mjs`) for local runs. Never both at once. The deployed server registers its own webhook every time it starts (`instrumentation.ts`, whenever `TELEGRAM_BOT_TOKEN` is set and `NEXT_PUBLIC_APP_URL` is `https://…`), and `/api/health` shows `telegramWebhook: true` once Telegram accepted it. Local polling removes that webhook, so the next Render start (or `node scripts/set-webhook.mjs <url>`) takes the bot back. Set `TELEGRAM_AUTO_WEBHOOK=off` to disable the automatic step.

## Keys and settings (all optional to start)

| Variable | What it does |
|---|---|
| `SARVAM_API_KEY` | Speech-to-text with language detection, voices, translation, backup LLM |
| `GROQ_API_KEY` | Main LLM and the Whisper speech-to-text fallback |
| `TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | Status updates on Telegram (create a bot with @BotFather) |
| `PORTAL_OFFICER_PIN` | PIN for the simulated officer desk (demo PIN `bharat2026`). In production a blank PIN keeps the desk locked |
| `BAYAAN_DAILY_TURNS`, `BAYAAN_DAILY_STT` | Daily caps for the whole server (default 600 turns, 8000 speech pieces; `0` = no limit). 600 fits Groq's free tier (~1,000 requests a day, 8,000 tokens a minute, roughly 3 turns a minute); for a busy public demo use Groq's pay-as-you-go tier |
| `BAYAAN_ACCESS_CODE` | Leave **empty** for the public demo. Only for private tunnels |
| `UPSTASH_REDIS_REST_URL/TOKEN` | Shared storage and shared limits (required on Render: it has no disk) |

### Security

- No public endpoint lists complaints; the officer inbox needs the officer PIN.
- The pipeline dashboard shows timings publicly, but **what callers said is shown only with the officer PIN**.
- AI and speech endpoints are rate-limited per IP (using the edge proxy's client-IP header, which a script cannot fake), and a **daily cap for the whole server** stops anyone from draining the API credits.
- The access-code cookie holds a hash of the code; code/PIN guesses are rate-limited.
- Complaint IDs are cryptographically random; security headers (no framing, nosniff, HSTS, microphone-only permissions) are set on every response.

## Deploy on Render (free)

`render.yaml` is a Render Blueprint: Render dashboard → New → Blueprint → this repo, then fill in the keys. Set the Upstash Redis values (no disk on the free plan), set `NEXT_PUBLIC_APP_URL` to the `onrender.com` address once it is known and redeploy. The Telegram webhook then registers itself on startup.

Either Sarvam or Groq alone is enough for a working conversation. If Sarvam runs out of credits it is skipped automatically: speech-to-text falls back to Groq Whisper, and voice to the device's own speech.

## Screens

| URL | What |
|---|---|
| `/` | Landing page with a live demo |
| `/case` | The voice conversation (language detected from speech) |
| `/complaint/BAY-XXXXXX` | Read-back, voice correction, the letter in two languages, rights, filing, Telegram QR, PDF |
| `/track` | Complaint status |
| `/pipeline` | Live pipeline dashboard: every stage of the last turn with timings, against a 3-second target |
| `/portal`, `/portal/officer` | **Simulated** e-FIR portal and officer desk (not a government system) |

## How a turn stays under 3 seconds

1. While the person speaks, the browser cuts the audio at natural pauses and transcribes each piece right away (`/api/stt`), so only the last second or two is left when they stop. Each piece also reports its language.
2. `/api/turn-stream` (server-sent events) decides the language by a vote over the pieces and plays a cached acknowledgement in that language at once ("ಸರಿ", "ठीक है", "Okay").
3. The LLM streams token by token in a fixed `META / SAY / DATA` format, replying in the person's language and style: as soon as the spoken question (`SAY`) is complete, text-to-speech starts while the structured facts (`DATA`) are still streaming.
4. Drafting the complaint starts while the last line is still being spoken.

Measured on the production build with real Kannada, Hindi and English speech (18 turns, language auto-detect on): median **1.8 s** until the reply's voice is ready, slowest **2.6 s**, all 18 under 3 s, language right 18/18.

## Architecture

```
Phone browser ── pieces of speech ──► /api/stt ──► Sarvam Saaras v4, auto-detect + code-mix (Whisper fallback)
        │                                              └─ text + language per piece
        └─ last piece + prefix + languages ──► /api/turn-stream (SSE)
              ├─ language vote → cached acknowledgement voice (no LLM)
              ├─ Groq gpt-oss, streamed, same language & mix ─► SAY line ─► Sarvam Bulbul v4-flash
              └─ DATA ─► facts saved to the case
/api/draft ─► LLM + verified BNS list ─► letter in English + the person's language
/api/portal/complaints ─► acknowledgement ─► officer actions ─► Telegram push
```

Key files: `lib/language.ts` (language + code-mix detection), `lib/turnStream.ts` (streamed turn), `lib/client/recorder.ts` (pause-cut recording), `lib/prompts.ts`, `lib/legal.ts` (verified sections), `lib/trace.ts` (pipeline dashboard), `app/case/Conversation.tsx`.

## Phone testing (private)

The microphone needs HTTPS. Set `BAYAAN_ACCESS_CODE`, run `npm run dev`, then `npm run tunnel` (Cloudflare quick tunnel; it refuses to start unless the access code is enforced) and open the `https://….trycloudflare.com` address on the phone. For the public demo, use the Render link instead.

---

The e-FIR portal is a clearly labelled **simulation** showing how the integration would work. Bayaan helps people write a complaint; it is not legal advice.
