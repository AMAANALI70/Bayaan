"use client";

import { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Pause, Play } from "lucide-react";

gsap.registerPlugin(useGSAP);

type Tok = [string, boolean?]; // [text, isFiller]

interface Scene {
  lang: "hi" | "kn" | "en";
  label: string;
  code: string;
  spoken: Tok[];
  fields: [string, string][];
  section: string;
  formal: string;
}

const SCENES: Scene[] = [
  {
    lang: "hi",
    label: "हिंदी",
    code: "hi-IN",
    spoken: [["woh…", true], ["kal raat"], ["matlab,", true], ["das baje station ke bahar"], ["do ladke bike pe aaye"], ["aur, uh,", true], ["mera phone chheen ke bhaag gaye."]],
    fields: [
      ["When", "28 Nov 2026, ~10 PM"],
      ["Where", "Outside Hubballi railway station"],
      ["What", "Phone snatched, two men on a bike"],
    ],
    section: "BNS 304 · Snatching",
    formal: "On 28 November 2026, at about 10 PM, two men on a motorcycle snatched my mobile phone outside Hubballi railway station.",
  },
  {
    lang: "kn",
    label: "ಕನ್ನಡ",
    code: "kn-IN",
    spoken: [["ಅಂದ್ರೆ…", true], ["ನಿನ್ನೆ ಸಂಜೆ ಬ್ಯಾಂಕ್‌ನಿಂದ ಅಂತ ಕಾಲ್ ಬಂತು,"], ["ಅ…", true], ["OTP ಕೇಳಿದ್ರು, ನಾನು ಕೊಟ್ಟೆ,"], ["₹45,000 ಹೋಯ್ತು."]],
    fields: [
      ["When", "28 Nov 2026, evening"],
      ["How", "Caller posing as the bank, took the OTP"],
      ["Lost", "₹45,000 · call 1930 first"],
    ],
    section: "BNS 319 · IT Act 66D",
    formal: "On the evening of 28 November 2026, a caller claiming to be from my bank obtained my OTP, and ₹45,000 was withdrawn from my account.",
  },
  {
    lang: "en",
    label: "English",
    code: "en-IN",
    spoken: [["So,", true], ["there's this man who"], ["like,", true], ["follows me from the bus stop every evening,"], ["um,", true], ["for two weeks now."]],
    fields: [
      ["What", "Repeated following"],
      ["Since", "About two weeks"],
      ["Where", "From the bus stop, every evening"],
    ],
    section: "BNS 78 · Stalking",
    formal: "For about two weeks, a man has been following me from the bus stop every evening.",
  },
];

const BARS = 28;

