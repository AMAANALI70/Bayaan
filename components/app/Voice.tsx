"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { LoaderCircle, Mic, Square, Volume2, Check } from "lucide-react";
import { useSquashy, glint } from "@/lib/client/sakuga";
import type { Line } from "@/lib/slipLines";

gsap.registerPlugin(useGSAP);

export type VoiceState = "idle" | "listening" | "thinking" | "speaking" | "drafting";

/** The amber mic: squashes on press and overshoots on release (Sakuga springs). */
export function MicButton({
  state,
  onClick,
  label,
  size = 96,
}: {
  state: VoiceState;
  onClick: () => void;
  label: string;
  size?: number;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useSquashy(ref);
  const busy = state === "thinking" || state === "drafting";
  const Icon = busy ? LoaderCircle : state === "listening" ? Square : state === "speaking" ? Volume2 : Mic;
  return (
    <div className="relative grid place-items-center" style={{ width: size + 48, height: size + 48 }}>
      {state === "listening" && (
        <>
          <span className="absolute inset-3 animate-ping rounded-full bg-amber/15" style={{ animationDuration: "1.8s" }} aria-hidden />
          <span className="absolute inset-0 rounded-full border border-amber/25" aria-hidden />
        </>
      )}
      <button
        ref={ref}
        type="button"
        onClick={onClick}
        disabled={busy}
        aria-label={label}
        className={`relative grid place-items-center rounded-full transition-colors duration-200 disabled:cursor-wait ${
          busy ? "bg-forest-2 text-sage" : "bg-amber text-amber-ink hover:bg-amber-2"
        } ${state === "listening" ? "shadow-[0_0_80px_-10px_rgb(242_180_90/0.8)]" : "shadow-[0_0_50px_-16px_rgb(242_180_90/0.6)]"}`}
        style={{ width: size, height: size }}
      >
        <Icon
          size={size * 0.3}
          strokeWidth={1.75}
          className={busy ? "animate-spin" : ""}
          fill={state === "listening" ? "currentColor" : "none"}
          aria-hidden
        />
      </button>
    </div>
  );
}

/** Live waveform: bar heights follow the mic level; while Bayaan speaks they breathe. */
export function Waveform({ level, state, bars = 32 }: { level: number; state: VoiceState; bars?: number }) {
  const root = useRef<HTMLDivElement>(null);
  const quick = useRef<((v: number) => void)[]>([]);

  useGSAP(
    () => {
      const els = gsap.utils.toArray<HTMLElement>(".wbar");
      quick.current = els.map((el) => gsap.quickTo(el, "scaleY", { duration: 0.12, ease: "power2.out" }));
      if (state === "speaking") {
        els.forEach((el, i) =>
          gsap.to(el, { scaleY: gsap.utils.random(0.2, 0.9), duration: 0.3, repeat: -1, yoyo: true, repeatRefresh: true, ease: "sine.inOut", delay: i * 0.02 })
        );
      }
    },
    { scope: root, dependencies: [state], revertOnUpdate: true }
  );

  useEffect(() => {
    if (state !== "listening") return;
    quick.current.forEach((q, i) => {
      const shape = 0.35 + 0.65 * Math.abs(Math.sin(i * 0.9 + level * 6));
      q(Math.max(0.08, Math.min(1, level * 1.6 * shape)));
    });
  }, [level, state]);

  return (
    <div ref={root} className="flex h-12 items-center justify-center gap-[3px]" aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          className={`wbar block h-full w-[3px] rounded-full ${state === "idle" || state === "thinking" || state === "drafting" ? "bg-text-3/50" : "bg-amber"}`}
          style={{ transform: "scaleY(0.08)" }}
        />
      ))}
    </div>
  );
}

export type TurnTiming = { heard?: number; firstToken?: number; reply?: number; llm?: number; tts?: number; total?: number; hear?: number };

/** Dvara's pipeline view, per turn — real timings from the server and the browser. */
export function Pipeline({ timing, state }: { timing?: TurnTiming | null; state: VoiceState }) {
  const fmt = (ms?: number) => (ms != null ? `${(ms / 1000).toFixed(1)} s` : "—");
  const steps: [string, number | undefined, boolean][] = [
    ["Heard", timing?.heard, state === "thinking"],
    ["Question", timing?.reply, state === "thinking"],
    ["Voiced", timing?.total, state === "speaking"],
    ["You heard it", timing?.hear, false],
  ];
  const ok = timing?.total != null && timing.total <= 3000;
  return (
    <div>
      <ol className="grid grid-cols-4 gap-px overflow-hidden rounded-2xl border border-line bg-line">
        {steps.map(([k, ms, live]) => (
          <li key={k} className="bg-paper px-2.5 py-2">
            <p className="flex items-center gap-1.5 text-[10.5px] text-text-3">
              <span className="dot !h-1.5 !w-1.5" data-on={live ? "work" : undefined} aria-hidden />
              {k}
            </p>
            <p className="mono mt-0.5 text-[13px] text-text">{fmt(ms)}</p>
          </li>
        ))}
      </ol>
      {timing?.total != null && (
        <p className={`mono mt-1.5 text-[11px] ${ok ? "text-sage" : "text-amber"}`}>
          turn {fmt(timing.total)} · target ≤ 3.0 s · <a href="/pipeline" className="underline" target="_blank" rel="noreferrer">live pipeline</a>
        </p>
      )}
    </div>
  );
}

/** The statement as it builds: captured facts get a check and a small glint. */
export function StatementCard({ lines, caseRef, title = "Your statement so far" }: { lines: Line[]; caseRef?: string | null; title?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    lines.forEach((l) => {
      const key = l.key + ":" + (l.value ?? "");
      if (l.value && !seen.current.has(key)) {
        seen.current.add(key);
        const el = root.current?.querySelector(`[data-line="${l.key}"]`);
        if (el && seen.current.size > 0) {
          gsap.fromTo(el, { backgroundColor: "rgba(242,180,90,0.22)" }, { backgroundColor: "rgba(242,180,90,0)", duration: 1.2, ease: "power2.out" });
          glint(el);
        }
      }
    });
  }, [lines]);

  const filled = lines.filter((l) => l.value).length;
  return (
    <div ref={root} className="paper rounded-[22px] p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <p className="mono text-[11px] uppercase tracking-[0.08em] text-paper-muted">{title}</p>
        <p className="mono text-[11px] text-paper-muted">
          {caseRef ?? "BAY-······"} · {filled}/{lines.length}
        </p>
      </div>
      <dl className="mt-3">
        {lines.map((l) => (
          <div key={l.key} data-line={l.key} className="-mx-2 grid grid-cols-[88px_1fr_16px] items-start gap-3 rounded-lg border-b border-paper-line px-2 py-2 last:border-0">
            <dt className="text-[13px] text-paper-muted">{l.label}</dt>
            <dd className="text-[14px] leading-snug text-paper-ink" lang="en">
              {l.value ?? <span className="mt-1.5 block h-2 w-24 rounded-full bg-paper-2" />}
            </dd>
            {l.value ? <Check size={14} className="mt-0.5 text-sage" aria-hidden /> : <span />}
          </div>
        ))}
      </dl>
    </div>
  );
}
