"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS: { href: string; label: string; citizen?: boolean }[] = [
  { href: "/portal", label: "Home" },
  { href: "/", label: "File by voice (Bayaan)", citizen: true },
  { href: "/track", label: "Track complaint status", citizen: true },
  { href: "/portal/officer", label: "Officer desk" },
];

/** Portal menu. The officer desk is for police staff, so the citizen links are left out there. */
export function PortalNav() {
  const officer = usePathname()?.startsWith("/portal/officer") ?? false;
  return (
    <nav className="border-t border-white/10 bg-[#0e2f57]">
      <div className="mx-auto flex max-w-[1240px] flex-wrap gap-1 px-2 text-[14px]">
        {LINKS.filter((l) => !(officer && l.citizen)).map(({ href, label }) => (
          <Link key={href} href={href} className="px-3.5 py-2.5 text-white/85 transition-colors hover:bg-white/10 hover:text-white">
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