export function VoiceToFir() {
  const root = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(
        { motion: "(prefers-reduced-motion: no-preference)", still: "(prefers-reduced-motion: reduce)" },
        (ctx) => {
          const scenes = gsap.utils.toArray<HTMLElement>(".scene");
          if (ctx.conditions?.still) {
            // reduced motion: first scene, final state, nothing moves
            gsap.set(scenes, { autoAlpha: 0 });
            gsap.set(scenes[0], { autoAlpha: 1 });
            gsap.set(".filler", { display: "none" });
            return;
          }
          // waveform: always listening while a scene types in
          gsap.utils.toArray<HTMLElement>(".bar").forEach((b, i) => {
            gsap.to(b, {
              scaleY: gsap.utils.random(0.25, 1),
              duration: gsap.utils.random(0.18, 0.38),
              ease: "sine.inOut",
              repeat: -1,
              yoyo: true,
              repeatRefresh: true,
              delay: i * 0.015,
            });
          });

          const master = gsap.timeline({ repeat: -1 });
          const segs = gsap.utils.toArray<HTMLElement>(".seg-fill");
          scenes.forEach((s, i) => {
            const st = gsap.timeline();
            const words = s.querySelectorAll(".tok");
            const fillers = s.querySelectorAll(".filler");
            const strikes = s.querySelectorAll(".strike");
            const chips = s.querySelectorAll(".chip");
            const formal = s.querySelector(".formal");
            const tag = s.querySelector(".removed");
            st
              .add(() => setActive(i))
              .set(s, { autoAlpha: 1 })
              .set(words, { autoAlpha: 0, y: 6 })
              .set(fillers, { clearProps: "width,marginRight", autoAlpha: 1 })
              .set(strikes, { scaleX: 0 })
              .set(chips, { autoAlpha: 0, y: 14 })
              .set(formal, { autoAlpha: 0, y: 10 })
              .set(tag, { autoAlpha: 0 })
              .to(words, { autoAlpha: 1, y: 0, duration: 0.32, stagger: 0.16, ease: "power2.out" })
              .to(strikes, { scaleX: 1, duration: 0.28, stagger: 0.08, ease: "power2.inOut" }, "+=0.35")
              .to(tag, { autoAlpha: 1, duration: 0.2 }, "<")
              .to(fillers, { width: 0, marginRight: 0, autoAlpha: 0, duration: 0.4, ease: "power3.inOut" }, "+=0.25")
              .to(chips, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.12, ease: "power3.out" }, "+=0.15")
              .to(formal, { autoAlpha: 1, y: 0, duration: 0.7, ease: "power3.out" }, "+=0.1")
              .to(s, { autoAlpha: 0, duration: 0.45, ease: "power2.in" }, "+=2.6");
            // video-style scrubber: this scene's segment fills over the scene's own length
            if (i === 0) master.set(segs, { scaleX: 0 });
            master.add(st);
            master.fromTo(segs[i], { scaleX: 0 }, { scaleX: 1, duration: st.duration(), ease: "none" }, "<");
          });
          tl.current = master;
          return () => {
            tl.current = null;
          };
        }
      );
      return () => mm.revert();
    },
    { scope: root }
  );

  const toggle = () => {
    const t = tl.current;
    if (!t) return;
    if (t.paused()) {
      t.play();
      setPaused(false);
    } else {
      t.pause();
      setPaused(true);
    }
  };

  return (
    <div
      ref={root}
      className="theme-night glass relative overflow-hidden rounded-[28px] p-5 shadow-[0_50px_120px_-40px_rgb(20_34_27/0.55)] sm:p-7"
      aria-label="Example: a spoken account turned into a complaint"
    >
      {/* header: live dot, language chips, pause */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="dot" data-on="listen" aria-hidden />
          <span className="eyebrow">Live demo</span>
        </div>
        <div className="flex items-center gap-1.5">
          {SCENES.map((s, i) => (
            <span
              key={s.code}
              lang={s.lang}
              className={`rounded-full border px-2.5 py-1 text-[12px] transition-colors ${
                active === i ? "border-amber/60 text-amber" : "border-line text-text-3"
              }`}
            >
              {s.label}
            </span>
          ))}
          <button
            onClick={toggle}
            className="press ml-1 grid h-8 w-8 place-items-center rounded-full border border-line text-text-2 hover:text-text"
            aria-label={paused ? "Play the example" : "Pause the example"}
          >
            {paused ? <Play size={13} aria-hidden /> : <Pause size={13} aria-hidden />}
          </button>
        </div>
      </div>

      {/* waveform */}
      <div className="mt-5 flex h-10 items-center gap-[3px]" aria-hidden>
        {Array.from({ length: BARS }, (_, i) => (
          <span key={i} className="bar block h-full w-[3px] origin-center rounded-full bg-amber/80" style={{ transform: `scaleY(${0.3 + ((i * 37) % 10) / 14})` }} />
        ))}
      </div>

      {/* scenes */}
      <div className="relative mt-5 min-h-[470px] sm:min-h-[380px]">
        {SCENES.map((s, si) => (
          <div key={s.code} className="scene absolute inset-0" style={{ opacity: si === 0 ? 1 : 0 }} lang={s.lang}>
            <div className="flex items-center justify-between">
              <p className="eyebrow">What they said · {s.code}</p>
              <p className="removed mono text-[11px] text-amber" style={{ opacity: 0 }}>
                fillers removed
              </p>
            </div>
            <p className="mt-2 text-[18px] leading-relaxed text-text sm:text-[19px]">
              {s.spoken.map(([w, filler], i) =>
                filler ? (
                  <span key={i} className="filler tok relative mr-[0.3em] inline-block overflow-hidden whitespace-nowrap align-bottom text-text-3">
                    {w}
                    <i className="strike absolute left-0 top-1/2 h-[1.5px] w-full origin-left bg-amber" aria-hidden />
                  </span>
                ) : (
                  <span key={i} className="tok mr-[0.3em] inline-block">
                    {w}
                  </span>
                )
              )}
            </p>

            <div className="mt-5 grid grid-cols-1 gap-1.5 sm:grid-cols-3 sm:gap-2">
              {s.fields.map(([k, v]) => (
                <div
                  key={k}
                  className="chip flex items-baseline gap-3 rounded-xl border border-line bg-night/40 px-3 py-2 sm:block sm:rounded-2xl sm:px-3.5 sm:py-2.5"
                  lang="en"
                >
                  <p className="eyebrow w-12 shrink-0 !text-[10px] sm:w-auto">{k}</p>
                  <p className="text-[14px] leading-snug text-text sm:mt-0.5">{v}</p>
                </div>
              ))}
            </div>

            <div className="formal paper mt-4 rounded-2xl px-4 py-3.5" lang="en">
              <div className="flex items-center justify-between gap-3">
                <p className="mono text-[10px] uppercase tracking-[0.08em] text-paper-muted">In the complaint</p>
                <p className="mono text-[11px] text-paper-ink">{s.section}</p>
              </div>
              <p className="mt-1.5 font-serif text-[19px] leading-snug sm:text-[21px]">{s.formal}</p>
            </div>
          </div>
        ))}
      </div>

      {/* scrubber, like a video's progress bar */}
      <div className="mt-5 grid grid-cols-3 gap-2" aria-hidden>
        {SCENES.map((sc, i) => (
          <div key={sc.code}>
            <div className="h-[3px] overflow-hidden rounded-full bg-line">
              <div className="seg-fill h-full origin-left rounded-full bg-amber" style={{ transform: "scaleX(0)" }} />
            </div>
            <p className={`mono mt-1.5 text-[10px] ${active === i ? "text-text-2" : "text-text-3"}`}>{sc.code}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
