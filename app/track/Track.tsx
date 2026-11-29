"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Send } from "lucide-react";
import { SosLink, TopBar } from "@/components/Brand";
import { StatusLabel, Timeline } from "@/components/Timeline";
import type { CaseRecord } from "@/lib/types";

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "";

export default function Track() {
  const params = useSearchParams();
  const [id, setId] = useState(params.get("id") ?? "");
  const [c, setC] = useState<CaseRecord | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (q: string) => {
    if (!q.trim()) return;
    setErr(null);
    const res = await fetch(`/api/cases/${encodeURIComponent(q.trim().toUpperCase())}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      setC(null);
      setErr("Nothing found for that reference. It is BAY- followed by six letters and numbers.");
      return;
    }
    setC(data.case);
  }, []);

  useEffect(() => {
    const q = params.get("id");
    if (q) load(q);
  }, [params, load]);

  useEffect(() => {
    if (!c) return;
    const iv = setInterval(() => load(c.id), 5000);
    return () => clearInterval(iv);
  }, [c, load]);

  return (
    <div className="sky relative min-h-dvh">
      <div className="grain pointer-events-none fixed inset-0" aria-hidden />
      <TopBar>
        <SosLink />
      </TopBar>
      <main className="relative z-10 mx-auto grid max-w-[1200px] gap-12 px-5 py-14 sm:px-8 lg:grid-cols-[1fr_460px] lg:gap-16 lg:py-24">
        <div>
          <p className="eyebrow">Track a complaint</p>
          <h1 className="display mt-5 text-[clamp(44px,6vw,84px)]">
            Where is <span className="accent">my complaint?</span>
          </h1>
          <form
            className="mt-10 flex max-w-[520px] items-center gap-2 rounded-full border border-line bg-night/50 p-1.5 focus-within:border-amber/60"
            onSubmit={(e) => {
              e.preventDefault();
              load(id);
            }}
          >
            <label htmlFor="ref" className="sr-only">
              Complaint reference
            </label>
            <input
              id="ref"
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="BAY-XXXXXX"
              autoCapitalize="characters"
              className="mono h-12 min-w-0 flex-1 bg-transparent px-4 text-[18px] uppercase outline-none placeholder:text-text-3"
            />
            <button className="press btn-primary inline-flex h-12 items-center gap-2 rounded-full px-5 text-[15px] font-medium">
              Check <ArrowRight size={16} aria-hidden />
            </button>
          </form>
          {err && <p className="mt-4 text-[16px] text-red">{err}</p>}
          {c && (
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`/complaint/${c.id}`} className="press btn-ghost inline-flex h-11 items-center rounded-full px-4 text-[14px]">
                Read the complaint
              </Link>
              {BOT && (
                <a href={`https://t.me/${BOT}?start=${c.id}`} target="_blank" rel="noreferrer" className="press btn-ghost inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px]">
                  <Send size={14} aria-hidden /> Updates on Telegram
                </a>
              )}
            </div>
          )}
        </div>

        {c && (
          <div className="paper rounded-[28px] p-6 shadow-[0_40px_120px_-40px_rgb(0_0_0/0.7)] sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="mono text-[11px] uppercase tracking-[0.08em] text-paper-muted">{c.portal ? "e-FIR acknowledgement" : "Not filed yet"}</p>
              <span className="rounded-full bg-night px-1 py-1">
                <StatusLabel status={c.status} />
              </span>
            </div>
            <p className="mono mt-2 text-[22px]">{c.portal?.ackNo ?? c.id}</p>
            {c.draft?.subject_en && <p className="mt-1 text-[15px] text-paper-muted">{c.draft.subject_en}</p>}
            {c.portal && (
              <p className="mt-1 text-[14px] text-paper-muted">
                {c.portal.station}
                {c.portal.io ? ` · IO ${c.portal.io}` : ""}
              </p>
            )}
            <div className="mt-6 border-t border-paper-line pt-6">
              <Timeline c={c} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
