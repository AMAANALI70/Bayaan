"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, AlertTriangle, CheckCircle2, FileSearch, ShieldCheck, UserCheck, Archive, Undo2, Languages, Clock } from "lucide-react";
import { STATUS_LABEL, type CaseRecord, type CaseStatus } from "@/lib/types";

type Filter = "ALL" | "NEW" | "UNDER_REVIEW" | "FIR" | "CLOSED";
const FILTERS: [Filter, string][] = [
  ["ALL", "All"],
  ["NEW", "New"],
  ["UNDER_REVIEW", "Under review"],
  ["FIR", "FIR registered"],
  ["CLOSED", "Closed / returned"],
];
const inFilter = (c: CaseRecord, f: Filter) =>
  f === "ALL" ||
  (f === "NEW" && c.status === "SUBMITTED") ||
  (f === "UNDER_REVIEW" && c.status === "UNDER_REVIEW") ||
  (f === "FIR" && (c.status === "FIR_REGISTERED" || c.status === "INVESTIGATION")) ||
  (f === "CLOSED" && (c.status === "CLOSED" || c.status === "REJECTED"));

const ACTIONS: { status: CaseStatus; label: string; icon: typeof CheckCircle2; cls: string; needsNote?: boolean }[] = [
  { status: "UNDER_REVIEW", label: "Take up for review", icon: FileSearch, cls: "bg-[#0369a1] hover:bg-[#075985]" },
  { status: "FIR_REGISTERED", label: "Register FIR", icon: ShieldCheck, cls: "bg-[#15803d] hover:bg-[#166534]" },
  { status: "INVESTIGATION", label: "Assign IO", icon: UserCheck, cls: "bg-[#6d28d9] hover:bg-[#5b21b6]" },
  { status: "CLOSED", label: "Close", icon: Archive, cls: "bg-[#475569] hover:bg-[#334155]" },
  { status: "REJECTED", label: "Return", icon: Undo2, cls: "bg-[#b91c1c] hover:bg-[#991b1b]", needsNote: true },
];
const DEFAULT_NOTES: Partial<Record<CaseStatus, string>> = {
  UNDER_REVIEW: "Complaint received at station; under review by duty officer.",
  FIR_REGISTERED: "FIR registered. Copy available at the station and online.",
  INVESTIGATION: "Investigation started. CCTV footage from the area requested.",
  CLOSED: "Case closed.",
};

const fmt = (ts: number) => new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const ago = (ts: number) => {
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : fmt(ts);
};

