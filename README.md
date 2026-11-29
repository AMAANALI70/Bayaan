# Bayaan — *Aap boliye. Bayaan hum likhenge.*

**Voice-first police complaints for India.** Speak what happened in **Hindi, Kannada or English** (or a mix). Bayaan asks a few short spoken questions, writes a formal complaint with suggested BNS sections from a verified list, reads it back for voice corrections, gives you the words to say at the station under BNSS Section 173, files it on an e-FIR portal (simulated) and sends status updates on Telegram.

Built for *India Runs on Voice* (Scaler × Wispr Flow), Civic services track.

## Run it (one command)

```bash
docker compose up --build
```

Open **http://localhost:3000**. The app starts **without any keys**: every page works, and the voice conversation shows a "key not set" message until a key is added.

To enable speech and the AI, copy `.env.example` to `.env`, set **`SARVAM_API_KEY`** and/or **`GROQ_API_KEY`**, and run `docker compose up --build` again. Complaints are kept in the `bayaan-data` Docker volume.

### Without Docker

```bash
npm install
cp .env.example .env.local   # add keys
npm run dev                  # http://localhost:3000
npm run seed                 # optional: a ready-made demo case, BAY-DEMO01
```

## Keys (all optional to start)

| Variable | What it enables |
|---|---|
| `SARVAM_API_KEY` | Indian-language speech-to-text (Saaras v4), voices (Bulbul v4-flash), translation, backup LLM |
| `GROQ_API_KEY` | Main LLM (`openai/gpt-oss-120b`, falls back to `gpt-oss-20b`) and Whisper speech-to-text fallback |
| `TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | Status updates on Telegram (create a bot with @BotFather) |
| `BAYAAN_ACCESS_CODE` | Optional access code, for exposing the app on a public URL (strongly recommended there) |
| `PORTAL_OFFICER_PIN` | PIN for the simulated officer desk. **Required in production**: without it the officer desk stays locked, because it lists personal details |
| `UPSTASH_REDIS_REST_URL/TOKEN` | Shared storage for serverless hosting (local runs use a file) |

### Security

- No public endpoint lists complaints; the officer inbox needs the officer PIN.
- The access-code cookie holds a hash of the code, and code/PIN guesses are rate-limited per IP.
- AI and speech endpoints are rate-limited per IP so a leaked link cannot drain API credits.
- Complaint IDs are cryptographically random; security headers (no framing, nosniff, HSTS, microphone-only permissions) are set on every response.

## Deploy on Render (free)

`render.yaml` is a Render Blueprint: Render dashboard → New → Blueprint → this repo, then fill in the keys. The free plan has no persistent disk, so set the Upstash Redis values, and set `NEXT_PUBLIC_APP_URL` to the `onrender.com` address once it is known.

Either Sarvam or Groq alone is enough for a working conversation. If Sarvam runs out of credits it is skipped automatically: speech-to-text falls back to Groq Whisper, and voice to the device's own speech.

## Screens

| URL | What |
|---|---|
| `/` | Landing page with a live demo |
| `/case?lang=hi` (or `kn`, `en`) | The voice conversation |
| `/complaint/BAY-XXXXXX` | Read-back, voice correction, the letter in two languages, rights, filing, Telegram QR, PDF |
| `/track` | Complaint status |
| `/pipeline` | Live pipeline dashboard: every stage of the last turn with timings, against a 3-second target |
| `/portal`, `/portal/officer` | **Simulated** e-FIR portal and officer desk (not a government system) |

## How a turn stays under 3 seconds

1. While the person speaks, the browser cuts the audio at natural pauses and transcribes each piece right away (`/api/stt`), so only the last second or two is left when they stop.
2. `/api/turn-stream` (server-sent events) plays a cached acknowledgement at once ("ठीक है", "ಸರಿ").
3. The LLM streams token by token in a fixed `META / SAY / DATA` format: as soon as the spoken question (`SAY`) is complete, text-to-speech starts while the structured facts (`DATA`) are still streaming.
4. Drafting the complaint starts while the last line is still being spoken.

Measured on our test runs: median **1.4 s**, worst **2.2 s** per turn.

## Architecture

```
Browser (Next.js) ── pieces of speech ──► /api/stt ──► Sarvam Saaras v4 (Whisper fallback)
        │
        └─ last piece + prefix ──► /api/turn-stream (SSE)
              ├─ cached acknowledgement voice (no LLM)
              ├─ Groq gpt-oss, streamed ─► SAY line ─► Sarvam Bulbul v4-flash
              └─ DATA ─► facts saved to the case
/api/draft ─► LLM + verified BNS list ─► letter in two languages
/api/portal/complaints ─► acknowledgement ─► officer actions ─► Telegram push
```

Key files: `lib/turnStream.ts` (streamed turn), `lib/client/recorder.ts` (pause-cut recording), `lib/prompts.ts`, `lib/legal.ts` (verified sections), `lib/trace.ts` (pipeline dashboard), `app/case/Conversation.tsx`.

## Phone testing

The microphone needs HTTPS. Set `BAYAAN_ACCESS_CODE`, run `npm run dev`, then `npm run tunnel` (Cloudflare quick tunnel; it refuses to start unless the access code is enforced) and open the `https://….trycloudflare.com` address on the phone.

---

The e-FIR portal is a clearly labelled **simulation** showing how the integration would work. Bayaan helps people write a complaint; it is not legal advice.
