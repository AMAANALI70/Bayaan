import Link from "next/link";
import { FileText, ShieldCheck, Clock, Inbox, ChevronRight, Lock } from "lucide-react";
import { listCases } from "@/lib/store";
import type { CaseStatus } from "@/lib/types";

export const dynamic = "force-dynamic";


export default async function PortalHome() {
  const cases = (await listCases(500)).filter((c) => c.portal);
  const count = (s: CaseStatus[]) => cases.filter((c) => s.includes(c.status)).length;
  const reviewTimes = cases
    .map((c) => {
      const sub = c.history.find((h) => h.status === "SUBMITTED")?.at;
      const rev = c.history.find((h) => h.status === "UNDER_REVIEW")?.at;
      return sub && rev ? rev - sub : null;
    })
    .filter((x): x is number => x != null);
  const avgReview = reviewTimes.length ? Math.round(reviewTimes.reduce((a, b) => a + b, 0) / reviewTimes.length / 60000) : null;

  const stats: [string, string | number, typeof Inbox][] = [
    ["Complaints received online", cases.length, Inbox],
    ["Pending review", count(["SUBMITTED", "UNDER_REVIEW"]), Clock],
    ["FIRs registered", count(["FIR_REGISTERED", "INVESTIGATION", "CLOSED"]), ShieldCheck],
    ["Average time to review", avgReview == null ? "—" : avgReview < 1 ? "< 1 min" : `${avgReview} min`, FileText],
  ];

  return (
    <main>
      {/* hero: police staff only (citizens file through the Bayaan app) */}
      <section className="bg-gradient-to-b from-[#0e2f57] to-[#14406f] text-white">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-4 py-12 md:grid-cols-[1.2fr_1fr] md:items-center">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#c8a44d]">For police officers only</p>
            <h1 className="mt-2 text-[34px] font-bold leading-tight md:text-[40px]">Electronic complaints for your station</h1>
            <p className="mt-3 max-w-[52ch] text-[16px] text-white/80">
              Complaints filed through approved apps such as Bayaan arrive here with an acknowledgement number. Review them, register
              the FIR, assign an investigating officer, and every update reaches the complainant.
            </p>
          </div>
          <div className="grid gap-3">
            <Link
              href="/portal/officer"
              className="group flex items-center gap-4 rounded-lg bg-white p-5 text-[#0f172a] shadow-lg transition-transform hover:-translate-y-0.5"
            >
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[#0b2545] text-[#c8a44d]">
                <ShieldCheck size={22} aria-hidden />
              </span>
              <span className="flex-1">
                <span className="block text-[17px] font-semibold">Open the officer desk</span>
                <span className="block text-[14px] text-[#475569]">Officer PIN required. Complaints contain personal details.</span>
              </span>
              <ChevronRight className="text-[#94a3b8] group-hover:text-[#0b2545]" aria-hidden />
            </Link>
            <div className="flex items-center gap-4 rounded-lg border border-white/20 p-4 text-white/90">
              <Lock size={18} aria-hidden />
              <span className="text-[14px]">Authorised police staff only. Access is logged.</span>
            </div>
          </div>
        </div>
      </section>

      {/* stats */}
      <section className="mx-auto -mt-6 max-w-[1240px] px-4">
        <dl className="grid grid-cols-2 overflow-hidden rounded-lg border border-[#dfe3ea] bg-white shadow-sm md:grid-cols-4">
          {stats.map(([label, value, Icon]) => (
            <div key={label} className="flex items-center gap-3 border-[#eef1f5] p-5 [&:not(:last-child)]:border-r">
              <Icon size={22} className="text-[#0369a1]" aria-hidden />
              <div>
                <dd className="text-[26px] font-bold leading-none">{value}</dd>
                <dt className="mt-1 text-[12.5px] text-[#64748b]">{label}</dt>
              </div>
            </div>
          ))}
        </dl>
      </section>

      <section className="mx-auto mt-8 grid max-w-[1240px] gap-6 px-4 ">
        {/* how it works */}
        <div className="rounded-lg border border-[#dfe3ea] bg-white p-6">
          <h2 className="text-[18px] font-bold">How an electronic complaint is handled</h2>
          <ol className="mt-4 space-y-4">
            {[
              ["Received", "The complaint reaches the portal with an acknowledgement number, through the citizen or an approved app such as Bayaan."],
              ["Forwarded", "It is routed to the police station with jurisdiction. A Zero FIR is registered if the place falls elsewhere."],
              ["Signed within three days", "Under BNSS Sec. 173(1)(ii), the complainant signs the information at the station to put it on record."],
              ["FIR registered", "The FIR number is issued; the complainant can track the investigation online."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e0f2fe] text-[14px] font-bold text-[#0369a1]">{i + 1}</span>
                <span>
                  <span className="block font-semibold">{t}</span>
                  <span className="block text-[14px] text-[#475569]">{d}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </main>
  );
}
