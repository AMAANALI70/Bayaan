"use client";

/** Words brighten as Bayaan speaks them, so a listener can follow along on screen. */
export function Ribbon({ text, progress, className = "" }: { text: string; progress: number; className?: string }) {
  const parts = text.split(/(\s+)/);
  const total = text.length || 1;
  let pos = 0;
  return (
    <p className={className} aria-live="polite">
      {parts.map((w, i) => {
        const start = pos;
        pos += w.length;
        if (/^\s+$/.test(w)) return w;
        const lit = progress >= 1 || start / total < progress;
        return (
          <span key={i} style={{ opacity: lit ? 1 : 0.3, transition: "opacity 140ms linear" }}>
            {w}
          </span>
        );
      })}
    </p>
  );
}
