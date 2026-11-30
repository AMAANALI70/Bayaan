"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Phone, SendHorizontal, ArrowRight } from "lucide-react";
import { SosLink, TopBar } from "@/components/Brand";
import { MicButton, Pipeline, StatementCard, Waveform, type TurnTiming, type VoiceState } from "@/components/app/Voice";
import { Ribbon } from "@/components/Ribbon";
import { KeyBanner } from "@/components/KeyBanner";
import { VoiceRecorder } from "@/lib/client/recorder";
import { silenceNeeded } from "@/lib/endOfTurn";
import { enqueue, playClips, resetQueue, unlockAudio } from "@/lib/client/player";
import { releaseMic } from "@/lib/client/audioSession";
import { ApiError, apiError, reportTrace, streamTurn, transcribePiece } from "@/lib/client/turn";
import { t } from "@/lib/i18n";
import { langFromBrowser, langFromCode, styleLabel } from "@/lib/language";
import { slipLines } from "@/lib/slipLines";
import { LANGS, type CaseSlots, type Lang, type Urgency } from "@/lib/types";

interface Msg {
  role: "user" | "assistant";
  text: string;
}

const ASKS: Record<Lang, string> = { hi: "बयान पूछ रहा है", en: "Bayaan asks", kn: "ಬಯಾನ್ ಕೇಳುತ್ತಿದೆ" };
const SAID: Record<Lang, string> = { hi: "आपने कहा", en: "You said", kn: "ನೀವು ಹೇಳಿದ್ದು" };
const SAYING: Record<Lang, string> = { hi: "आप कह रहे हैं…", en: "You are saying…", kn: "ನೀವು ಹೇಳುತ್ತಿರುವುದು…" };

function friendly(e: unknown): string {
  const m = (e as Error)?.message ?? "";
  if (e instanceof ApiError && e.code === "DAILY_LIMIT") return e.message;
  if (e instanceof ApiError && e.status === 429) return "Too many tries in a short time. Please wait a minute, then tap the mic again.";
  if (/KEYS_NOT_SET/.test(m)) return "Key not set: this server has no SARVAM_API_KEY or GROQ_API_KEY, so Bayaan cannot listen or reply yet. Add one to .env and restart.";
  if (/fetch|network|Failed/i.test(m)) return "The connection dropped. Tap the mic and say it again.";
  if (/rate|429|providers failed/i.test(m)) return "Bayaan is busy for a few seconds. Tap the mic and say it again.";
  return "That did not go through. Tap the mic and say it again, or type it below.";
}

