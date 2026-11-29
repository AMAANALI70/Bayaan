"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Phone,
  AudioWaveform,
  Scissors,
  Mic,
  Languages,
  Sparkles,
  Zap,
  ShieldCheck,
  Volume2,
  Headphones,
  FileText,
  Landmark,
  Send,
  CheckCircle2,
  Circle,
  MinusCircle,
  type LucideIcon,
} from "lucide-react";
import { Mark } from "@/components/Brand";

type Status = "pending" | "live" | "done" | "skipped" | "error";
interface Stage {
  status: Status;
  ms?: number;
  provider?: string;
  detail?: string;
}
interface Trace {
  id: string;
  caseId: string;
  lang: string;
  startedAt: number;
  updatedAt: number;
  stages: Record<string, Stage | undefined>;
  totalMs?: number;
  hearMs?: number;
  userText?: string;
  replyText?: string;
  textHidden?: boolean; // public link: the words are hidden without the officer PIN
}

const TARGET = 3000;

const NODE: Record<string, { title: string; sub: string; icon: LucideIcon; tint: string }> = {
  caller: { title: "Caller", sub: "speaking", icon: Phone, tint: "#22a55b" },
  vad: { title: "Voice Activity", sub: "browser VAD · end of speech", icon: AudioWaveform, tint: "#e5484d" },
  chunks: { title: "Live Transcription", sub: "pieces cut at pauses, sent while speaking", icon: Scissors, tint: "#8e8c99" },
  stt: { title: "Speech to Text", sub: "Sarvam Saaras v4 · Whisper fallback", icon: Mic, tint: "#2f7cf6" },
  language: { title: "Language", sub: "hi-IN · kn-IN · en-IN", icon: Languages, tint: "#12a594" },
  llm: { title: "LLM", sub: "Groq gpt-oss-120b · streamed", icon: Sparkles, tint: "#8e4ec6" },
  shortcut: { title: "Code Shortcut", sub: "cached acknowledgement · no LLM round trip", icon: Zap, tint: "#f5b800" },
  guards: { title: "Guards & Filters", sub: "topic guard · finish phrases · facts only", icon: ShieldCheck, tint: "#0d9488" },
  tts: { title: "Text to Speech", sub: "Sarvam Bulbul v4-flash · starts at the question line", icon: Volume2, tint: "#e5487d" },
  hears: { title: "Caller Hears", sub: "stop speaking → first sound", icon: Headphones, tint: "#22a55b" },
  draft: { title: "Complaint Draft", sub: "LLM + verified BNS list · bilingual", icon: FileText, tint: "#b5650c" },
  portal: { title: "e-FIR Portal", sub: "simulated state API · acknowledgement", icon: Landmark, tint: "#0f172a" },
  telegram: { title: "Telegram", sub: "status pushed to the citizen", icon: Send, tint: "#229ed9" },
};

const ms = (v?: number) => (v == null ? "" : v < 1000 ? `${v} ms` : `${(v / 1000).toFixed(2)} s`);

function Node({ k, s, compact = false }: { k: string; s?: Stage; compact?: boolean }) {
  const n = NODE[k];
  const status: Status = s?.status ?? "pending";
  const live = status === "live";
  const Icon = n.icon;
  return (
    <div
      className={`relative z-10 flex w-full items-center gap-3 rounded-2xl border bg-white px-3.5 py-3 transition-shadow ${
        live ? "border-[#2f7cf6] shadow-[0_0_0_4px_rgb(47_124_246/0.14)]" : "border-[#e6e6df] shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
      } ${compact ? "max-w-[300px]" : "max-w-[380px]"}`}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: n.tint }}>
        <Icon size={18} strokeWidth={2} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="text-[14px] font-semibold text-[#14221b]">{n.title}</span>
        </span>
        <span className="block truncate text-[12px] text-[#6b746d]">{[s?.provider, s?.detail ?? n.sub].filter(Boolean).join(" · ")}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-[12px]">
        {live ? (
          <span className="flex items-center gap-1.5 text-[#2f7cf6]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#2f7cf6]" /> Live
          </span>
        ) : status === "done" ? (
          <span className="flex items-center gap-1.5 text-[#14221b]">
            {s?.ms != null ? <span className="font-mono">{ms(s.ms)}</span> : "Done"}
            <CheckCircle2 size={15} className="text-[#22a55b]" aria-hidden />
          </span>
        ) : status === "skipped" ? (
          <span className="flex items-center gap-1 text-[#8a918b]">
            <MinusCircle size={14} aria-hidden /> skipped
          </span>
        ) : (
          <Circle size={14} className="text-[#c9cdc6]" aria-hidden />
        )}
      </span>
    </div>
  );
}

function Edge({ label }: { label?: string }) {
  return (
    <div className="relative flex h-7 justify-center" aria-hidden>
      <span className="h-full w-px bg-[#c9cdc6]" />
      {label && <span className="absolute top-1/2 -translate-y-1/2 translate-x-[calc(50%+10px)] whitespace-nowrap text-[11px] text-[#6b746d]">{label}</span>}
    </div>
  );
}

