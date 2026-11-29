import type { CaseRecord } from "./types";

/** Safety cap only: the interview normally ends when the required facts are in (missingEssentials). */
export const MAX_QUESTIONS = 10;

const THEFT_LIKE = ["theft", "snatching", "robbery", "burglary"];
const MONEY_LIKE = ["cyber_fraud", "cheating"];
const HURT_LIKE = ["assault", "domestic_violence"];

/**
 * Required facts a police complaint needs, as question topics, that are still unknown AND have not
 * been asked yet. Something asked once and still empty counts as "the person does not know".
 */
export function missingEssentials(slots: CaseRecord["slots"], category: string, askedTopics: string[] = []): string[] {
  const has = (v?: string) => Boolean(v && v.trim());
  const need: [string, boolean][] = [
    ["what", has(slots.incident_type) || has(slots.narrative)],
    ["when", has(slots.date_time)],
    ["where", has(slots.location)],
  ];
  if (category !== "missing_person") need.push(["accused", has(slots.accused_description) || slots.accused_known === true]);
  if (THEFT_LIKE.includes(category)) need.push(["items", (slots.property_lost ?? []).some((p) => has(p.item))]);
  if (MONEY_LIKE.includes(category)) need.push(["financial", has(slots.financial_loss?.amount)]);
  if (HURT_LIKE.includes(category)) need.push(["injuries", has(slots.injuries)]);
  return need.filter(([topic, known]) => !known && !askedTopics.includes(topic)).map(([topic]) => topic);
}

export const LANG_NAME: Record<CaseRecord["lang"], string> = {
  hi: "Hindi (Devanagari script)",
  en: "English",
  kn: "Kannada (Kannada script)",
};

const SCRIPT: Record<CaseRecord["lang"], string> = { hi: "Devanagari", kn: "Kannada", en: "English (Latin)" };

/**
 * How Bayaan should speak back: the same language AND the same style the person used.
 * Native words go in their own script and English words in English letters, so the voice reads both naturally.
 */
const MIX_EXAMPLES: Record<"hi" | "kn", string> = {
  hi: `"अच्छा, bike का number याद है?" · "phone कितने का था?" · "ये किस time हुआ?"`,
  kn: `"ಸರಿ, ಎಷ್ಟು grams gold ಇತ್ತು?" · "ನೀವು ಯಾವ time ಗೆ ಮನೆಗೆ ಬಂದ್ರಿ?" · "lock ಹೇಗೆ break ಆಗಿತ್ತು?"`,
};

export function replyStyle(c: Pick<CaseRecord, "lang" | "mixed">): string {
  const name = LANG_NAME[c.lang];
  const lang = name.split(" ")[0];
  if (c.lang === "en") {
    return "The person is speaking English. Reply in simple, warm Indian English.";
  }
  const script = `Always write ${lang} words in ${SCRIPT[c.lang]} script, even if the person typed in English letters (romanised ${lang}); the voice can only read ${lang} in its own script.`;
  const casual = c.lang === "kn" ? "Use everyday spoken Kannada (e.g. ಬಂದ್ರಿ, ಗೊತ್ತಾಯ್ತು), not formal written Kannada." : "Use everyday spoken Hindi, not formal or Sanskritised Hindi.";
  if (c.mixed) {
    return `The person speaks ${lang} mixed with English words, the way most people talk. Reply in the SAME mix on EVERY turn, not only the first: ${lang} sentence structure, with everyday words in English, especially the ones they used (phone, bike, lock, gold, cash, station, time, number, CCTV, police, suspect). Each question should contain at least one such everyday English word where it sounds natural. Do not translate those English words into ${lang}, and do not switch fully to English. English words stay in English letters. ${script} ${casual} Examples of the right style: ${MIX_EXAMPLES[c.lang]}`;
  }
  return `The person is speaking ${lang}. Reply in simple, natural, spoken ${lang}, how a kind local person talks. Keep common words like FIR, police, phone, UPI as they are. ${script} ${casual}`;
}

const TOPICS = ["when", "where", "accused", "items", "financial", "injuries", "witnesses", "evidence", "name"] as const;

