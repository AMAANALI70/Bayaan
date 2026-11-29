"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Mark } from "@/components/Brand";
import { safeNext } from "@/lib/security";

function Gate() {
  const params = useSearchParams();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/access", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    if (res.ok) window.location.href = safeNext(params.get("next"));
    else {
      const data = await res.json().catch(() => ({}));
      setErr(data.error || "That code is not right.");
      setBusy(false);
    }
  }

  return (
    <main className="sky grid min-h-dvh place-items-center px-5">
      <form onSubmit={submit} className="glass w-full max-w-[400px] rounded-[28px] p-7">
        <Mark size={30} />
        <h1 className="display mt-5 text-[40px]">
          Demo <span className="accent">access</span>
        </h1>
        <p className="mt-2 text-[15px] text-text-2">This preview of Bayaan is private. Enter the code you were given.</p>
        <label htmlFor="code" className="sr-only">
          Access code
        </label>
        <input
          id="code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
          autoComplete="off"
          className="mt-6 h-12 w-full rounded-full border border-line bg-paper px-4 text-[16px] outline-none focus:border-text"
          placeholder="Access code"
        />
        {err && <p className="mt-2 text-[14px] text-red">{err}</p>}
        <button disabled={busy || !code.trim()} className="press btn-primary mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-medium disabled:opacity-40">
          Continue <ArrowRight size={16} aria-hidden />
        </button>
      </form>
    </main>
  );
}

export default function AccessPage() {
  return (
    <Suspense>
      <Gate />
    </Suspense>
  );
}