/** Two parallel nodes with curved split/merge edges (LLM ‖ code shortcut). */
function Branch({ left, right, tr, tag }: { left: string; right: string; tr: Trace | null; tag: string }) {
  return (
    <div className="relative">
      <svg className="absolute inset-x-0 top-0 h-8 w-full" viewBox="0 0 400 32" preserveAspectRatio="none" aria-hidden>
        <path d="M200 0 C200 16, 100 12, 100 32" fill="none" stroke="#c9cdc6" />
        <path d="M200 0 C200 16, 300 12, 300 32" fill="none" stroke="#c9cdc6" />
      </svg>
      <div className="flex justify-center pt-1">
        <span className="relative z-10 -mb-1 rounded-full border border-[#e6e6df] bg-white px-2.5 py-0.5 text-[11px] text-[#4c5a51]">{tag}</span>
      </div>
      <div className="grid grid-cols-2 gap-4 pt-5">
        <div className="flex justify-center">
          <Node k={left} s={tr?.stages[left]} compact />
        </div>
        <div className="flex justify-center">
          <Node k={right} s={tr?.stages[right]} compact />
        </div>
      </div>
      <svg className="h-8 w-full" viewBox="0 0 400 32" preserveAspectRatio="none" aria-hidden>
        <path d="M100 0 C100 18, 200 14, 200 32" fill="none" stroke="#c9cdc6" />
        <path d="M300 0 C300 18, 200 14, 200 32" fill="none" stroke="#c9cdc6" />
      </svg>
    </div>
  );
}

function Group({ label, children, active }: { label: string; children: React.ReactNode; active?: boolean }) {
  return (
    <section className={`rounded-[26px] border bg-[#fbfbf6]/90 px-5 pb-6 pt-4 ${active ? "border-[#2f7cf6]/40" : "border-[#ececE4]"}`}>
      <p className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#6b746d]">
        <span className={`h-1.5 w-1.5 rounded-full ${active ? "animate-pulse bg-[#2f7cf6]" : "bg-[#b8bdb5]"}`} /> {label}
      </p>
      <div className="flex flex-col items-stretch">{children}</div>
    </section>
  );
}

const Center = ({ children }: { children: React.ReactNode }) => <div className="flex justify-center">{children}</div>;