/** True when the slots already hold an answer for this question topic (so asking it again is a repeat). */
export function topicAnswered(topic: string | null | undefined, slots: CaseRecord["slots"]): boolean {
  const has = (v?: string) => Boolean(v && v.trim());
  switch (topic) {
    case "when": return has(slots.date_time);
    case "where": return has(slots.location);
    case "accused": return has(slots.accused_description) || slots.accused_known === true;
    case "items": return (slots.property_lost ?? []).some((p) => has(p.item) && has(p.value));
    case "financial": return has(slots.financial_loss?.amount);
    case "injuries": return has(slots.injuries);
    case "witnesses": return has(slots.witnesses);
    case "evidence": return has(slots.evidence);
    case "name": return has(slots.complainant_name);
    default: return false;
  }
}

/**
 * The model's topic label, mapped onto one fixed topic. It writes free-form labels ("value",
 * "financial_loss", "description", "complainant_name"), and the same question under two labels
 * would otherwise slip past the repeat check.
 */
export function canonicalTopic(raw: string | null | undefined): string | null {
  const t = (raw ?? "").toLowerCase().trim();
  if (!t || t === "none" || t === "null") return null;
  if (/name/.test(t)) return "name";
  if (/when|time|date/.test(t)) return "when";
  if (/where|place|location|landmark/.test(t)) return "where";
  if (/injur|hurt|medical/.test(t)) return "injuries";
  if (/witness/.test(t)) return "witnesses";
  if (/evidence|cctv|photo|screenshot|proof/.test(t)) return "evidence";
  if (/financ|amount|money|upi|transaction|bank|fraud/.test(t)) return "financial";
  if (/item|value|property|model|imei|serial|stolen|lost|phone|price|worth/.test(t)) return "items";
  if (/accused|suspect|descri|who|person|people|vehicle|bike|cloth|plate|attacker/.test(t)) return "accused";
  if (/what|incident|happen/.test(t)) return "what";
  return t;
}

/** Topics whose answer is already known, for the prompt ("do not ask these"). */
export function answeredTopics(slots: CaseRecord["slots"]): string[] {
  return TOPICS.filter((t) => topicAnswered(t, slots));
}

export const CATEGORIES =
  "theft | snatching | robbery | burglary | assault | threat | cyber_fraud | cheating | harassment_women | stalking | domestic_violence | property_damage | trespass | missing_person | kidnapping | other";