export default function Conversation() {
  const params = useSearchParams();
  const router = useRouter();
  // No language menu: Bayaan greets in the browser's language, then follows whatever the person speaks.
  const [lang, setLang] = useState<Lang>(() => langFromCode(params.get("lang")) ?? "en");
  const [detected, setDetected] = useState<{ lang: Lang; mixed: boolean } | null>(null);
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;
  useEffect(() => {
    if (!params.get("lang")) setLang(langFromBrowser(navigator.languages));
  }, [params]);

  const [state, setState] = useState<VoiceState>("idle");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [ribbon, setRibbon] = useState<string | null>(null);
  const [live, setLive] = useState(""); // words transcribed while the person is still talking
  const [slots, setSlots] = useState<CaseSlots>({});
  const [timing, setTiming] = useState<TurnTiming | null>(null);
  const [level, setLevel] = useState(0);
  const [progress, setProgress] = useState(1);
  const [urgency, setUrgency] = useState<Urgency>("normal");
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [started, setStarted] = useState(false);
  const [caseRef, setCaseRef] = useState<string | null>(null);

  const caseId = useRef<string | null>(null);
  const recorder = useRef<VoiceRecorder | null>(null);
  const pieces = useRef<Promise<string>[]>([]);
  const pieceLangs = useRef<(Lang | null)[]>([]); // language the server detected for each piece
  const stopping = useRef(false);
  const handsFree = useRef(true);
  const finishRef = useRef<() => void>(() => {});
  const draftP = useRef<Promise<boolean> | null>(null);

  const lastUser = [...msgs].reverse().find((m) => m.role === "user");
  const question = ribbon ?? [...msgs].reverse().find((m) => m.role === "assistant")?.text ?? t("tagline", lang);
  const said = msgs.filter((m) => m.role === "user");
  const lines = slipLines(slots, lang);

  useEffect(
    () => () => {
      resetQueue();
      recorder.current?.stop();
      releaseMic();
    },
    []
  );

  // drafting starts the moment the interview is done — while the last line is still being spoken
  const startDraft = useCallback(() => {
    if (!caseId.current || draftP.current) return draftP.current;
    draftP.current = fetch("/api/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caseId: caseId.current }),
    })
      .then((r) => r.ok)
      .catch(() => false);
    return draftP.current;
  }, []);

  const finishInterview = useCallback(async () => {
    setState("drafting");
    const ok = await startDraft();
    if (ok) router.push(`/complaint/${caseId.current}`);
    else {
      draftP.current = null;
      setError(friendly(new Error("draft")));
      setState("idle");
    }
  }, [router, startDraft]);

  const listen = useCallback(async () => {
    setError(null);
    setLive("");
    stopping.current = false;
    pieces.current = [];
    pieceLangs.current = [];
    const texts: string[] = [];
    let inFlight = 0; // pieces sent for transcription whose words are not back yet
    const rec = new VoiceRecorder({
      onLevel: setLevel,
      onAutoStop: () => finishRef.current(),
      // wait longer in silence when the words so far sound unfinished ("Aadhaar card and…")
      silenceFor: ({ speechMs }) => silenceNeeded(texts.filter(Boolean).join(" "), { speechMs, pieceInFlight: inFlight > 0 }),
      onChunk: (wav, i) => {
        inFlight++;
        const p = transcribePiece(wav, langRef.current)
          .then(({ text, lang: l }) => {
            texts[i] = text;
            pieceLangs.current[i] = l;
            setLive(texts.filter(Boolean).join(" "));
            return text;
          })
          .finally(() => inFlight--);
        pieces.current[i] = p;
      },
    });
    recorder.current = rec;
    try {
      await rec.start();
      setState("listening");
    } catch {
      setError("Bayaan needs the microphone. Allow it in the browser, or type below.");
      setState("idle");
    }
  }, []);

  /** One streamed turn: ack plays at once, the question streams in, then its voice. */
  const runTurn = useCallback(
    async (
      input: { audio?: Blob | null; prefix?: string; text?: string; langs?: (Lang | null)[] },
      clientT: { stopAt: number; vadMs?: number; speechMs?: number; chunks?: number }
    ) => {
      if (!caseId.current) return;
      setState("thinking");
      let traceId: string | null = null;
      let ackText = "";
      let done = false;
      let firstSound = 0;
      let replyText = "";
      const markSound = () => {
        if (!firstSound) {
          firstSound = performance.now();
          reportTrace(traceId, {
            hearMs: Math.round(firstSound - clientT.stopAt),
            ...(clientT.vadMs != null ? { vadMs: clientT.vadMs } : {}),
            ...(clientT.speechMs != null ? { speechMs: clientT.speechMs } : {}),
            ...(clientT.chunks != null ? { chunks: clientT.chunks } : {}),
          });
          setTiming((tm) => ({ ...(tm ?? {}), hear: Math.round(firstSound - clientT.stopAt) }));
        }
      };
      try {
        await streamTurn({ caseId: caseId.current, ...input }, (ev, d) => {
          if (ev === "start") traceId = String(d.traceId);
          if (ev === "heard") {
            setLive("");
            if (d.userText) setMsgs((m) => [...m, { role: "user", text: String(d.userText) }]);
            const heardLang = langFromCode(d.lang as string);
            if (d.userText && heardLang) {
              // the screen switches to the language the person actually spoke
              setLang(heardLang);
              setDetected({ lang: heardLang, mixed: Boolean(d.mixed) });
            }
          }
          if (ev === "ack") {
            ackText = String(d.text);
            enqueue(d.audio as string[], ackText, langFromCode(d.lang as string) ?? langRef.current, {
              onStart: () => {
                markSound();
                setRibbon(ackText);
                setProgress(0);
                setState("speaking");
              },
              onProgress: setProgress,
            });
          }
          if (ev === "reply") {
            replyText = String(d.text);
            setMsgs((m) => [...m, { role: "assistant", text: ackText ? `${ackText} ${replyText}` : replyText }]);
          }
          if (ev === "state") {
            if (d.slots) setSlots(d.slots as CaseSlots);
            setUrgency(d.urgency as Urgency);
            done = Boolean(d.done);
            if (done) void startDraft();
          }
          if (ev === "audio") {
            enqueue((d.clips as string[]) ?? [], replyText, langFromCode(d.lang as string) ?? langRef.current, {
              onStart: () => {
                markSound();
                setRibbon(replyText);
                setProgress(0);
                setState("speaking");
              },
              onProgress: setProgress,
            });
          }
          if (ev === "timing") setTiming((tm) => ({ ...(tm ?? {}), ...(d as TurnTiming) }));
        });
        // wait for the queued voice to finish before listening again
        await enqueue([], "", langRef.current);
        setProgress(1);
        if (done) await finishInterview();
        else if (handsFree.current) await listen();
        else setState("idle");
      } catch (e) {
        setError(friendly(e));
        setState("idle");
      }
    },
    [finishInterview, listen, startDraft]
  );

  const finish = useCallback(async () => {
    if (stopping.current || !recorder.current) return;
    stopping.current = true;
    const rec = recorder.current;
    recorder.current = null;
    setLevel(0);
    const rest = await rec.stop();
    const stopAt = performance.now();
    const prefixParts = await Promise.all(pieces.current.filter(Boolean));
    const prefix = prefixParts.filter(Boolean).join(" ");
    if (!rec.hasVoice || (!rest && !prefix)) {
      setState("idle");
      return;
    }
    await runTurn(
      { audio: rest, prefix, langs: [...pieceLangs.current] },
      { stopAt: stopAt - rec.endWaitMs, vadMs: rec.endWaitMs, speechMs: rec.speechMs, chunks: rec.chunks }
    );
  }, [runTurn]);
  finishRef.current = () => void finish();

  const ensureCase = useCallback(async () => {
    if (caseId.current) return;
    const res = await fetch("/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hint: langRef.current }),
    });
    if (!res.ok) throw await apiError(res);
    const { id } = await res.json();
    caseId.current = id;
    setCaseRef(id);
  }, []);

  const begin = useCallback(async () => {
    unlockAudio();
    setStarted(true);
    setState("thinking");
    try {
      await ensureCase();
      const greeting = t("greeting", lang);
      setMsgs([{ role: "assistant", text: greeting }]);
      setRibbon(greeting);
      const sp = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: greeting, lang }),
      }).then((r) => r.json());
      setProgress(0);
      setState("speaking");
      await playClips(sp.audio ?? [], greeting, lang, setProgress);
      setProgress(1);
      await listen();
    } catch (e) {
      setError(friendly(e));
      setState("idle");
    }
  }, [ensureCase, lang, listen]);

  const onMic = useCallback(async () => {
    if (!started) return begin();
    if (state === "listening") return finish();
    if (state === "speaking") {
      resetQueue(); // barge-in: stop talking and listen
      setProgress(1);
      return listen();
    }
    if (state === "idle") return listen();
  }, [begin, finish, listen, started, state]);

  const onTyped = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = typed.trim();
    if (!text || state === "thinking" || state === "drafting") return;
    setTyped("");
    if (recorder.current) {
      stopping.current = true;
      await recorder.current.stop();
      recorder.current = null;
    }
    resetQueue();
    unlockAudio();
    if (!started) {
      setStarted(true);
      setMsgs([{ role: "assistant", text: t("greeting", lang) }]);
    }
    await ensureCase();
    handsFree.current = false;
    await runTurn({ text }, { stopAt: performance.now() });
    handsFree.current = true;
  };

  const status =
    state === "listening"
      ? t("listening", lang)
      : state === "thinking"
        ? t("thinking", lang)
        : state === "speaking"
          ? t("speaking", lang)
          : state === "drafting"
            ? t("drafting", lang)
            : started
              ? t("tapToSpeak", lang)
              : t("start", lang);
  const dotOn = state === "listening" ? "listen" : state === "speaking" ? "speak" : state === "idle" ? undefined : "work";
  const canFinish = said.length > 0 && state !== "drafting";

  return (
    <div className="sky relative min-h-dvh" lang={lang}>
      <div className="grain pointer-events-none fixed inset-0" aria-hidden />
      <TopBar>
        <span className="hidden h-9 items-center rounded-full border border-line px-3 text-[13px] text-text-2 sm:inline-flex" title="Detected from your voice">
          {detected ? styleLabel(detected.lang, detected.mixed) : "Any language · auto-detect"}
        </span>
        <SosLink />
      </TopBar>
      <KeyBanner compact />

      {urgency === "immediate_danger" && (
        <a href="tel:112" className="press relative z-10 flex items-center justify-center gap-3 bg-red px-4 py-4 text-[18px] font-medium text-night">
          <Phone size={20} aria-hidden /> You may be in danger. Call 112 now.
        </a>
      )}

      <main className="relative z-10 mx-auto grid max-w-[1200px] gap-10 px-5 pb-72 pt-10 sm:px-8 lg:grid-cols-[1.1fr_420px] lg:gap-16 lg:pb-16 lg:pt-16">
        <section className="min-w-0">
          <p className="eyebrow">{started ? ASKS[lang] : "ಕನ್ನಡ · हिंदी · English · or a mix"}</p>
          <Ribbon text={question} progress={started ? progress : 1} className="display mt-5 text-[clamp(34px,4.6vw,64px)]" />
          {!started && <p className="mt-6 max-w-[46ch] text-[18px] leading-relaxed text-text-2">{t("intro", lang)}</p>}

          {state === "listening" && live ? (
            <figure className="mt-10 max-w-[60ch] border-l border-amber/60 pl-5">
              <figcaption className="eyebrow !text-[11px] text-amber">{SAYING[lang]}</figcaption>
              <blockquote className="mt-2 text-[18px] leading-relaxed text-text">{live}</blockquote>
            </figure>
          ) : (
            lastUser && (
              <figure className="mt-10 max-w-[60ch] border-l border-line-strong pl-5">
                <figcaption className="eyebrow !text-[11px]">{SAID[lang]}</figcaption>
                <blockquote className="mt-2 text-[18px] leading-relaxed text-text-2">{lastUser.text}</blockquote>
              </figure>
            )
          )}
          {error && <p className="mt-6 max-w-[52ch] rounded-2xl border border-red/30 bg-red/10 px-4 py-3 text-[16px] text-red">{error}</p>}

          <div className="mt-12 hidden lg:block">
            <StatementCard lines={lines} caseRef={caseRef} />
          </div>
        </section>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="lg:hidden">
            <StatementCard lines={lines} caseRef={caseRef} />
          </div>
          <div className="glass fixed inset-x-3 bottom-3 z-30 rounded-[28px] p-4 lg:static lg:mt-0 lg:p-6">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2.5 text-[13px] text-text-2">
                <span className="dot" data-on={dotOn} aria-hidden />
                <span aria-live="polite">{status}</span>
              </span>
              <span className="mono text-[11px] text-text-3">
                {detected ? `${LANGS[detected.lang].sarvam}${detected.mixed && detected.lang !== "en" ? " + en" : ""} · auto` : "auto-detect"}
              </span>
            </div>
            <div className="mt-3 hidden lg:block">
              <Waveform level={level} state={state} />
            </div>
            <div className="mt-1 flex items-center justify-center gap-4 lg:mt-2">
              <div className="lg:hidden">
                <Waveform level={level} state={state} bars={10} />
              </div>
              <MicButton state={state} onClick={onMic} label={status} size={72} />
              <div className="w-[64px] lg:hidden" aria-hidden />
            </div>
            <div className="mt-3 hidden lg:block">
              <Pipeline timing={timing} state={state} />
            </div>
            <form onSubmit={onTyped} className="mt-3 flex gap-2">
              <label className="sr-only" htmlFor="typed">
                {t("typeInstead", lang)}
              </label>
              <input
                id="typed"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={t("typeInstead", lang)}
                className="h-11 min-w-0 flex-1 rounded-full border border-line bg-paper px-4 text-[15px] outline-none placeholder:text-text-3 focus:border-text"
              />
              <button className="press grid h-11 w-11 place-items-center rounded-full border border-line disabled:opacity-30" disabled={!typed.trim()} aria-label="Send typed text">
                <SendHorizontal size={17} aria-hidden />
              </button>
            </form>
            {canFinish && (
              <button onClick={finishInterview} className="press link-draw mt-3 inline-flex min-h-10 items-center gap-1.5 text-[14px] text-amber">
                {t("finishNow", lang)} <ArrowRight size={14} aria-hidden />
              </button>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
