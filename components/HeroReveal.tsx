"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

/** One-time entrance: [data-line] rises from its mask, then [data-follow] fades up. ~1.1 s total. */
export function HeroReveal({ children, className }: { children: React.ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline({ defaults: { ease: "power4.out" } })
          .from("[data-line]", { yPercent: 110, duration: 0.7, stagger: 0.08 })
          .from("[data-follow]", { y: 12, autoAlpha: 0, duration: 0.52, stagger: 0.06, ease: "power2.out" }, "-=0.35");
      });
      return () => mm.revert();
    },
    { scope: root }
  );
  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}