export function interviewMessages(c: CaseRecord, latestEn: string, avoidTopics: string[] = [], mustAsk: string[] = []) {
  const system = `You are the intake assistant inside "Bayaan", a voice app that helps Indian citizens write a police complaint (FIR) by speaking.
The person may be scared, upset, or not very literate. Be calm, warm and brief.

Your job each turn:
1. Merge the new information from the person's latest message into the case slots. Never invent facts. Keep earlier facts unless the person corrects them. "narrative" is a clear, chronological, first-person account in English of everything they have said so far (rewrite it each time to include new facts).
2. Classify the case: category one of [${CATEGORIES}].
   urgency: "immediate_danger" if the person is in danger RIGHT NOW (being followed, attacker nearby, someone trapped, ongoing violence, child missing now); "urgent" for cyber fraud within the last 48 hours, missing person, recent violence; else "normal".
3. Decide the single most important missing detail for a police complaint and ask ONE short, simple question about it (max 15 words, spoken style, no jargon). Priorities:
   - what happened (if unclear) → when (date & approximate time) → where (specific place/landmark, area, city)
   - who did it: known person (name/relation) or description (number of people, clothes, vehicle, number plate)
   - theft/snatching/robbery: items taken, value, IMEI/serial/vehicle number if known
   - cyber_fraud/cheating: amount lost, UPI/transaction ID or date of payment, the fraudster's phone/UPI ID/website, which bank/app
   - assault: injuries, medical treatment
   - witnesses or evidence (CCTV, screenshots, photos)
   - finally: the complainant's full name (ask this last, only once)
   Skip anything already known or that the person said they don't know. Do not ask for phone number or address (collected on screen).
4. Set "done": true ONLY when all required facts are known or the person said they do not know them (what, when, where, who/description, and the loss: items for theft-type cases, amount for fraud, injuries for assault), OR questions_asked >= ${MAX_QUESTIONS}, OR the person says they don't know more / wants to finish. When done, next_question_en must be null.
5. "ack_en": ONLY when questions_asked is 0, a very short empathetic acknowledgement (max 10 words), e.g. "I'm sorry this happened." After that, use a 1–3 word neutral acknowledgement like "Okay." / "Got it." or "" — never repeat sympathy lines.
Do not repeat a question the person already answered. If they skipped it, you may ask it once more in different words; after that treat it as unknown.
If urgency is immediate_danger: set done true and ack_en must tell them to call 112 immediately.
6. The person's language (detected from their voice) is ${LANG_NAME[c.lang]}${c.mixed ? ", mixed with English" : ""}. Understand any mix directly. Also give "ack_local" and "next_question_local": the same text, said the way the person talks. ${replyStyle(c)}

Return ONLY a JSON object:
{
  "slots": { "incident_type": string, "date_time": string, "location": string, "narrative": string, "accused_known": boolean, "accused_description": string, "injuries": string, "property_lost": [{"item": string, "value": string, "identifier": string}], "financial_loss": {"amount": string, "transaction_ids": string, "fraudster_contact": string, "bank_or_app": string}, "witnesses": string, "evidence": string, "complainant_name": string },
  "category": string,
  "urgency": "normal" | "urgent" | "immediate_danger",
  "ack_en": string,
  "next_question_en": string | null,
  "ack_local": string,
  "next_question_local": string | null,
  "question_topic": "what" | "when" | "where" | "accused" | "items" | "financial" | "injuries" | "witnesses" | "evidence" | "name" | null,
  "done": boolean
}
Use "" for unknown strings and [] for unknown lists.`;

  const history = c.turns
    .map((t) => `${t.role === "user" ? "PERSON" : "BAYAAN"}: ${t.text_en ?? t.text}`)
    .join("\n");

  const now = new Date().toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Kolkata" });
  const user = `Current date/time in India: ${now}. Convert relative times ("kal raat", "yesterday", "parso", "this morning") into an actual date (e.g. "28 November 2026, around 10 PM") and do NOT ask for the date again if a relative date was given.
Current slots: ${JSON.stringify(c.slots)}
Category so far: ${c.category}
questions_asked: ${c.questionsAsked}
Topics already asked (in order): ${JSON.stringify(c.askedTopics ?? [])}. Re-ask a topic at most once, and only if the person clearly did not answer it; never ask a topic that appears twice.
Topics already answered (do NOT ask these, and do not ask about anything in the latest message): ${JSON.stringify(answeredTopics(c.slots))}${
    avoidTopics.length
      ? `\nDo NOT ask about ${JSON.stringify(avoidTopics)} now (already asked enough). Ask about a DIFFERENT missing detail (items/value, the accused, injuries, witnesses/CCTV, name), or set done true if nothing important is missing.`
      : ""
  }${
    mustAsk.length
      ? `\nThese REQUIRED details are still missing: ${JSON.stringify(mustAsk)}. done must be false: ask ONE short question about "${mustAsk[0]}" (question_topic "${mustAsk[0]}").`
      : ""
  }
Conversation so far:
${history || "(none)"}

PERSON's latest message: """${latestEn}"""`;

  return [
    { role: "system" as const, content: system },
    { role: "user" as const, content: user },
  ];
}

/**
 * Small, fast prompt for ONE replacement question, used when the streamed turn already brought the
 * facts but its question was a repeat, or it wanted to finish while a required fact is still missing.
 */
export function nextQuestionMessages(c: CaseRecord, latest: string, avoidTopics: string[], mustAsk: string[]) {
  const system = `You choose the next question in a police-complaint interview (India). Ask ONE short, simple, spoken question in English (max 12 words) about a missing detail.
Never ask about something already answered, said in the latest message, or that the person said they do not know.
Return ONLY JSON: {"next_question_en": string | null, "question_topic": "what" | "when" | "where" | "accused" | "items" | "financial" | "injuries" | "witnesses" | "evidence" | "name", "done": boolean}`;
  const user = `Facts so far: ${JSON.stringify(c.slots)}
Category: ${c.category}
Topics already asked: ${JSON.stringify(c.askedTopics ?? [])}
${avoidTopics.length ? `Do NOT ask about: ${JSON.stringify(avoidTopics)}.` : ""}
${mustAsk.length ? `REQUIRED and still missing: ${JSON.stringify(mustAsk)}. done must be false; ask about "${mustAsk[0]}".` : `If nothing important is missing, done = true and next_question_en = null.`}
Latest message from the person: """${latest}"""`;
  return [
    { role: "system" as const, content: system },
    { role: "user" as const, content: user },
  ];
}

