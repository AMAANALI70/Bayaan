import Link from "next/link";
import { Phone } from "lucide-react";

/** Mark: three voice bars resolving into one written line. */
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden>
      <rect x="3" y="8" width="2.6" height="10" rx="1.3" fill="var(--amber)" />
      <rect x="8" y="4" width="2.6" height="18" rx="1.3" fill="var(--amber)" />
      <rect x="13" y="9.5" width="2.6" height="7" rx="1.3" fill="var(--amber)" />
      <rect x="18" y="12" width="6" height="2.4" rx="1.2" fill="var(--text)" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5" aria-label="Bayaan home">
      <Mark />
      <span className="text-[19px] font-medium tracking-[-0.03em]">Bayaan</span>
      <span className="hidden text-[13px] text-text-3 sm:inline" lang="hi">
        बयान
      </span>
    </Link>
  );
}

export function SosLink({ label = "112" }: { label?: string }) {
  return (
    <a
      href="tel:112"
      className="press no-print inline-flex h-10 items-center gap-2 rounded-full border border-red/40 px-3.5 text-[14px] font-medium text-red hover:bg-red hover:text-night"
      aria-label="Emergency: call 112"
    >
      <Phone size={14} strokeWidth={2.25} aria-hidden />
      {label}
    </a>
  );
}

/** App top bar (inner pages). */
export function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-night/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-5 sm:px-8">
        <Logo />
        <div className="flex items-center gap-2">{children}</div>
      </div>
    </header>
  );
}
