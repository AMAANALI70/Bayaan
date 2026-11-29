"use client";

import { useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { PhoneFrame, SCREENS } from "./PhoneScreens";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const CHAPTERS = [
  {
    time: "10:31 PM",
    title: "You speak.",
    body: "Hindi, Kannada, English, or all three in one breath. No form and no typing. Bayaan listens until you pause, then sends it on its own.",
    sky: ["#eef0e6", "rgb(140 160 200 / 0.28)"],
  },
  {
    time: "10:32 PM",
    title: "It asks only what is missing.",
    body: "When, where, who, what was taken: one short question at a time, five at most. “Kal raat” becomes 28 November on the record.",
    sky: ["#f1f2e8", "rgb(150 165 200 / 0.24)"],
  },
  {
    time: "10:36 PM",
    title: "You hear it back.",
    body: "The complaint is read aloud in your language. Say “teen ladke the, do nahi” and it is corrected. Sections come from a checked list of the law, never guessed.",
    sky: ["#f5f4e9", "rgb(200 185 170 / 0.28)"],
  },
  {
    time: "9:05 AM",
    title: "At the counter, you have the words.",
    body: "“Not our area” is not an answer. Bayaan reads you the line under BNSS Section 173, and drafts the letter to the SP if the station still refuses.",
    sky: ["#fffae9", "rgb(255 196 120 / 0.42)"],
  },
  {
    time: "11:42 AM",
    title: "Filed, and on your phone.",
    body: "It reaches the e-FIR portal with an acknowledgement number. Every change at the station arrives on Telegram, down to the FIR number.",
    sky: ["#fffeef", "rgb(255 214 140 / 0.38)"],
  },
];

export function Chapters({ skyRef }: { skyRef: React.RefObject<HTMLElement | null> }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useGSAP(
    (_ctx, contextSafe) => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
      // the hour changes with the chapter: night → dawn → late morning
      const setHour = contextSafe!((i: number) => {
        setActive(i);
        const [top, glow] = CHAPTERS[i].sky;
        if (!skyRef.current) return;
        if (reduce.matches) gsap.set(skyRef.current, { "--sky-top": top, "--sky-glow": glow });
        else gsap.to(skyRef.current, { "--sky-top": top, "--sky-glow": glow, duration: 1.1, ease: "power2.out", overwrite: true });
      });
      gsap.utils.toArray<HTMLElement>("[data-chapter]").forEach((el, i) => {
        ScrollTrigger.create({
          trigger: el,
          start: "top 55%",
          end: "bottom 55%",
          onToggle: (self) => self.isActive && setHour(i),
        });
      });
    },
    { scope: root }
  );

  // the screen swap: new screen rises 16px into place (taste: 240–520 ms, no bounce)
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(".screen-live", { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.48, ease: "power3.out" });
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [active], revertOnUpdate: true }
  );

  const Live = SCREENS[active];

  return (
    <div ref={root} className="relative mx-auto grid max-w-[1200px] gap-10 px-5 sm:px-8 lg:grid-cols-[1fr_380px] lg:gap-20">
      <ol>
        {CHAPTERS.map((c, i) => {
          const Screen = SCREENS[i];
          return (
            <li key={c.time} data-chapter className="flex min-h-[78vh] flex-col justify-center border-t border-line py-14 first:border-t-0">
              <p className={`mono text-[13px] transition-colors ${active === i ? "text-amber" : "text-text-3"}`}>{c.time}</p>
              <h3 className="display mt-3 text-[clamp(38px,5.2vw,68px)]">{c.title}</h3>
              <p className="mt-5 max-w-[46ch] text-[18px] leading-relaxed text-text-2">{c.body}</p>
              {/* phones on small screens sit with their chapter */}
              <div className="mt-10 lg:hidden">
                <PhoneFrame>
                  <Screen />
                </PhoneFrame>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="hidden lg:block">
        <div className="sticky top-[calc(50vh-290px)]">
          <PhoneFrame>
            <div className="screen-live h-full">
              <Live />
            </div>
          </PhoneFrame>
          <div className="mt-6 flex justify-center gap-1.5" aria-hidden>
            {CHAPTERS.map((c, i) => (
              <span key={c.time} className={`h-1 rounded-full transition-all duration-300 ${active === i ? "w-8 bg-amber" : "w-3 bg-line-strong"}`} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
