import Link from "next/link";
import type { Metadata } from "next";
import { TriangleAlert } from "lucide-react";

// Deliberately plain system type for the government-style portal, distinct from Bayaan
const portalFont = { fontFamily: '"Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif' };

export const metadata: Metadata = {
  title: "Nagrik e-FIR Seva · SIMULATION · Bayaan demo",
  description: "A simulated e-FIR portal built for the Bayaan hackathon demo. Not a government website.",
  robots: { index: false, follow: false },
};

/** Fictional seal — deliberately not any real emblem or police logo. */
function Seal({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="18.5" fill="#0b2545" stroke="#c8a44d" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="13.5" fill="none" stroke="#c8a44d" strokeOpacity=".55" strokeDasharray="1.6 2.2" />
      <path d="M20 10.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" fill="#c8a44d" />
      <text x="20" y="33" textAnchor="middle" fontSize="5.2" fontWeight="700" fill="#c8a44d" fontFamily="sans-serif" letterSpacing=".6">
        e-FIR
      </text>
    </svg>
  );
}

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#f4f6f9] text-[15px] leading-normal text-[#0f172a]" style={portalFont} data-theme="light">
      <div className="bg-[#facc15] text-[12.5px] font-semibold text-[#1c1917]">
        <div className="mx-auto flex max-w-[1240px] items-center justify-center gap-2 px-4 py-1.5 text-center">
          <TriangleAlert size={14} aria-hidden />
          SIMULATION for the Bayaan hackathon demo — not a government website. No real police receive these complaints.
        </div>
      </div>

      <header className="border-b-4 border-[#c8a44d] bg-[#0b2545] text-white">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-4 py-3.5">
          <Link href="/portal" className="flex items-center gap-3.5">
            <Seal size={46} />
            <span>
              <span className="block text-[11px] uppercase tracking-[0.14em] text-[#c8a44d]">Department of Home · Demo State</span>
              <span className="block text-[21px] font-bold leading-tight">Nagrik e-FIR Seva</span>
              <span className="block text-[12px] text-white/70">Online police complaint system</span>
            </span>
          </Link>
          <span className="rounded border border-[#facc15]/60 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#facc15]">
            Demo environment
          </span>
        </div>
        <nav className="border-t border-white/10 bg-[#0e2f57]">
          <div className="mx-auto flex max-w-[1240px] flex-wrap gap-1 px-2 text-[14px]">
            {[
              ["/portal", "Home"],
              ["/", "File by voice (Bayaan)"],
              ["/track", "Track complaint status"],
              ["/portal/officer", "Officer desk"],
            ].map(([href, label]) => (
              <Link key={href} href={href} className="px-3.5 py-2.5 text-white/85 transition-colors hover:bg-white/10 hover:text-white">
                {label}
              </Link>
            ))}
          </div>
        </nav>
      </header>

      {children}

      <footer className="mt-10 border-t border-[#dfe3ea] bg-white">
        <div className="mx-auto grid max-w-[1240px] gap-6 px-4 py-8 text-[13px] text-[#475569] md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="flex gap-3">
            <Seal size={34} />
            <p>
              <span className="block font-semibold text-[#0f172a]">This portal is a simulation.</span>
              It shows how Bayaan would hand complaints to a state e-FIR system through an API. Under BNSS Sec. 173(1)(ii),
              information given electronically is taken on record once the complainant signs it within three days.
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#0f172a]">Emergency</p>
            <p>Police, fire, ambulance: 112</p>
            <p>Cyber fraud: 1930 · Women: 181</p>
          </div>
          <div>
            <p className="font-semibold text-[#0f172a]">Integration</p>
            <p className="font-mono text-[12px]">POST /api/portal/complaints</p>
            <p className="font-mono text-[12px]">PATCH /api/portal/complaints/:id</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