export default function PipelinePage() {
  const [tr, setTr] = useState<Trace | null>(null);
  const [hist, setHist] = useState<Trace[]>([]);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        // the officer PIN (saved by the officer desk in this browser) unlocks the caller's words
        const pin = sessionStorage.getItem("officer-pin") ?? "";
        const d = await fetch("/api/trace", { cache: "no-store", headers: pin ? { "x-officer-pin": pin } : {} }).then((r) => r.json());
        if (!stop) {
          setTr(d.latest);
          setHist(d.history ?? []);
          setOnline(true);
        }
      } catch {
        setOnline(false);
      }
      if (!stop) setTimeout(tick, 700);
    };
    tick();
    return () => {
      stop = true;
    };
  }, []);

  const st = (k: string) => tr?.stages[k]?.status;
  const listeningLive = st("stt") === "live";
  const respondingLive = !listeningLive && (st("llm") === "live" || st("tts") === "live");
  const total = tr?.totalMs;
  const okTotal = total != null && total <= TARGET;
  const turns = hist.filter((h) => h.totalMs != null).slice(0, 20).reverse();
  const within = turns.filter((h) => (h.totalMs ?? 99999) <= TARGET).length;

  return (
    <div
      className="min-h-dvh bg-[#fffeef] text-[#14221b]"
      style={{ backgroundImage: "radial-gradient(rgb(20 34 27 / 0.12) 1px, transparent 1px)", backgroundSize: "18px 18px" }}
    >
      <header className="sticky top-0 z-20 border-b border-[#e6e6df] bg-[#fffeef]/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <Mark size={22} />
            <span className="text-[15px] font-semibold">Bayaan</span>
            <span className="text-[14px] text-[#6b746d]">/ live pipeline</span>
          </Link>
          <span className="flex items-center gap-2 font-mono text-[12px] text-[#6b746d]">
            <span className={`h-2 w-2 rounded-full ${online ? "bg-[#22a55b]" : "bg-[#e5484d]"}`} />
            {tr ? `${tr.caseId} · ${tr.lang}-IN` : "waiting for a turn"}
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1200px] gap-8 px-5 py-8 lg:grid-cols-[1fr_360px]">
        {/* the graph */}
        <div className="mx-auto w-full max-w-[640px] space-y-4">
          <Group label="Listening" active={listeningLive}>
            <Center>
              <Node k="caller" s={tr?.stages.caller} />
            </Center>
            <Edge />
            <Center>
              <Node k="vad" s={tr?.stages.vad} />
            </Center>
            <Edge label={tr?.stages.caller?.ms != null ? `speech ${ms(tr.stages.caller.ms)}` : undefined} />
            <Center>
              <Node k="chunks" s={tr?.stages.chunks} />
            </Center>
            <Edge />
            <Center>
              <Node k="stt" s={tr?.stages.stt} />
            </Center>
          </Group>

          <div className="flex justify-center" aria-hidden>
            <span className="h-6 w-px bg-[#c9cdc6]" />
          </div>

          <Group label="Responding" active={respondingLive}>
            <Center>
              <Node k="language" s={tr?.stages.language} />
            </Center>
            <Branch left="llm" right="shortcut" tr={tr} tag="ack · finish phrase · danger" />
            <Center>
              <Node k="guards" s={tr?.stages.guards} />
            </Center>
            <Edge />
            <Center>
              <Node k="tts" s={tr?.stages.tts} />
            </Center>
            <Edge />
            <Center>
              <Node k="hears" s={tr?.stages.hears} />
            </Center>
          </Group>

          <div className="flex justify-center" aria-hidden>
            <span className="h-6 w-px bg-[#c9cdc6]" />
          </div>

          <Group label="Filing">
            <Center>
              <Node k="draft" s={tr?.stages.draft} />
            </Center>
            <Edge />
            <Center>
              <Node k="portal" s={tr?.stages.portal} />
            </Center>
            <Edge />
            <Center>
              <Node k="telegram" s={tr?.stages.telegram} />
            </Center>
          </Group>
        </div>

        {/* the benchmark */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-[22px] border border-[#e6e6df] bg-white p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#6b746d]">Last turn</p>
            <p className={`mt-2 font-serif text-[52px] leading-none ${total == null ? "text-[#c9cdc6]" : okTotal ? "text-[#1e7b3a]" : "text-[#b5650c]"}`}>
              {total == null ? "—" : `${(total / 1000).toFixed(2)}s`}
            </p>
            <p className="mt-1 text-[13px] text-[#6b746d]">server: speech in → reply voiced · target ≤ 3.00 s</p>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#efefe7] pt-4">
              <div>
                <p className="text-[12px] text-[#6b746d]">First sound heard</p>
                <p className="font-mono text-[18px]">{tr?.hearMs != null ? ms(tr.hearMs) : "—"}</p>
              </div>
              <div>
                <p className="text-[12px] text-[#6b746d]">Question ready</p>
                <p className="font-mono text-[18px]">{tr?.stages.llm?.detail?.match(/question at (\d+)/)?.[1] ? `${tr.stages.llm.detail.match(/question at (\d+)/)![1]} ms` : "—"}</p>
              </div>
            </div>
          </div>

          {tr?.textHidden && (
            <p className="rounded-[22px] border border-[#e6e6df] bg-white p-5 text-[13px] leading-relaxed text-[#6b746d]">
              What the caller said is hidden on the public link. Unlock the officer desk (<a className="underline" href="/portal/officer">/portal/officer</a>) in this browser to see it here.
            </p>
          )}
          {(tr?.userText || tr?.replyText) && (
            <div className="space-y-2 rounded-[22px] border border-[#e6e6df] bg-white p-5 text-[14px] leading-relaxed">
              {tr?.userText && (
                <p>
                  <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#6b746d]">Caller</span>
                  {tr.userText}
                </p>
              )}
              {tr?.replyText && (
                <p>
                  <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#b5650c]">Bayaan</span>
                  {tr.replyText}
                </p>
              )}
            </div>
          )}

          <div className="rounded-[22px] border border-[#e6e6df] bg-white p-5">
            <div className="flex items-baseline justify-between">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#6b746d]">Recent turns</p>
              <p className="font-mono text-[12px]">
                {within}/{turns.length} ≤ 3 s
              </p>
            </div>
            <div className="relative mt-4 flex h-28 items-end gap-1.5">
              <span className="absolute inset-x-0 border-t border-dashed border-[#e5484d]/60" style={{ bottom: `${(TARGET / 6000) * 100}%` }} aria-hidden />
              <span className="absolute right-0 font-mono text-[10px] text-[#e5484d]" style={{ bottom: `calc(${(TARGET / 6000) * 100}% + 2px)` }}>
                3 s
              </span>
              {turns.map((h) => (
                <span
                  key={h.id}
                  title={`${h.caseId} · ${ms(h.totalMs)}`}
                  className={`flex-1 rounded-t ${(h.totalMs ?? 0) <= TARGET ? "bg-[#22a55b]/75" : "bg-[#b5650c]/80"}`}
                  style={{ height: `${Math.min(100, ((h.totalMs ?? 0) / 6000) * 100)}%` }}
                />
              ))}
              {!turns.length && <p className="text-[13px] text-[#6b746d]">Speak to Bayaan to see turns here.</p>}
            </div>
          </div>

          <Link href="/" className="block text-center text-[13px] text-[#6b746d] underline underline-offset-4">
            Open Bayaan in another tab and start speaking
          </Link>
        </aside>
      </main>
    </div>
  );
}
