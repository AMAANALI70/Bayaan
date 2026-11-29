"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, Phone } from "lucide-react";
import { Logo, SosLink } from "@/components/Brand";
import { HeroReveal } from "@/components/HeroReveal";
import { VoiceToFir } from "./VoiceToFir";
import { Chapters } from "./Chapters";
import { KeyBanner } from "@/components/KeyBanner";

const LANGS = [
  { code: "hi", label: "हिंदी" },
  { code: "kn", label: "ಕನ್ನಡ" },
  { code: "en", label: "English" },
];

function SpeakIn({ size = "lg" }: { size?: "lg" | "md" }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={`mr-1 text-text-2 ${size === "lg" ? "text-[15px]" : "text-[14px]"}`}>Speak in</span>
      {LANGS.map((l, i) => (
        <Link
          key={l.code}
          href={`/case?lang=${l.code}`}
          lang={l.code}
          className={`press group inline-flex items-center gap-2 rounded-full font-medium ${
            size === "lg" ? "h-12 px-5 text-[16px]" : "h-11 px-4 text-[15px]"
          } ${i === 0 ? "btn-primary" : "btn-ghost hover:bg-text hover:text-night"}`}
        >
          {l.label}
          <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      ))}
    </div>
  );
}

const PIPE = [
  ["Your voice", "any phone, any browser"],
  ["Heard", "Sarvam Saaras · Whisper fallback"],
  ["Understood", "Groq gpt-oss-120b"],
  ["Checked", "BNS 2023, verified list"],
  ["Filed", "e-FIR portal API"],
  ["Tracked", "Telegram, every change"],
];

