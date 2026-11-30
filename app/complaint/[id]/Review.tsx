"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Volume2, Square, Phone, ExternalLink, Download, Copy, Check, ChevronDown, LoaderCircle, Send, Scale } from "lucide-react";
import { SosLink, TopBar } from "@/components/Brand";
import { MicButton, type VoiceState } from "@/components/app/Voice";
import { Ribbon } from "@/components/Ribbon";
import { StatusLabel, Timeline } from "@/components/Timeline";
import { VoiceRecorder } from "@/lib/client/recorder";
import { playClips, stopAudio, unlockAudio } from "@/lib/client/player";
import { releaseMic } from "@/lib/client/audioSession";
import { stamp } from "@/lib/client/sakuga";
import { t } from "@/lib/i18n";
import { routesFor } from "@/lib/routing";
import { LANGS, type CaseRecord, type Lang } from "@/lib/types";

gsap.registerPlugin(useGSAP);

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "";
const FIX: Record<Lang, string> = { hi: "बोलकर ठीक करें", en: "Correct it by voice", kn: "ಮಾತಿನಲ್ಲಿ ತಿದ್ದಿ" };

function Pill({ on, onClick, label, stop, tone = "ghost" }: { on: boolean; onClick: () => void; label: string; stop: string; tone?: "ghost" | "paper" }) {
  return (
    <button
      onClick={onClick}
      className={`press inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] ${
        tone === "paper" ? "border border-paper-line text-paper-ink hover:border-paper-ink" : "btn-ghost"
      }`}
    >
      {on ? <Square size={12} fill="currentColor" strokeWidth={0} aria-hidden /> : <Volume2 size={15} aria-hidden />}
      {on ? stop : label}
    </button>
  );
}

