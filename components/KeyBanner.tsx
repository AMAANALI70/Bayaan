"use client";

import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";

type Keys = { sarvam: boolean; groq: boolean; ready: boolean; telegram: boolean };

/** Shown when the server has no AI keys: the app still runs, voice features say what is missing. */
export function KeyBanner({ compact = false }: { compact?: boolean }) {
  const [keys, setKeys] = useState<Keys | null>(null);
  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setKeys(d.keys))
      .catch(() => {});
  }, []);
  if (!keys || keys.ready) return null;
  return (
    <div role="status" className={`no-print relative z-20 border-b border-amber/30 bg-amber/10 text-text ${compact ? "text-[13px]" : "text-[14px]"}`}>
      <div className="mx-auto flex max-w-[1200px] items-start gap-2.5 px-5 py-2.5 sm:px-8">
        <KeyRound size={16} className="mt-0.5 shrink-0 text-amber" aria-hidden />
        <p>
          <b>Key not set:</b> this server has no <span className="mono">SARVAM_API_KEY</span> or <span className="mono">GROQ_API_KEY</span>, so speech
          and the AI are off. Pages still work; add a key to <span className="mono">.env</span> (see <span className="mono">.env.example</span>) and restart to
          enable the voice conversation.
        </p>
      </div>
    </div>
  );
}