export function Landing() {
  const sky = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <div ref={sky} className="sky relative min-h-dvh" style={{ backgroundAttachment: "fixed" }}>
      <div className="grain pointer-events-none fixed inset-0 z-0" aria-hidden />

      {/* nav */}
      <header className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${scrolled ? "border-b border-line bg-night/70 backdrop-blur-md" : ""}`}>
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
          <Logo />
          <nav className="hidden items-center gap-7 text-[14px] text-text-2 md:flex">
            <a href="#problem" className="link-draw hover:text-text">The problem</a>
            <a href="#how" className="link-draw hover:text-text">How it works</a>
            <a href="#voices" className="link-draw hover:text-text">Languages</a>
            <Link href="/track" className="link-draw hover:text-text">Track a complaint</Link>
          </nav>
          <div className="flex items-center gap-2">
            <SosLink />
            <Link href="/case?lang=hi" className="press btn-primary hidden h-10 items-center rounded-full px-4 text-[14px] font-medium sm:inline-flex">
              Start speaking
            </Link>
          </div>
        </div>
        <KeyBanner compact />
      </header>

      <main className="relative z-10">
        {/* ── 1 · hero ─────────────────────────────────────────────── */}
        <HeroReveal className="mx-auto grid min-h-dvh max-w-[1200px] items-center gap-12 px-5 pb-16 pt-28 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-20">
          <div>
            <p data-follow className="eyebrow">
              Voice-first police complaints · Civic services
            </p>
            <h1 className="display mt-6 text-[clamp(48px,6.6vw,92px)]">
              <span className="line-mask">
                <span data-line>Tell it the way</span>
              </span>
              <span className="line-mask">
                <span data-line>it happened.</span>
              </span>
              <span className="line-mask">
                <span data-line className="accent">Bayaan writes the FIR.</span>
              </span>
            </h1>
            <p data-follow className="mt-7 max-w-[44ch] text-[18px] leading-relaxed text-text-2 sm:text-[19px]">
              Speak in Hindi, Kannada or English, as messily as the night was. Bayaan asks what is missing, reads the complaint
              back, gives you the words for the counter, and files it.
            </p>
            <div data-follow className="mt-9">
              <SpeakIn />
            </div>
            <div data-follow className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
              <a href="#how" className="link-draw inline-flex items-center gap-2 text-[15px] text-text">
                See one night, start to finish <ArrowDown size={15} aria-hidden />
              </a>
              <span className="mono text-[12px] text-text-3">Zero FIR · BNSS 2023 s.173 · any station</span>
            </div>
          </div>
          <div data-follow>
            <VoiceToFir />
          </div>
        </HeroReveal>

        {/* ── 2 · the problem ──────────────────────────────────────── */}
        <section id="problem" className="border-t border-line">
          <div className="mx-auto grid min-h-[90vh] max-w-[1200px] content-center gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1.3fr_1fr] lg:items-end">
            <h2 className="display text-[clamp(44px,6vw,84px)]">
              The hardest part of reporting a crime <span className="accent">is the paperwork.</span>
            </h2>
            <ul className="space-y-0">
              {[
                ["“Not our area.”", "The most common way a complaint dies at the counter, although any station must register a Zero FIR."],
                ["“Write it properly.”", "Formal Hindi or English, sections, IMEI numbers: hardest for the people most often turned away."],
                ["“Come back tomorrow.”", "For a UPI fraud, tomorrow is too late. The first hours decide if the money can be frozen."],
              ].map(([q, d]) => (
                <li key={q} className="border-t border-line py-5">
                  <p className="font-serif text-[26px] italic leading-tight text-amber">{q}</p>
                  <p className="mt-2 text-[16px] leading-relaxed text-text-2">{d}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── 3 · one night, chapter by chapter ─────────────────────── */}
        <section id="how" className="border-t border-line pt-24">
          <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
            <h2 className="display max-w-[16ch] text-[clamp(44px,6vw,84px)]">
              One night, <span className="accent">from statement to FIR.</span>
            </h2>
          </div>
          <div className="mt-10">
            <Chapters skyRef={sky} />
          </div>
        </section>

        {/* ── 4 · voices + pipeline ────────────────────────────────── */}
        <section id="voices" className="border-t border-line">
          <div className="mx-auto max-w-[1200px] px-5 py-28 sm:px-8">
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ["नमस्ते", "hi-IN", "Hindi and Hinglish", "hi"],
                ["ನಮಸ್ಕಾರ", "kn-IN", "Kannada", "kn"],
                ["Hello", "en-IN", "Indian English", "en"],
              ].map(([g, code, name, l]) => (
                <Link
                  key={code}
                  href={`/case?lang=${l}`}
                  className="press group rounded-[24px] border border-line p-6 hover:border-amber/50 hover:bg-forest/30"
                >
                  <p lang={l} className="display text-[clamp(40px,4.6vw,60px)] group-hover:text-amber">
                    {g}
                  </p>
                  <p className="mt-6 flex items-center justify-between text-[14px] text-text-2">
                    {name} <span className="mono text-[12px] text-text-3">{code}</span>
                  </p>
                </Link>
              ))}
            </div>

            <div className="mt-20 grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:items-end">
              <h2 className="display text-[clamp(36px,4.4vw,60px)]">
                Under the hood, <span className="accent">about a second a turn.</span>
              </h2>
              <p className="max-w-[52ch] text-[17px] leading-relaxed text-text-2">
                Each reply is heard, understood and spoken in roughly 1–1.5 seconds on our test runs. Legal sections are picked
                only from a checked list of the BNS, so the model cannot invent one.
              </p>
            </div>
            <ol className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-[24px] border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
              {PIPE.map(([k, v], i) => (
                <li key={k} className="bg-night-2/90 p-5">
                  <p className="mono text-[12px] text-amber">0{i + 1}</p>
                  <p className="mt-3 text-[18px] font-medium">{k}</p>
                  <p className="mt-1 text-[13px] leading-snug text-text-3">{v}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── 5 · close ────────────────────────────────────────────── */}
        <section className="border-t border-line">
          <div className="mx-auto flex min-h-[80vh] max-w-[1200px] flex-col justify-center px-5 py-24 sm:px-8">
            <h2 className="display max-w-[14ch] text-[clamp(52px,8vw,120px)]">
              When it happens, <span className="accent">open Bayaan.</span>
            </h2>
            <div className="mt-10">
              <SpeakIn />
            </div>
            <ul className="mt-16 grid gap-px overflow-hidden rounded-[20px] border border-line bg-line sm:grid-cols-3">
              {[
                ["112", "Danger right now"],
                ["1930", "Money taken online"],
                ["181", "Women's helpline"],
              ].map(([n, d]) => (
                <li key={n} className="bg-night/90">
                  <a href={`tel:${n}`} className="press flex items-center justify-between gap-4 p-5 hover:bg-forest/40">
                    <span>
                      <span className={`display block text-[40px] ${n === "112" ? "text-red" : ""}`}>{n}</span>
                      <span className="text-[14px] text-text-2">{d}</span>
                    </span>
                    <Phone size={18} className="text-text-3" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13px] text-text-3 sm:px-8">
          <span>Bayaan · built for India Runs on Voice, Scaler × Wispr Flow</span>
          <span className="flex flex-wrap gap-5">
            <Link href="/track" className="link-draw hover:text-text">Track a complaint</Link>
            <Link href="/portal" className="link-draw hover:text-text">e-FIR portal (simulation)</Link>
            <span>Not legal advice</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
