// Seeds a ready-made demo case (useful for UI testing and as a demo fallback).
// Usage: npm run seed   → prints the case URL. Works with the local .data store only.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const file = ".data/db.json";
let db = { cases: {} };
try {
  db = JSON.parse(readFileSync(file, "utf8"));
} catch {}

const id = "BAY-DEMO01";
const now = Date.now();
const body_en = `To,
The Station House Officer,
Vidyanagar Police Station

Subject: Complaint regarding snatching of my mobile phone near Hubballi Railway Station

Respected Sir/Madam,

I, Ravi Kumar, wish to report the snatching of my mobile phone.

On 28 November 2026, at about 10:00 PM, I was walking outside the main gate of Hubballi Railway Station towards the auto stand. Two young men came on a black motorcycle without a number plate. The person sitting at the back suddenly grabbed my mobile phone from my hand and they sped away towards Gokul Road.

The rider was wearing a red helmet. The pillion rider was about 20–25 years old, thin, wearing a grey hoodie and jeans.

The phone taken is a Samsung Galaxy A35 (blue), worth about Rs. 28,000, IMEI 356789104512345.

A tea-stall owner near the gate saw the incident. There is a CCTV camera at the station entrance.

I request you to kindly register an FIR under the relevant sections of law and take necessary action. As per Section 173 of the Bharatiya Nagarik Suraksha Sanhita, 2023, I request that this information be recorded and a copy of the FIR be given to me free of cost.

Yours faithfully,
Ravi Kumar
Date: 29 November 2026`;

const rights_en = [
  "Under Section 173 of the Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023, police must register your complaint about a cognizable offence. They cannot send you away saying it is not their area — they must register a Zero FIR and transfer it.",
  "You can give the information electronically. If you do, you must sign it at the police station within three days.",
  "You are entitled to a free copy of the FIR.",
  "If the station refuses to register your FIR, you can send the complaint in writing to the Superintendent of Police (SP) of the district. Bayaan can draft that letter for you.",
  "If the SP also does not act, you can approach the Magistrate under Section 175(3) of the BNSS.",
  "If the officer refuses, say calmly: Under Section 173 of the BNSS, you cannot refuse to register a Zero FIR. Please register my complaint and give me a copy.",
];

db.cases[id] = {
  id,
  createdAt: now,
  updatedAt: now,
  lang: "en",
  category: "snatching",
  urgency: "normal",
  slots: {
    incident_type: "Mobile phone snatching",
    date_time: "28 November 2026, around 10 PM",
    location: "Vidyanagar, outside Hubballi Railway Station main gate, Hubballi",
    narrative: "Two men on a black motorcycle snatched my phone outside the railway station and fled towards Gokul Road.",
    accused_known: false,
    accused_description: "Two men, 20–25 yrs, black motorcycle without number plate, rider in red helmet, pillion in grey hoodie",
    property_lost: [{ item: "Samsung Galaxy A35 (blue)", value: "Rs. 28,000", identifier: "IMEI 356789104512345" }],
    witnesses: "Tea-stall owner near the gate",
    evidence: "CCTV at station entrance",
    complainant_name: "Ravi Kumar",
  },
  turns: [],
  questionsAsked: 4,
  interviewDone: true,
  draft: {
    subject_en: "Complaint regarding snatching of my mobile phone near Hubballi Railway Station",
    body_en,
    summary_en:
      "You are reporting that on 28 November at about 10 PM, two men on a black motorcycle snatched your Samsung phone outside Hubballi Railway Station and escaped towards Gokul Road.",
    sections: [
      { act: "BNS", section: "304", title: "Snatching", why: "Your phone was suddenly grabbed from your hand." },
      { act: "BNS", section: "303", title: "Theft", why: "Your property was taken without your consent." },
    ],
    rights_en,
    generatedAt: now,
  },
  status: "DRAFT",
  history: [{ status: "DRAFT", at: now }],
  telegramChats: [],
};

mkdirSync(".data", { recursive: true });
writeFileSync(file, JSON.stringify(db, null, 2));
console.log(`Seeded ${id} → http://localhost:3000/complaint/${id}`);