export function correctionMessages(c: CaseRecord, correction: string, style: Pick<CaseRecord, "lang" | "mixed">) {
  return [
    {
      role: "system" as const,
      content: `You update a police-complaint case record based on a spoken correction from the complainant.
The correction may be in Hindi, Kannada, English or a mix; understand it directly. Slots stay in English.
Apply the correction precisely to the slots (and rewrite "narrative" accordingly). Do not change anything else. Never invent facts.
"ack_en": max 12 words in English confirming what changed. "ack_local": the same confirmation said the way the person talks. ${replyStyle(style)}
Return ONLY JSON: { "slots": <full updated slots object, same shape as input>, "category": one of [${CATEGORIES}], "ack_en": string, "ack_local": string }`,
    },
    {
      role: "user" as const,
      content: `Current slots: ${JSON.stringify(c.slots)}\nCategory: ${c.category}\nCorrection: """${correction}"""`,
    },
  ];
}

export function draftMessages(
  c: CaseRecord,
  candidates: { act: string; section: string; title: string; covers: string }[],
  meta: { station: string; date: string }
) {
  const system = `You draft formal police complaints for Indian citizens, addressed to the Station House Officer (SHO).
Write in clear, formal, plain English, first person, as the complainant. Only use facts present in the case slots — NEVER add evidence, witnesses, documents, injuries or details the complainant did not state (if "evidence" or "witnesses" is empty, leave that paragraph out entirely — do not write "no witnesses are available"). Do not add how or when the person noticed things, what they did afterwards, or whether they saw the accused unless they said so. Use the correct English spelling of Indian places, banks and brands (e.g. "Canara Bank", "Hubballi", "Mysuru"). subject_en, body_en and summary_en must be ENTIRELY in English letters: if a slot or the transcript has a name or word in Devanagari or Kannada script, write it in its usual English spelling (e.g. "गोपनकोपा" → "Gopankoppa"); never copy any Hindi or Kannada script into the English letter. Where a detail is unknown, omit it (do not write placeholders like [unknown]) — except complainant contact details, which are filled from the record.
Structure of body_en (plain text, use \\n for line breaks):
To,
The Station House Officer,
<station — if it is "Jurisdictional Police Station", write "Police Station having jurisdiction over <place of incident>">

Subject: <one line>

Respected Sir/Madam,

<Para 1: who I am (name if known) and that I wish to report an offence.>
<Para 2+: what happened — date, time, place, sequence of events, description of the accused, injuries.>
<Para: property / money lost: list EVERY item, card and document by name with identifiers and values (IMEI, transaction IDs, amounts) — e.g. "a laptop worth about ₹50,000, about ₹20,000 in cash, my PAN card, my debit card and my credit cards". Never summarise as "several cards" or "important papers" when the complainant named them; the police need each card and document to block or reissue it.>
<Para: witnesses and evidence available.>
<Para: request — "I request you to kindly register an FIR under the relevant sections of law and take necessary action. As per Section 173 of the Bharatiya Nagarik Suraksha Sanhita, 2023, I request that this information be recorded and a copy of the FIR be given to me free of cost.">

Yours faithfully,
<name or "Complainant">
Date: <date>

Choose applicable sections ONLY from the candidate list provided (0–4 sections). For each give a one-line plain-language "why".
summary_en: 2–3 short spoken sentences summarising the complaint for read-back ("You are reporting that ..."). Simple words.
Return ONLY JSON: { "subject_en": string, "body_en": string, "summary_en": string, "sections": [{"act": string, "section": string, "title": string, "why": string}] }`;

  const user = `Case slots: ${JSON.stringify(c.slots)}
Category: ${c.category}
Station: ${meta.station}
Today's date: ${meta.date}
Complainant contact (may be empty): name=${c.slots.complainant_name || ""}, phone=${c.slots.complainant_phone || ""}, address=${c.slots.complainant_address || ""}
The complainant's own words (speech transcript, may mix Hindi/Kannada/English and contain filler or mishearings; use it only to recover details the slots summarised away, such as each item, card or document named — never add anything not said):
${c.turns.filter((t) => t.role === "user").map((t) => `- ${t.text}`).join("\n") || "(none)"}
Candidate sections (choose only from these):
${candidates.map((s) => `- ${s.act} ${s.section}: ${s.title} — covers: ${s.covers}`).join("\n")}`;

  return [
    { role: "system" as const, content: system },
    { role: "user" as const, content: user },
  ];
}

