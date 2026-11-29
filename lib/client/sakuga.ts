"use client";

import { useEffect, type RefObject } from "react";

/**
 * Sakuga VFX (finktheartist/sakuga-vfx, MIT) — loaded once from /vendor/sakuga-core.js.
 * We use two of its beats only, per its rules (plain at rest, effects on the moment of change):
 *  - squashy(): the mic key squashes while held and overshoots on release (springs, not easings)
 *  - stamp():   the hit frame when a complaint is filed — burst + ring + ticks, no lettering
 */
type FX = {
  P: Record<string, unknown>;
  calm: boolean;
  at: (el: Element, fx?: number, fy?: number) => { x: number; y: number; w: number; h: number };
  burst: (x: number, y: number, o?: object) => void;
  ring: (x: number, y: number, o?: object) => void;
  ticks: (x: number, y: number, o?: object) => void;
  kira: (x: number, y: number, o?: object) => void;
  lines: (x: number, y: number, o?: object) => void;
  squashy: (el: HTMLElement, o?: object) => { step: (dt: number) => void };
};

function fx(): FX | null {
  if (typeof window === "undefined") return null;
  const f = (window as unknown as { SakugaFX?: FX }).SakugaFX;
  if (!f) return null;
  // two tones and a line, in Bayaan's colours (no pink, no violet)
  Object.assign(f.P, { fill: "#fff3dc", shade: "#f2b45a", line: "#2a1a05", accent: "#ffd08a", ink: "#050d0a" });
  return f;
}

/** The filing hit: an impact star with a ring and three accent wedges. */
export function stamp(el: Element | null) {
  const f = fx();
  if (!f || !el) return;
  const p = f.at(el, 0.5, 0.5);
  f.burst(p.x, p.y, { r: Math.min(80, p.w * 0.35), spikes: 14, life: 0.36 });
  f.ring(p.x, p.y, { rx: p.w * 0.42, ry: p.h * 0.6, life: 0.5, w: 4 });
  f.ticks(p.x + p.w * 0.36, p.y - p.h * 0.2, { n: 3, r: 18 });
  f.kira(p.x - p.w * 0.38, p.y - p.h * 0.1, { r: 10 });
}

/** A small glint, e.g. when a fact gets captured. */
export function glint(el: Element | null) {
  const f = fx();
  if (!f || !el) return;
  const p = f.at(el, 1, 0.5);
  f.kira(p.x - 6, p.y, { r: 7, life: 0.45 });
}

/** Squash-and-overshoot press on an element, driven by the core's springs. */
export function useSquashy(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let sq: { step: (dt: number) => void } | null = null;
    let tries = 0;
    const attach = () => {
      const f = fx();
      if (!f || !ref.current) {
        if (tries++ < 40) raf = requestAnimationFrame(attach);
        return;
      }
      sq = f.squashy(ref.current, { low: 0.86, wide: 0.5 });
      const loop = (t: number) => {
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
        last = t;
        sq?.step(dt);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    };
    attach();
    return () => cancelAnimationFrame(raf);
  }, [ref]);
}
