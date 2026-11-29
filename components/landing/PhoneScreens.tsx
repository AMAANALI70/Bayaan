import { Check, Mic, Send, Volume2 } from "lucide-react";

export function PhoneFrame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`theme-night relative mx-auto aspect-[9/19] w-[270px] rounded-[44px] border border-line-strong bg-night p-[10px] shadow-[0_40px_120px_-30px_rgb(0_0_0/0.8),inset_0_0_0_1px_rgb(255_255_255/0.04)] ${className}`}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[35px] bg-night-2">
        <div className="absolute left-1/2 top-2.5 z-10 h-[22px] w-[86px] -translate-x-1/2 rounded-full bg-black" aria-hidden />
        <div className="flex items-center justify-between px-6 pt-3 text-[10px] text-text-2">
          <span className="mono">{"9:41"}</span>
          <span className="mono">5G</span>
        </div>
        <div className="h-[calc(100%-28px)] px-4 pb-4 pt-6">{children}</div>
      </div>
    </div>
  );
}

function Bars({ n = 18 }: { n?: number }) {
  return (
    <div className="flex h-8 items-center justify-center gap-[3px]" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="block w-[3px] rounded-full bg-amber" style={{ height: `${20 + ((i * 53) % 80)}%` }} />
      ))}
    </div>
  );
}

function MicKey({ label }: { label: string }) {
  return (
    <div className="mt-auto flex flex-col items-center gap-2">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-amber text-amber-ink shadow-[0_0_40px_-6px_rgb(242_180_90/0.7)]">
        <Mic size={22} aria-hidden />
      </span>
      <span className="text-[10px] text-text-2">{label}</span>
    </div>
  );
}

export function ScreenSpeak() {
  return (
    <div className="flex h-full flex-col" lang="hi">
      <p className="eyebrow !text-[9px]">हिंदी · listening</p>
      <p className="mt-3 text-[19px] font-medium leading-snug">आराम से बताइए, क्या हुआ?</p>
      <div className="mt-6 rounded-2xl border border-line bg-forest/40 p-3">
        <Bars />
        <p className="mt-3 text-[12px] leading-relaxed text-text-2">
          kal raat das baje station ke bahar do ladke bike pe aaye…
        </p>
      </div>
      <MicKey label="रुकने पर अपने-आप भेज देगा" />
    </div>
  );
}

export function ScreenAsk() {
  const rows: [string, string | null][] = [
    ["When", "28 Nov, ~10 PM"],
    ["Where", "Hubballi rly station"],
    ["Who", "2 men, black bike"],
    ["Taken", null],
  ];
  return (
    <div className="flex h-full flex-col" lang="hi">
      <p className="eyebrow !text-[9px]">question 2 of 5</p>
      <p className="mt-3 text-[18px] font-medium leading-snug">फोन कौन सा था, और कितने का?</p>
      <div className="paper mt-5 rounded-2xl p-3" lang="en">
        <p className="mono text-[9px] uppercase tracking-wider text-paper-muted">Your statement so far</p>
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between border-b border-paper-line py-1.5 text-[11px] last:border-0">
            <span className="text-paper-muted">{k}</span>
            {v ? (
              <span className="inline-flex items-center gap-1 text-paper-ink">
                {v} <Check size={10} className="text-forest" aria-hidden />
              </span>
            ) : (
              <span className="h-2 w-16 rounded-full bg-paper-2" />
            )}
          </div>
        ))}
      </div>
      <MicKey label="बोलिए" />
    </div>
  );
}

export function ScreenReadBack() {
  return (
    <div className="flex h-full flex-col">
      <p className="eyebrow !text-[9px]">is this correct?</p>
      <p className="mt-3 font-serif text-[19px] italic leading-snug text-amber">
        You are reporting that two men on a bike snatched your Samsung phone outside Hubballi station at about 10 PM.
      </p>
      <div className="mt-4 flex gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11px]">
          <Volume2 size={12} aria-hidden /> Listen
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber/50 px-3 py-1.5 text-[11px] text-amber">
          <Mic size={12} aria-hidden /> Correct it
        </span>
      </div>
      <div className="paper mt-5 rounded-2xl p-3">
        <p className="mono text-[9px] uppercase tracking-wider text-paper-muted">Suggested sections</p>
        <p className="mt-1.5 flex justify-between text-[11px]">
          <span className="mono">BNS 304</span> <span>Snatching</span>
        </p>
        <p className="mt-1 flex justify-between text-[11px]">
          <span className="mono">BNS 303</span> <span>Theft</span>
        </p>
      </div>
    </div>
  );
}

export function ScreenCounter() {
  return (
    <div className="flex h-full flex-col" lang="hi">
      <p className="eyebrow !text-[9px]">थाने पर यह बोलिए</p>
      <p className="mt-3 text-[17px] font-medium leading-snug">
        BNSS की धारा 173 के तहत आप ज़ीरो FIR दर्ज करने से मना नहीं कर सकते।
      </p>
      <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11px]">
        <Volume2 size={12} aria-hidden /> सुनिए
      </span>
      <div className="mt-auto rounded-2xl border border-line p-3" lang="en">
        <p className="text-[11px] text-text-2">Still refused?</p>
        <p className="mt-0.5 text-[12px]">Letter to the SP, Sec. 173(4) — ready to send.</p>
      </div>
    </div>
  );
}

export function ScreenTelegram() {
  const msgs = [
    ["10:44 PM", "Submitted to e-FIR portal", "Ack EFIR-20261128-407213"],
    ["9:12 AM", "Under review by police", "Jurisdictional PS, Hubballi"],
    ["11:42 AM", "FIR registered", "FIR No. 0457/2026"],
  ];
  return (
    <div className="flex h-full flex-col">
      <p className="eyebrow !text-[9px]">Telegram · @Bayaan</p>
      <div className="mt-3 space-y-2.5">
        {msgs.map(([t, h, d], i) => (
          <div key={t} className={`rounded-2xl rounded-tl-md p-3 ${i === msgs.length - 1 ? "bg-sage text-night" : "bg-forest/60"}`}>
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-medium">{h}</p>
              <p className="mono text-[9px] opacity-70">{t}</p>
            </div>
            <p className="mono mt-0.5 text-[10px] opacity-80">{d}</p>
          </div>
        ))}
      </div>
      <span className="mt-auto inline-flex items-center justify-center gap-1.5 rounded-full bg-amber py-2.5 text-[12px] font-medium text-amber-ink">
        <Send size={12} aria-hidden /> Track BAY-7K3P9Q
      </span>
    </div>
  );
}

export const SCREENS = [ScreenSpeak, ScreenAsk, ScreenReadBack, ScreenCounter, ScreenTelegram];
