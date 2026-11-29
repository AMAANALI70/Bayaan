import Link from "next/link";
import { Mic, Search, FileText, ShieldCheck, Clock, Inbox, ChevronRight, Phone } from "lucide-react";
import { listCases } from "@/lib/store";
import { STATUS_LABEL, type CaseStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const fmt = (ts: number) => new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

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
      {/* hero */}
      <section className="bg-gradient-to-b from-[#0e2f57] to-[#14406f] text-white">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-4 py-12 md:grid-cols-[1.2fr_1fr] md:items-center">
          <div>
            <h1 className="text-[34px] font-bold leading-tight md:text-[40px]">File and track police complaints online</h1>
            <p className="mt-3 max-w-[52ch] text-[16px] text-white/80">
              For non-emergency offences. A complaint filed here is forwarded to the police station with jurisdiction, and you can
              follow every step.
            </p>
            <form action="/track" className="mt-6 flex max-w-[520px] overflow-hidden rounded-md bg-white shadow-lg">
              <label htmlFor="id" className="sr-only">
                Reference
              </label>
              <input
                id="id"
                name="id"
                placeholder="Bayaan reference, e.g. BAY-7K3P9Q"
                className="h-12 min-w-0 flex-1 px-4 text-[15px] uppercase text-[#0f172a] outline-none placeholder:normal-case placeholder:text-[#94a3b8]"
              />
              <button className="inline-flex items-center gap-2 bg-[#c8a44d] px-5 font-semibold text-[#0b2545] hover:bg-[#d8b45d]">
                <Search size={16} aria-hidden /> Track
              </button>
            </form>
          </div>
          <div className="grid gap-3">
            <Link href="/" className="group flex items-center gap-4 rounded-lg bg-white p-5 text-[#0f172a] shadow-lg transition-transform hover:-translate-y-0.5">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[#0b2545] text-[#c8a44d]">
                <Mic size={22} aria-hidden />
              </span>
              <span className="flex-1">
                <span className="block text-[17px] font-semibold">File by voice with Bayaan</span>
                <span className="block text-[14px] text-[#475569]">Speak in Hindi, Kannada or English. No form to fill.</span>
              </span>
              <ChevronRight className="text-[#94a3b8] group-hover:text-[#0b2545]" aria-hidden />
            </Link>
            <div className="flex items-center gap-4 rounded-lg border border-white/20 p-4 text-white/90">
              <Phone size={18} aria-hidden />
              <span className="text-[14px]">
                In danger right now? Do not file online — call <b className="text-[#facc15]">112</b>.
              </span>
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

      <section className="mx-auto mt-8 grid max-w-[1240px] gap-6 px-4 md:grid-cols-[1.3fr_1fr]">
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

        {/* recent activity */}
        <div className="rounded-lg border border-[#dfe3ea] bg-white">
          <div className="flex items-center justify-between border-b border-[#eef1f5] px-5 py-3.5">
            <h2 className="text-[16px] font-bold">Recent activity</h2>
            <Link href="/portal/officer" className="text-[13px] font-semibold text-[#0369a1] hover:underline">
              Officer desk →
            </Link>
          </div>
          <ul>
            {cases.slice(0, 6).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 border-b border-[#f1f4f8] px-5 py-3 last:border-0">
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-medium">{c.draft?.subject_en ?? c.category.replace("_", " ")}</span>
                  <span className="block font-mono text-[12px] text-[#64748b]">
                    {c.portal!.ackNo} · {fmt(c.portal!.receivedAt)}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                    c.status === "REJECTED"
                      ? "bg-[#fee2e2] text-[#b91c1c]"
                      : ["FIR_REGISTERED", "INVESTIGATION", "CLOSED"].includes(c.status)
                        ? "bg-[#dcfce7] text-[#15803d]"
                        : "bg-[#fef3c7] text-[#a16207]"
                  }`}
                >
                  {STATUS_LABEL[c.status].en}
                </span>
              </li>
            ))}
            {!cases.length && <li className="px-5 py-6 text-[14px] text-[#64748b]">No complaints yet. File one with Bayaan.</li>}
          </ul>
        </div>
      </section>
    </main>
  );
}
