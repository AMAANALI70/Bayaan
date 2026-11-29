"use client";

import Link from "next/link";

/** Portal menu. The portal is for police staff only; citizens use the Bayaan app itself. */
const LINKS: [string, string][] = [
  ["/portal", "Home"],
  ["/portal/officer", "Officer desk"],
];

export function PortalNav() {
  return (
    <nav className="border-t border-white/10 bg-[#0e2f57]">
      <div className="mx-auto flex max-w-[1240px] flex-wrap gap-1 px-2 text-[14px]">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className="px-3.5 py-2.5 text-white/85 transition-colors hover:bg-white/10 hover:text-white">
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