function Badge({ status }: { status: CaseStatus }) {
  const cls =
    status === "REJECTED"
      ? "bg-[#fee2e2] text-[#b91c1c]"
      : status === "SUBMITTED"
        ? "bg-[#e0f2fe] text-[#0369a1]"
        : status === "UNDER_REVIEW"
          ? "bg-[#fef3c7] text-[#a16207]"
          : status === "CLOSED"
            ? "bg-[#f1f5f9] text-[#475569]"
            : "bg-[#dcfce7] text-[#15803d]";
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${cls}`}>{STATUS_LABEL[status].en}</span>;
}

export default function OfficerDesk() {
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"complaint" | "person" | "audit">("complaint");
  const [note, setNote] = useState("");
  const [io, setIo] = useState("SI R. Patil");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const known = useRef<Set<string> | null>(null);
  // the complaint list holds personal data, so even viewing it needs the officer PIN
  const pinRef = useRef("");
  const [locked, setLocked] = useState<string | null>(null);
  const lockedRef = useRef(false);
  const [pinDraft, setPinDraft] = useState("");
  const [pinError, setPinError] = useState<string | null>(null); // shown only after a failed Unlock
  const [checking, setChecking] = useState(false);
  const [ready, setReady] = useState(false); // first access check done (nothing of the desk shows before)

  /** Loads the inbox; false when the PIN is missing or wrong. */
  const load = useCallback(async (): Promise<boolean> => {
    const res = await fetch("/api/portal/complaints", { cache: "no-store", headers: { "x-officer-pin": pinRef.current } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      lockedRef.current = true;
      setLocked(data.error || "Officer PIN required");
      setCases([]);
      known.current = null;
      return false;
    }
    lockedRef.current = false;
    setLocked(null);
    const list: CaseRecord[] = data.cases ?? [];
    setCases(list);
    // highlight complaints that arrived since the last poll
    if (known.current) {
      const arrived = list.filter((c) => !known.current!.has(c.id)).map((c) => c.id);
      if (arrived.length) {
        setFresh((f) => new Set([...f, ...arrived]));
        setToast(`New complaint received · ${list.find((c) => c.id === arrived[0])?.portal?.ackNo}`);
      }
    }
    known.current = new Set(list.map((c) => c.id));
    return true;
  }, []);

  useEffect(() => {
    try {
      pinRef.current = sessionStorage.getItem("officer-pin") ?? "";
      setPin(pinRef.current);
    } catch {}
    load().finally(() => setReady(true));
    // refresh the inbox only while unlocked (no 401s every few seconds on the PIN screen)
    const iv = setInterval(() => {
      if (!lockedRef.current) load();
    }, 4000);
    return () => clearInterval(iv);
  }, [load]);

  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);
    setChecking(true);
    pinRef.current = pinDraft.trim();
    setPin(pinRef.current);
    const ok = await load();
    setChecking(false);
    if (ok) {
      try {
        sessionStorage.setItem("officer-pin", pinRef.current);
      } catch {}
    } else {
      setPinError("That PIN is not right. Please try again.");
    }
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([f]) => [f, cases.filter((c) => inFilter(c, f)).length])) as Record<Filter, number>, [cases]);
  const shown = cases.filter(
    (c) =>
      inFilter(c, filter) &&
      (!q.trim() || [c.id, c.portal?.ackNo, c.draft?.subject_en, c.slots.complainant_name].join(" ").toLowerCase().includes(q.trim().toLowerCase()))
  );
  const c = cases.find((x) => x.id === sel) ?? null;

  async function act(status: CaseStatus) {
    if (!c) return;
    setBusy(true);
    try {
      try {
        sessionStorage.setItem("officer-pin", pin);
      } catch {}
      const res = await fetch(`/api/portal/complaints/${c.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-officer-pin": pin },
        body: JSON.stringify({ status, note: note.trim() || DEFAULT_NOTES[status], io: status === "INVESTIGATION" ? io : undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setNote("");
      setToast(`${STATUS_LABEL[status].en} · ${data.case.telegramChats.length ? "citizen notified on Telegram" : "citizen not on Telegram"}`);
      await load();
    } catch (e) {
      setToast((e as Error).message);
    }
    setBusy(false);
  }

  if (!ready) {
    return (
      <main className="mx-auto grid min-h-[60vh] max-w-[1240px] place-items-center px-4 py-6">
        <p className="flex items-center gap-2 text-[14px] text-[#64748b]">
          <ShieldCheck size={16} aria-hidden /> Checking access…
        </p>
      </main>
    );
  }

  if (locked) {
    return (
      <main className="mx-auto grid min-h-[60vh] max-w-[1240px] place-items-center px-4 py-6">
        <form onSubmit={unlock} className="w-full max-w-[360px] rounded-lg border border-[#cbd5e1] bg-white p-6">
          <h1 className="flex items-center gap-2 text-[20px] font-bold">
            <ShieldCheck size={20} aria-hidden /> Officer desk
          </h1>
          <p className="mt-1 text-[14px] text-[#64748b]">Complaints contain personal details. Enter the officer PIN to continue.</p>
          <p className="mt-2 text-[13px] text-[#64748b]">Simulated desk for the demo: the PIN is in the README (<span className="font-mono">bharat2026</span>).</p>
          <label htmlFor="officer-pin" className="sr-only">
            Officer PIN
          </label>
          <input
            id="officer-pin"
            value={pinDraft}
            onChange={(e) => {
              setPinDraft(e.target.value);
              setPinError(null);
            }}
            type="password"
            autoFocus
            autoComplete="off"
            placeholder="Officer PIN"
            className="mt-4 h-10 w-full rounded-md border border-[#cbd5e1] px-3 text-[14px] outline-none focus:border-[#0369a1]"
          />
          {/* errors only after a failed attempt; a server without a PIN configured says so at once */}
          {locked.includes("not set") ? (
            <p className="mt-2 text-[13px] text-[#b91c1c]">{locked}</p>
          ) : (
            pinError && !checking && <p className="mt-2 text-[13px] text-[#b91c1c]">{pinError}</p>
          )}
          <button disabled={!pinDraft.trim() || checking} className="mt-4 h-10 w-full rounded-md bg-[#0b2545] text-[14px] font-semibold text-white disabled:opacity-40">
            {checking ? "Checking…" : "Unlock"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold">Officer desk</h1>
          <p className="text-[14px] text-[#64748b]">Electronic complaints for your station · refreshes every few seconds</p>
        </div>
        <label className="flex h-10 w-full max-w-[320px] items-center gap-2 rounded-md border border-[#cbd5e1] bg-white px-3 focus-within:border-[#0369a1]">
          <Search size={16} className="text-[#94a3b8]" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ack no., name, subject" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none" />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
        {FILTERS.map(([f, label]) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              filter === f ? "border-[#0b2545] bg-[#0b2545] text-white" : "border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0b2545]"
            }`}
          >
            {label} <span className="ml-1 opacity-70">{counts[f] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        {/* list */}
        <section className="overflow-hidden rounded-lg border border-[#dfe3ea] bg-white">
          <table className="w-full table-fixed text-left text-[14px]">
            <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-[12px] uppercase tracking-wide text-[#64748b]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Complaint</th>
                <th className="hidden w-24 px-2 py-2.5 font-semibold sm:table-cell">Received</th>
                <th className="w-[150px] px-4 py-2.5 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((x) => (
                <tr
                  key={x.id}
                  onClick={() => {
                    setSel(x.id);
                    setFresh((f) => {
                      const n = new Set(f);
                      n.delete(x.id);
                      return n;
                    });
                  }}
                  className={`cursor-pointer border-b border-[#f1f4f8] transition-colors last:border-0 hover:bg-[#f8fafc] ${sel === x.id ? "bg-[#eff6ff]" : ""} ${
                    fresh.has(x.id) ? "bg-[#fefce8]" : ""
                  }`}
                >
                  <td className="min-w-0 px-4 py-3">
                    <span className="flex min-w-0 items-center gap-2">
                      {x.urgency !== "normal" && (
                        <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-bold ${x.urgency === "immediate_danger" ? "bg-[#b91c1c] text-white" : "bg-[#fee2e2] text-[#b91c1c]"}`}>
                          <AlertTriangle size={11} aria-hidden /> {x.urgency === "immediate_danger" ? "DANGER" : "URGENT"}
                        </span>
                      )}
                      {fresh.has(x.id) && <span className="rounded bg-[#facc15] px-1.5 py-0.5 text-[10.5px] font-bold">NEW</span>}
                      <span className="truncate font-medium">{x.draft?.subject_en ?? x.slots.incident_type ?? "Complaint"}</span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2 font-mono text-[12px] text-[#64748b]">
                      {x.portal!.ackNo}
                      <span className="inline-flex items-center gap-1 font-sans">
                        <Languages size={12} aria-hidden /> {x.lang.toUpperCase()}
                      </span>
                    </span>
                  </td>
                  <td className="hidden px-2 py-3 text-[13px] text-[#64748b] sm:table-cell">{ago(x.portal!.receivedAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <Badge status={x.status} />
                  </td>
                </tr>
              ))}
              {!shown.length && (
                <tr>
                  <td colSpan={3} className="px-4 py-10 text-center text-[14px] text-[#64748b]">
                    {cases.length ? "Nothing matches this filter." : "No complaints yet. File one from Bayaan."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        {/* detail */}
        <section className="rounded-lg border border-[#dfe3ea] bg-white lg:sticky lg:top-4 lg:self-start">
          {!c ? (
            <div className="grid place-items-center px-6 py-20 text-center text-[14px] text-[#64748b]">
              <FileSearch size={30} className="mb-3 text-[#cbd5e1]" aria-hidden />
              Select a complaint to review it.
            </div>
          ) : (
            <>
              <div className="border-b border-[#eef1f5] px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[12px] text-[#64748b]">
                      {c.portal!.ackNo} · {c.id}
                    </p>
                    <h2 className="mt-1 text-[18px] font-bold leading-snug">{c.draft?.subject_en}</h2>
                    <p className="mt-0.5 text-[13px] text-[#64748b]">
                      {c.portal!.station} · {c.category.replace("_", " ")} · via Bayaan ({c.lang.toUpperCase()})
                    </p>
                  </div>
                  <Badge status={c.status} />
                </div>
                {c.portal!.firNo && (
                  <p className="mt-3 inline-flex items-center gap-2 rounded-md bg-[#dcfce7] px-3 py-1.5 text-[13px] font-semibold text-[#15803d]">
                    <ShieldCheck size={14} aria-hidden /> FIR No. {c.portal!.firNo}
                    {c.portal!.io ? ` · IO ${c.portal!.io}` : ""}
                  </p>
                )}
              </div>

              <div className="flex border-b border-[#eef1f5] px-3 text-[14px]" role="tablist">
                {(
                  [
                    ["complaint", "Complaint"],
                    ["person", "Complainant"],
                    ["audit", "Audit trail"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={tab === k}
                    onClick={() => setTab(k)}
                    className={`-mb-px border-b-2 px-3 py-2.5 font-semibold ${tab === k ? "border-[#0b2545] text-[#0b2545]" : "border-transparent text-[#64748b] hover:text-[#0f172a]"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="max-h-[42vh] overflow-auto px-5 py-4">
                {tab === "complaint" && (
                  <>
                    {c.draft?.sections?.length ? (
                      <div className="mb-3 flex flex-wrap gap-1.5">
                        {c.draft.sections.map((s) => (
                          <span key={s.act + s.section} className="rounded border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 font-mono text-[12px]">
                            {s.act} {s.section} · {s.title}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <pre className="whitespace-pre-wrap font-[inherit] text-[14px] leading-relaxed">{c.draft?.body_en}</pre>
                  </>
                )}
                {tab === "person" && (
                  <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-[14px]">
                    <dt className="text-[#64748b]">Name</dt>
                    <dd>{c.slots.complainant_name || "—"}</dd>
                    <dt className="text-[#64748b]">Mobile</dt>
                    <dd>{c.slots.complainant_phone || "—"}</dd>
                    <dt className="text-[#64748b]">Address</dt>
                    <dd>{c.slots.complainant_address || "—"}</dd>
                    <dt className="text-[#64748b]">Language</dt>
                    <dd>{c.lang.toUpperCase()}</dd>
                    <dt className="text-[#64748b]">Telegram</dt>
                    <dd>{c.telegramChats.length ? "subscribed to updates" : "not subscribed"}</dd>
                  </dl>
                )}
                {tab === "audit" && (
                  <ol className="space-y-2.5 text-[13.5px]">
                    {c.history.map((h, i) => (
                      <li key={i} className="flex gap-3">
                        <Clock size={14} className="mt-0.5 shrink-0 text-[#94a3b8]" aria-hidden />
                        <span>
                          <b>{STATUS_LABEL[h.status].en}</b> · <span className="text-[#64748b]">{fmt(h.at)}</span>
                          {h.by ? <span className="text-[#64748b]"> · {h.by}</span> : null}
                          {h.note ? <span className="block text-[#475569]">{h.note}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div className="border-t border-[#eef1f5] bg-[#f8fafc] px-5 py-4">
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Remark sent to the complainant (needed to return a complaint)"
                  rows={2}
                  className="w-full rounded-md border border-[#cbd5e1] bg-white p-2.5 text-[14px] outline-none focus:border-[#0369a1]"
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <input value={io} onChange={(e) => setIo(e.target.value)} aria-label="Investigating officer" className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2.5 text-[13px]" />
                  <input value={pin} onChange={(e) => setPin(e.target.value)} aria-label="Officer PIN" placeholder="Officer PIN" type="password" className="h-9 w-28 rounded-md border border-[#cbd5e1] bg-white px-2.5 text-[13px]" />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {ACTIONS.map((a) => (
                    <button
                      key={a.status}
                      disabled={busy || c.status === a.status || (a.needsNote && !note.trim())}
                      onClick={() => act(a.status)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${a.cls}`}
                    >
                      <a.icon size={14} aria-hidden /> {a.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-md bg-[#0b2545] px-4 py-2.5 text-[14px] text-white shadow-xl">
          {toast}
        </div>
      )}
    </main>
  );
}
