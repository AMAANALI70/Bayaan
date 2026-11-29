import type { CaseSlots, Lang } from "./types";

const L: Record<Lang, Record<string, string>> = {
  en: { what: "What", when: "When", where: "Where", who: "Who", taken: "Taken", money: "Money", hurt: "Injury", seen: "Witness", proof: "Proof", name: "Name" },
  hi: { what: "क्या हुआ", when: "कब", where: "कहाँ", who: "कौन", taken: "क्या गया", money: "रकम", hurt: "चोट", seen: "गवाह", proof: "सबूत", name: "नाम" },
  kn: { what: "ಏನಾಯಿತು", when: "ಯಾವಾಗ", where: "ಎಲ್ಲಿ", who: "ಯಾರು", taken: "ಹೋದದ್ದು", money: "ಹಣ", hurt: "ಗಾಯ", seen: "ಸಾಕ್ಷಿ", proof: "ಪುರಾವೆ", name: "ಹೆಸರು" },
};

export interface Line {
  key: string;
  label: string;
  value: string | null;
}

/** Map the case slots to the line items the slip prints, in a fixed order. */
export function slipLines(s: CaseSlots, lang: Lang): Line[] {
  const l = L[lang];
  const items = (s.property_lost ?? [])
    .map((p) => [p.item, p.value, p.identifier].filter(Boolean).join(", "))
    .filter(Boolean)
    .join("; ");
  const fin = s.financial_loss;
  const money = fin ? [fin.amount, fin.bank_or_app, fin.transaction_ids, fin.fraudster_contact].filter(Boolean).join(", ") : "";
  const who = s.accused_description || (s.accused_known === false ? "unknown" : "");
  const rows: Line[] = [
    { key: "what", label: l.what, value: s.incident_type || null },
    { key: "when", label: l.when, value: s.date_time || null },
    { key: "where", label: l.where, value: s.location || null },
    { key: "who", label: l.who, value: who || null },
  ];
  if (items) rows.push({ key: "taken", label: l.taken, value: items });
  if (money) rows.push({ key: "money", label: l.money, value: money });
  if (s.injuries) rows.push({ key: "hurt", label: l.hurt, value: s.injuries });
  rows.push({ key: "seen", label: l.seen, value: s.witnesses || null });
  if (s.evidence) rows.push({ key: "proof", label: l.proof, value: s.evidence });
  rows.push({ key: "name", label: l.name, value: s.complainant_name || null });
  return rows;
}