export default function Review({ id }: { id: string }) {
  const [c, setC] = useState<CaseRecord | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"local" | "en">("local");
  const [mic, setMic] = useState<VoiceState>("idle");
  const [ack, setAck] = useState<string | null>(null);
  const [fixText, setFixText] = useState("");
  const [contact, setContact] = useState({ name: "", phone: "", address: "" });
  const [filing, setFiling] = useState(false);
  const [qr, setQr] = useState("");
  const [showSp, setShowSp] = useState(false);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState<{ key: string; p: number } | null>(null);
  const [translating, setTranslating] = useState(false);
  const rec = useRef<VoiceRecorder | null>(null);
  const stopping = useRef(false);
  const triedTranslate = useRef(false);
  const fileBtn = useRef<HTMLButtonElement>(null);
  const ackCard = useRef<HTMLDivElement>(null);
  const scope = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/cases/${id}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) return setErr("No complaint with this reference.");
    setC(data.case);
    setContact((p) => ({
      name: p.name || data.case.slots.complainant_name || "",
      phone: p.phone || data.case.slots.complainant_phone || "",
      address: p.address || data.case.slots.complainant_address || "",
    }));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!c?.draft || c.lang === "en" || triedTranslate.current) return;
    if (c.draft.body_local && c.draft.summary_local) return;
    triedTranslate.current = true;
    setTranslating(true);
    fetch("/api/draft/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ caseId: id }) })
      .then((r) => r.json())
      .then((d) => d.case && setC(d.case))
      .finally(() => setTranslating(false));
  }, [c, id]);

  useEffect(() => {
    if (!c?.portal) return;
    const iv = setInterval(load, 5000);
    return () => clearInterval(iv);
  }, [c?.portal, load]);

  useEffect(() => {
    if (!BOT) return;
    QRCode.toDataURL(`https://t.me/${BOT}?start=${id}`, { margin: 0, width: 200, color: { dark: "#17251f", light: "#00000000" } })
      .then(setQr)
      .catch(() => {});
  }, [id]);

  useEffect(
    () => () => {
      stopAudio();
      releaseMic();
    },
    []
  );

  // entrance: sections rise once (taste: 520 ms, 60 ms stagger)
  useGSAP(
    () => {
      if (!c?.draft) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-enter]", { y: 16, autoAlpha: 0, duration: 0.52, stagger: 0.06, ease: "power3.out" });
      });
      return () => mm.revert();
    },
    { scope, dependencies: [Boolean(c?.draft)] }
  );

  if (err)
    return (
      <div className="sky grid min-h-dvh place-items-center p-8 text-center">
        <div>
          <p className="display text-[40px]">{err}</p>
          <Link href="/" className="link-draw mt-4 inline-block text-amber">
            Start a new statement
          </Link>
        </div>
      </div>
    );
  if (!c || !c.draft)
    return (
      <div className="sky grid min-h-dvh place-items-center">
        <span className="inline-flex items-center gap-2 text-[15px] text-text-2">
          <LoaderCircle className="animate-spin" size={16} aria-hidden /> Writing your complaint
        </span>
      </div>
    );

  const d = c.draft;
  const lang = c.lang;
  const local = lang !== "en";
  const body = tab === "local" && local ? d.body_local ?? d.body_en : d.body_en;
  const summary = local ? d.summary_local ?? d.summary_en : d.summary_en;
  const rights = local ? d.rights_local ?? d.rights_en : d.rights_en;
  const script = rights[rights.length - 1];
  const routes = routesFor(c.category, c.urgency).filter((r) => r.kind !== "portal");
  const isSpeaking = (k: string) => speaking?.key === k;

  async function speak(key: string, text: string) {
    unlockAudio();
    if (speaking?.key === key) {
      stopAudio();
      setSpeaking(null);
      return;
    }
    stopAudio();
    setSpeaking({ key, p: 0 });
    const sp = await fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang }),
    }).then((r) => r.json());
    await playClips(sp.audio ?? [], text, lang, (p) => setSpeaking((s) => (s?.key === key ? { key, p } : s)));
    setSpeaking((s) => (s?.key === key ? null : s));
  }

  async function sendCorrection(input: { audio?: Blob; text?: string }) {
    setMic("thinking");
    setAck(null);
    const form = new FormData();
    form.append("caseId", id);
    if (input.audio) form.append("audio", input.audio, "fix.wav");
    if (input.text) form.append("text", input.text);
    try {
      const res = await fetch("/api/correct", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      triedTranslate.current = false;
      setC(data.case);
      setAck(data.ack);
      setMic("speaking");
      await playClips(data.audio, data.ack, lang);
    } catch {
      setAck("That correction did not go through. Say it again, or type it.");
    }
    setMic("idle");
  }

  async function stopAndSend() {
    if (stopping.current || !rec.current) return;
    stopping.current = true;
    const r = rec.current;
    rec.current = null;
    const blob = await r.stop();
    if (blob && r.hasVoice) await sendCorrection({ audio: blob });
    else setMic("idle");
  }

  async function onMic() {
    unlockAudio();
    if (mic === "listening") return stopAndSend();
    if (mic !== "idle") return;
    stopAudio();
    stopping.current = false;
    const r = new VoiceRecorder({ onAutoStop: () => void stopAndSend() });
    rec.current = r;
    try {
      await r.start();
      setMic("listening");
    } catch {
      setAck("Bayaan needs the microphone for this. You can type the correction instead.");
    }
  }

  async function file() {
    setFiling(true);
    try {
      await fetch(`/api/cases/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(contact) });
      const res = await fetch("/api/portal/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      stamp(fileBtn.current); // the hit frame
      setC(data.case);
      requestAnimationFrame(() => ackCard.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    } catch {
      setErr("The portal did not accept it. Try again in a minute.");
    }
    setFiling(false);
  }

  const district = c.portal?.district || "the district";
  const spLetter = `To,
The Superintendent of Police,
${district}

Subject: Refusal to register FIR — request under Section 173(4) of the Bharatiya Nagarik Suraksha Sanhita, 2023

Respected Sir/Madam,

I approached the police station concerned to report a cognizable offence, but the officer in charge refused to record my information. As provided under Section 173(4) of the BNSS, I am sending the substance of my complaint to you, and request that you investigate the case yourself or direct a subordinate officer to do so.

My complaint is reproduced below:

${d.body_en}

Yours faithfully,
${contact.name || c.slots.complainant_name || "Complainant"}
${contact.phone ? "Phone: " + contact.phone : ""}`;

  return (
    <div ref={scope} className="sky relative min-h-dvh pb-28 lg:pb-0" lang={lang}>
      <div className="grain pointer-events-none fixed inset-0" aria-hidden />
      <TopBar>
        <span className="mono hidden text-[12px] text-text-3 sm:inline">{c.id}</span>
        <SosLink />
      </TopBar>

      <main className="relative z-10 mx-auto max-w-[1200px] px-5 sm:px-8">
        {/* ── read-back ─────────────────────────────────────────────── */}
        <section data-enter className="no-print grid gap-10 py-12 lg:grid-cols-[1.25fr_1fr] lg:gap-16 lg:py-20">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="eyebrow">{t("isThisRight", lang)}</p>
              <StatusLabel status={c.status} />
            </div>
            <Ribbon
              text={summary}
              progress={isSpeaking("summary") ? speaking!.p : 1}
              className={`mt-5 text-[clamp(30px,3.6vw,48px)] leading-[1.2] ${local ? "font-medium" : "font-serif italic"}`}
            />
            <div className="mt-7">
              <Pill on={isSpeaking("summary")} onClick={() => speak("summary", summary)} label={t("listen", lang)} stop={t("stop", lang)} />
            </div>
          </div>

          <div className="glass self-end rounded-[28px] p-5 sm:p-6">
            <div className="flex items-center gap-4">
              <MicButton state={mic} onClick={onMic} label={FIX[lang]} size={56} />
              <div>
                <p className="text-[16px] font-medium">{FIX[lang]}</p>
                <p className="text-[14px] text-text-2">
                  {mic === "listening" ? t("listening", lang) : mic === "thinking" ? t("thinking", lang) : "Say what is wrong, e.g. “three men, not two”"}
                </p>
              </div>
            </div>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (fixText.trim()) {
                  sendCorrection({ text: fixText.trim() });
                  setFixText("");
                }
              }}
            >
              <input
                value={fixText}
                onChange={(e) => setFixText(e.target.value)}
                aria-label="Type a correction"
                placeholder="Or type the correction"
                className="h-11 min-w-0 flex-1 rounded-full border border-line bg-night/50 px-4 text-[15px] outline-none placeholder:text-text-3 focus:border-amber/60"
              />
              <button type="submit" disabled={!fixText.trim()} className="press btn-ghost h-11 rounded-full px-4 text-[14px] disabled:opacity-30">
                Fix
              </button>
            </form>
            {ack && (
              <p className="mt-3 inline-flex items-center gap-2 text-[15px] text-sage">
                <Check size={15} aria-hidden /> {ack}
              </p>
            )}
          </div>
        </section>

        {/* ── urgent routes ─────────────────────────────────────────── */}
        {routes.length > 0 && (
          <section data-enter className="no-print grid gap-3 pb-12 sm:grid-cols-2 lg:grid-cols-3">
            {routes.map((r) => (
              <a
                key={r.label}
                href={r.href}
                target={r.kind === "link" ? "_blank" : undefined}
                rel="noreferrer"
                className={`press flex items-start gap-4 rounded-[22px] border p-5 ${
                  r.tone === "danger" ? "border-red/40 bg-red/10 hover:bg-red/15" : "border-line hover:border-line-strong"
                }`}
              >
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${r.tone === "danger" ? "bg-red text-night" : "border border-line"}`}>
                  {r.kind === "link" ? <ExternalLink size={16} aria-hidden /> : <Phone size={16} aria-hidden />}
                </span>
                <span>
                  <span className={`block text-[16px] font-medium ${r.tone === "danger" ? "text-red" : ""}`}>{r.label}</span>
                  <span className="mt-0.5 block text-[14px] leading-snug text-text-2">{r.detail}</span>
                </span>
              </a>
            ))}
          </section>
        )}

        {/* ── the complaint + the counter ───────────────────────────── */}
        <section className="grid gap-10 border-t border-line py-14 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:py-20">
          <article data-enter className="print-sheet paper rounded-[28px] p-6 shadow-[0_40px_120px_-40px_rgb(0_0_0/0.7)] sm:p-10">
            <header className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-paper-line pb-5">
              <div>
                <p className="mono text-[11px] uppercase tracking-[0.08em] text-paper-muted">Complaint · {c.id}</p>
                <h2 className="mt-1 font-serif text-[30px] leading-none">To the Station House Officer</h2>
              </div>
              <div className="flex items-center gap-2">
                {local && (
                  <div className="flex rounded-full border border-paper-line p-1 text-[13px]" role="tablist" aria-label="Language of the complaint">
                    {(["local", "en"] as const).map((k) => (
                      <button
                        key={k}
                        role="tab"
                        aria-selected={tab === k}
                        onClick={() => setTab(k)}
                        className={`press h-8 rounded-full px-3 ${tab === k ? "bg-paper-ink text-paper" : "text-paper-muted"}`}
                      >
                        {k === "local" ? LANGS[lang].native : "English"}
                      </button>
                    ))}
                  </div>
                )}
                <button onClick={() => window.print()} className="press inline-flex h-10 items-center gap-2 rounded-full border border-paper-line px-3.5 text-[13px] hover:border-paper-ink" aria-label="Save as PDF">
                  <Download size={14} aria-hidden /> PDF
                </button>
              </div>
            </header>
            {tab === "local" && local && !d.body_local && (
              <p className="no-print mt-4 inline-flex items-center gap-2 text-[14px] text-paper-muted">
                <LoaderCircle size={14} className={translating ? "animate-spin" : ""} aria-hidden />
                {translating ? `Preparing the ${LANGS[lang].label} copy…` : "Showing the English copy for now."}
              </p>
            )}
            <pre className="mt-6 whitespace-pre-wrap font-sans text-[16px] leading-[1.8]">{body}</pre>
            {d.sections.length > 0 && (
              <footer className="mt-8 border-t border-paper-line pt-5">
                <p className="mono text-[11px] uppercase tracking-[0.08em] text-paper-muted">Suggested sections · the officer decides</p>
                <ul className="mt-2">
                  {d.sections.map((s) => (
                    <li key={s.act + s.section} className="grid grid-cols-[96px_1fr] gap-3 border-b border-paper-line py-2.5 last:border-0">
                      <span className="mono text-[13px]">
                        {s.act} {s.section}
                      </span>
                      <span>
                        <span className="block text-[15px] font-medium">{s.title}</span>
                        <span className="block text-[14px] leading-snug text-paper-muted">{s.why}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </footer>
            )}
          </article>

          <div data-enter className="no-print space-y-10">
            <div className="glass rounded-[28px] p-6 sm:p-8">
              <p className="eyebrow text-amber">{t("sayAtStation", lang)}</p>
              <Ribbon
                text={script}
                progress={isSpeaking("script") ? speaking!.p : 1}
                className={`mt-4 text-[clamp(24px,2.6vw,34px)] leading-[1.3] ${local ? "font-medium" : "font-serif italic"}`}
              />
              <div className="mt-6">
                <Pill on={isSpeaking("script")} onClick={() => speak("script", script)} label={t("listen", lang)} stop={t("stop", lang)} />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-4">
                <h2 className="display inline-flex items-center gap-3 text-[32px]">
                  <Scale size={24} strokeWidth={1.5} className="text-amber" aria-hidden />
                  {t("yourRights", lang)}
                </h2>
                <Pill on={isSpeaking("rights")} onClick={() => speak("rights", rights.join(" "))} label={t("listen", lang)} stop={t("stop", lang)} />
              </div>
              <ol className="mt-4">
                {rights.slice(0, -1).map((r, i) => (
                  <li key={i} className="grid grid-cols-[36px_1fr] border-t border-line py-4 text-[16px] leading-relaxed text-text-2">
                    <span className="mono pt-0.5 text-[12px] text-amber">0{i + 1}</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ol>
              <button
                onClick={() => setShowSp((s) => !s)}
                aria-expanded={showSp}
                className="press mt-2 inline-flex min-h-11 items-center gap-2 border-t border-line pt-4 text-left text-[16px] text-text"
              >
                <ChevronDown size={17} className={`transition-transform ${showSp ? "rotate-180" : ""}`} aria-hidden />
                The station refused: letter to the Superintendent of Police
              </button>
              {showSp && (
                <div className="paper mt-4 rounded-[22px] p-5">
                  <pre className="max-h-80 overflow-auto whitespace-pre-wrap font-sans text-[14px] leading-relaxed">{spLetter}</pre>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(spLetter);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="press mt-3 inline-flex h-10 items-center gap-2 rounded-full border border-paper-line px-4 text-[13px] hover:border-paper-ink"
                  >
                    {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                    {copied ? "Copied" : "Copy the letter"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ── file, then track ──────────────────────────────────────── */}
        <section id="file" className="no-print grid gap-10 border-t border-line py-14 lg:grid-cols-[1fr_1fr] lg:gap-14 lg:py-20">
          {!c.portal ? (
            <div data-enter className="glass rounded-[28px] p-6 sm:p-8">
              <h2 className="display text-[clamp(36px,4vw,52px)]">
                File it <span className="accent">tonight.</span>
              </h2>
              <p className="mt-3 max-w-[42ch] text-[16px] leading-relaxed text-text-2">
                Your name and number go only to the police, with the complaint. You sign it at the station within three days.
              </p>
              <div className="mt-6 space-y-3">
                {(["name", "phone", "address"] as const).map((k) => (
                  <label key={k} className="block">
                    <span className="text-[13px] text-text-2">{k === "name" ? "Full name" : k === "phone" ? "Mobile number" : "Address (optional)"}</span>
                    <input
                      value={contact[k]}
                      onChange={(e) => setContact({ ...contact, [k]: e.target.value })}
                      inputMode={k === "phone" ? "tel" : undefined}
                      type={k === "phone" ? "tel" : "text"}
                      autoComplete={k === "name" ? "name" : k === "phone" ? "tel" : "street-address"}
                      className="mt-1 h-12 w-full rounded-2xl border border-line bg-night/50 px-4 text-[16px] outline-none focus:border-amber/60"
                    />
                  </label>
                ))}
              </div>
              <button
                ref={fileBtn}
                onClick={file}
                disabled={filing || !contact.name.trim() || !contact.phone.trim()}
                className="press btn-primary mt-7 inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full text-[16px] font-medium disabled:opacity-40"
              >
                {filing ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Send size={18} aria-hidden />}
                {filing ? "Submitting" : "Submit to the e-FIR portal"}
              </button>
            </div>
          ) : (
            <div ref={ackCard} className="paper rounded-[28px] p-6 sm:p-8">
              <p className="inline-flex items-center gap-2 text-[14px] font-medium text-sage">
                <Check size={15} aria-hidden /> Submitted to the e-FIR portal
              </p>
              <p className="mono mt-4 text-[11px] uppercase tracking-[0.08em] text-paper-muted">Acknowledgement</p>
              <p className="mono text-[22px]">{c.portal.ackNo}</p>
              <p className="text-[14px] text-paper-muted">{c.portal.station}</p>
              <div className="mt-6">
                <Timeline c={c} />
              </div>
            </div>
          )}

          <div data-enter className="flex flex-col justify-between gap-8">
            <div>
              <h2 className="display text-[clamp(32px,3.4vw,44px)]">
                Every change, <span className="accent">on your phone.</span>
              </h2>
              <p className="mt-3 max-w-[44ch] text-[16px] leading-relaxed text-text-2">
                Scan once. When the station reviews it, registers the FIR or assigns an officer, Telegram tells you.
              </p>
            </div>
            {BOT && (
              <div className="flex items-center gap-5">
                {qr && (
                  <div className="paper rounded-2xl p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qr} alt="QR code to get updates on Telegram" className="h-28 w-28" />
                  </div>
                )}
                <div>
                  <a href={`https://t.me/${BOT}?start=${c.id}`} target="_blank" rel="noreferrer" className="press btn-ghost inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px]">
                    <Send size={14} aria-hidden /> Open @{BOT}
                  </a>
                  {c.telegramChats.length > 0 && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-sage">
                      <Check size={13} aria-hidden /> Telegram connected
                    </p>
                  )}
                  <Link href={`/track?id=${c.id}`} className="link-draw mt-3 block w-fit text-[14px] text-text-2">
                    Track on the web
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      <div className="no-print fixed inset-x-3 bottom-3 z-30 lg:hidden">
        <a href="#file" className="press btn-primary flex h-14 items-center justify-center rounded-full text-[16px] font-medium">
          {c.portal ? "See status" : "File the complaint"}
        </a>
      </div>
    </div>
  );
}
