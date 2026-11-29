import { Check } from "lucide-react";
import { STATUS_LABEL, type CaseRecord, type CaseStatus } from "@/lib/types";

const ORDER: CaseStatus[] = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "FIR_REGISTERED", "INVESTIGATION", "CLOSED"];

export function StatusLabel({ status }: { status: CaseStatus }) {
  const tone =
    status === "REJECTED" ? "text-red border-red/40" : status === "DRAFT" ? "text-text-2 border-line-strong" : "text-sage border-sage/40";
  return (
    <span className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-[12px] ${tone}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {STATUS_LABEL[status].en}
    </span>
  );
}

function when(ts: number) {
  return new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

/** Vertical status rail, for use on paper. */
export function Timeline({ c }: { c: CaseRecord }) {
  const reached = new Set(c.history.map((h) => h.status));
  const steps = c.status === "REJECTED" ? [...ORDER.filter((s) => reached.has(s)), "REJECTED" as CaseStatus] : ORDER;
  return (
    <ol className="relative">
      <span className="absolute bottom-3 left-[9px] top-3 w-px bg-paper-line" aria-hidden />
      {steps.map((s) => {
        const ev = [...c.history].reverse().find((h) => h.status === s);
        const current = c.status === s;
        return (
          <li key={s} className="relative flex gap-4 pb-4 last:pb-0">
            <span
              className={`relative z-10 mt-0.5 grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full ${
                current ? "bg-paper-ink text-paper ring-4 ring-amber/40" : ev ? "bg-paper-ink text-paper" : "border border-paper-line bg-paper"
              } ${s === "REJECTED" ? "!bg-red-deep" : ""}`}
            >
              {ev && <Check size={11} strokeWidth={3} aria-hidden />}
            </span>
            <div className="min-w-0">
              <p className={`text-[15px] leading-snug ${ev ? "text-paper-ink" : "text-paper-muted"} ${current ? "font-medium" : ""}`}>
                {STATUS_LABEL[s].en}
                {c.lang !== "en" && <span className="ml-2 text-[13px] text-paper-muted">{STATUS_LABEL[s][c.lang]}</span>}
              </p>
              {ev && (
                <p className="text-[13px] leading-snug text-paper-muted">
                  <span className="mono">{when(ev.at)}</span>
                  {ev.note ? ` · ${ev.note}` : ""}
                </p>
              )}
              {s === "FIR_REGISTERED" && c.portal?.firNo && <p className="mono mt-0.5 text-[13px] text-paper-ink">FIR No. {c.portal.firNo}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