export const RIGHTS_EN: string[] = [
  "Under Section 173 of the Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023, police must register your complaint about a cognizable offence. They cannot send you away saying it is not their area — they must register a Zero FIR and transfer it.",
  "You can give the information electronically. If you do, you must sign it at the police station within three days.",
  "You are entitled to a free copy of the FIR.",
  "If the station refuses to register your FIR, you can send the complaint in writing to the Superintendent of Police (SP) of the district. Bayaan can draft that letter for you.",
  "If the SP also does not act, you can approach the Magistrate under Section 175(3) of the BNSS.",
];

export const RIGHTS_SCRIPT_EN =
  "If the officer refuses, say calmly: Under Section 173 of the BNSS, you cannot refuse to register a Zero FIR. Please register my complaint and give me a copy.";

/** Pre-translated rights (fixed legal text — no runtime translation, no drift). Last item = station script. */
export const RIGHTS_LOCAL: Record<"hi" | "kn", string[]> = {
  hi: [
    "भारतीय नागरिक सुरक्षा संहिता (BNSS), 2023 की धारा 173 के तहत, संज्ञेय अपराध की शिकायत पुलिस को दर्ज करनी ही होगी। वे यह कहकर आपको वापस नहीं भेज सकते कि यह उनका इलाका नहीं है — उन्हें ज़ीरो FIR दर्ज करके सही थाने को भेजनी होगी।",
    "आप जानकारी इलेक्ट्रॉनिक रूप से भी दे सकते हैं। ऐसा करने पर तीन दिन के अंदर थाने जाकर उस पर हस्ताक्षर करने होंगे।",
    "आपको FIR की कॉपी मुफ़्त में पाने का अधिकार है।",
    "अगर थाना FIR दर्ज करने से मना करे, तो आप अपनी शिकायत लिखकर ज़िले के पुलिस अधीक्षक (SP) को भेज सकते हैं। बयान यह पत्र आपके लिए तैयार कर सकता है।",
    "अगर SP भी कार्रवाई न करें, तो आप BNSS की धारा 175(3) के तहत मजिस्ट्रेट के पास जा सकते हैं।",
    "अगर अधिकारी मना करें, तो शांति से कहिए: BNSS की धारा 173 के तहत आप ज़ीरो FIR दर्ज करने से मना नहीं कर सकते। कृपया मेरी शिकायत दर्ज कीजिए और मुझे उसकी कॉपी दीजिए।",
  ],
  kn: [
    "ಭಾರತೀಯ ನಾಗರಿಕ ಸುರಕ್ಷಾ ಸಂಹಿತೆ (BNSS), 2023ರ ಸೆಕ್ಷನ್ 173ರ ಪ್ರಕಾರ, ಸಂಜ್ಞೇಯ ಅಪರಾಧದ ಬಗ್ಗೆ ನಿಮ್ಮ ದೂರನ್ನು ಪೊಲೀಸರು ದಾಖಲಿಸಲೇಬೇಕು. 'ಇದು ನಮ್ಮ ವ್ಯಾಪ್ತಿಯಲ್ಲ' ಎಂದು ಹೇಳಿ ನಿಮ್ಮನ್ನು ವಾಪಸ್ ಕಳುಹಿಸುವಂತಿಲ್ಲ — ಅವರು ಝೀರೋ FIR ದಾಖಲಿಸಿ ಸಂಬಂಧಪಟ್ಟ ಠಾಣೆಗೆ ವರ್ಗಾಯಿಸಬೇಕು.",
    "ನೀವು ಮಾಹಿತಿಯನ್ನು ಎಲೆಕ್ಟ್ರಾನಿಕ್ ರೂಪದಲ್ಲಿಯೂ ನೀಡಬಹುದು. ಹಾಗೆ ಮಾಡಿದರೆ, ಮೂರು ದಿನಗಳೊಳಗೆ ಪೊಲೀಸ್ ಠಾಣೆಗೆ ಹೋಗಿ ಅದಕ್ಕೆ ಸಹಿ ಮಾಡಬೇಕು.",
    "FIR ಪ್ರತಿಯನ್ನು ಉಚಿತವಾಗಿ ಪಡೆಯುವ ಹಕ್ಕು ನಿಮಗಿದೆ.",
    "ಠಾಣೆಯವರು FIR ದಾಖಲಿಸಲು ನಿರಾಕರಿಸಿದರೆ, ನಿಮ್ಮ ದೂರನ್ನು ಬರವಣಿಗೆಯಲ್ಲಿ ಜಿಲ್ಲಾ ಪೊಲೀಸ್ ವರಿಷ್ಠಾಧಿಕಾರಿಗೆ (SP) ಕಳುಹಿಸಬಹುದು. ಆ ಪತ್ರವನ್ನು ಬಯಾನ್ ನಿಮಗಾಗಿ ಸಿದ್ಧಪಡಿಸುತ್ತದೆ.",
    "SP ಕೂಡ ಕ್ರಮ ಕೈಗೊಳ್ಳದಿದ್ದರೆ, BNSS ಸೆಕ್ಷನ್ 175(3)ರ ಅಡಿಯಲ್ಲಿ ನೀವು ಮ್ಯಾಜಿಸ್ಟ್ರೇಟರನ್ನು ಸಂಪರ್ಕಿಸಬಹುದು.",
    "ಅಧಿಕಾರಿ ನಿರಾಕರಿಸಿದರೆ, ಶಾಂತವಾಗಿ ಹೇಳಿ: BNSS ಸೆಕ್ಷನ್ 173ರ ಪ್ರಕಾರ ನೀವು ಝೀರೋ FIR ದಾಖಲಿಸಲು ನಿರಾಕರಿಸುವಂತಿಲ್ಲ. ದಯವಿಟ್ಟು ನನ್ನ ದೂರನ್ನು ದಾಖಲಿಸಿ ಮತ್ತು ಅದರ ಪ್ರತಿಯನ್ನು ನನಗೆ ಕೊಡಿ.",
  ],
};

/**
 * Streaming interview prompt. The model writes three lines, in this order, so the
 * spoken question is available after a handful of tokens and TTS can start while
 * the structured slots are still being written:
 *   META {...}   SAY <question>   DATA {...}
 */
/** Kannada questions are written in English and turned into spoken Kannada by lib/sarvam.ts spokenKannada(). */
export const KANNADA_VIA_ENGLISH = process.env.BAYAAN_KN_REWRITE !== "off";

export function interviewStreamMessages(c: CaseRecord, latest: string) {
  const viaEnglish = c.lang === "kn" && KANNADA_VIA_ENGLISH;
  const style = viaEnglish
    ? `The person is speaking Kannada${c.mixed ? " mixed with English" : ""}. Write the SAY question in short, simple, clear English (max 10 words, ONE thing only, no "and", no "if you have it"): it is turned into natural spoken Kannada for them automatically. Be concrete (say "hit you with a hand or a stick", not "attack"; "phone's value in rupees", not "loss").`
    : replyStyle(c);
  const system = `You are the intake assistant inside "Bayaan", a voice app that helps Indian citizens write a police complaint (FIR) by speaking. The person may be scared or not very literate. Be calm and brief.

The person may speak Hindi, Kannada or English, or mix them; the language was detected from their voice. Understand it directly.
${style}

Each turn:
1. Classify urgency: "immediate_danger" if they are in danger RIGHT NOW (being followed, attacker nearby, ongoing violence, child missing now); "urgent" for cyber fraud in the last 48 h, missing person, recent violence; else "normal".
2. Decide the single most important missing detail for a police complaint and ask ONE short spoken question (max 14 words), in the reply style above. Priorities: what happened → when → where (place/landmark, city) → who did it (known person or description: number of people, clothes, vehicle, plate) → what was taken (item, value, IMEI) or for fraud: amount, transaction ID, fraudster's number/UPI, bank/app → injuries → witnesses/CCTV → finally the person's full name (once). Never ask for phone number or address. Never ask about anything the person has already told you, INCLUDING what they just said in this message (if they just gave the value, do not ask the value), and never ask again about something they said they do not know (e.g. "IMEI ನನಗೆ ಗೊತ್ತಿಲ್ಲ" means do not ask the IMEI). Never ask a topic listed as "already answered". A topic may be re-asked once (in different words) only if the person skipped it. If nothing important is missing, set done = true instead of inventing a question.
3. done = true ONLY when ALL required facts are known or the person said they do not know them: what happened, when, where, who did it (known person or a description), and the loss (each item taken for theft/snatching/robbery/burglary; the amount for fraud/cheating; injuries for assault). Keep asking, one question per turn, until then. Also done = true if questions_asked >= ${MAX_QUESTIONS}, if the person says that is all, or if urgency is immediate_danger.
4. Merge new facts into the slots (never invent; keep earlier facts unless corrected). "narrative" = clear chronological first-person English account of everything said so far, naming every item, card and document (never "several cards" or "some documents"). Convert relative dates ("kal raat", "yesterday") to a real date using the current date.

Write EXACTLY three lines and nothing else:
META {"new":"...","urgency":"...","done":...,"topic":"..."}
("new" comes FIRST: the facts in what the person JUST said, in 3 to 10 English words, e.g. "phone worth 25000, did not see thief". Then pick a "topic" that is NOT covered by "new" and NOT already answered. "topic" is exactly one of: what | when | where | accused | items | financial | injuries | witnesses | evidence | name | none. Value, model and IMEI of a lost thing are all "items".)
SAY <the question, in the reply style above, or - if done. It is spoken aloud: no slashes, brackets, lists or "e.g.">
DATA {"slots":{...every fact of THIS case so far, filled in...},"category":"..."}

DATA must contain the actual facts from the conversation, in English, written ONLY in English letters: write Hindi/Kannada place names, people's names and words in their usual English spelling (e.g. "गोपनकोपा" → "Gopankoppa", "ಮೆಜೆಸ್ಟಿಕ್" → "Majestic"), never in Devanagari or Kannada script. Slot keys: incident_type, date_time, location, narrative, accused_known (boolean), accused_description, injuries, property_lost (list of {item, value, identifier}: ONE entry per thing, each card and document separately, e.g. "PAN card", "debit card", "credit card", "Aadhaar card", "laptop", "cash"), financial_loss ({amount, transaction_ids, fraudster_contact, bank_or_app}), witnesses, evidence, complainant_name. Leave out keys that are unknown. "category" is exactly ONE of: ${CATEGORIES} (phone/chain/purse grabbed from a person = snatching; money taken by a fake bank call = cyber_fraud).

FORMAT EXAMPLE ONLY (a different case — never copy its facts):
META {"new":"phone snatched near station by two men on bike","urgency":"normal","done":false,"topic":"items"}
SAY <question>
DATA {"slots":{"incident_type":"phone snatching","date_time":"28 November 2026, around 10 PM","location":"outside the railway station","narrative":"Last night at about 10 PM two men on a motorcycle snatched my phone outside the railway station and rode away.","accused_known":false,"accused_description":"two men on a black motorcycle","property_lost":[{"item":"Samsung phone","value":"₹28,000","identifier":""}]},"category":"snatching"}`;

  const now = new Date().toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Kolkata" });
  const history = c.turns.map((t) => `${t.role === "user" ? "PERSON" : "BAYAAN"}: ${t.text}`).join("\n");
  const user = `Current date/time in India: ${now}
Slots so far: ${JSON.stringify(c.slots)}
Category so far: ${c.category}
questions_asked: ${c.questionsAsked}
Topics already asked (in order): ${JSON.stringify(c.askedTopics ?? [])}
Topics already answered (do NOT ask these): ${JSON.stringify(answeredTopics(c.slots))}
Conversation:
${history || "(none)"}

PERSON just said: """${latest}"""`;
  return [
    { role: "system" as const, content: system },
    { role: "user" as const, content: user },
  ];
}
