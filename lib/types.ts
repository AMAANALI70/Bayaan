export type Lang = "hi" | "en" | "kn";

export const LANGS: Record<Lang, { label: string; native: string; sarvam: string }> = {
  hi: { label: "Hindi", native: "हिंदी", sarvam: "hi-IN" },
  en: { label: "English", native: "English", sarvam: "en-IN" },
  kn: { label: "Kannada", native: "ಕನ್ನಡ", sarvam: "kn-IN" },
};

export type Category =
  | "theft"
  | "snatching"
  | "robbery"
  | "burglary"
  | "assault"
  | "threat"
  | "cyber_fraud"
  | "cheating"
  | "harassment_women"
  | "stalking"
  | "domestic_violence"
  | "property_damage"
  | "trespass"
  | "missing_person"
  | "kidnapping"
  | "other";

export type Urgency = "normal" | "urgent" | "immediate_danger";

export interface PropertyItem {
  item: string;
  value?: string;
  identifier?: string; // IMEI, serial, vehicle no.
}

export interface CaseSlots {
  incident_type?: string;
  date_time?: string;
  location?: string;
  narrative?: string;
  accused_known?: boolean;
  accused_description?: string;
  injuries?: string;
  property_lost?: PropertyItem[];
  financial_loss?: {
    amount?: string;
    transaction_ids?: string;
    fraudster_contact?: string;
    bank_or_app?: string;
  };
  witnesses?: string;
  evidence?: string;
  complainant_name?: string;
  complainant_phone?: string;
  complainant_address?: string;
}

export interface Turn {
  role: "user" | "assistant";
  text: string; // in the user's language
  text_en?: string; // English working copy
  at: number;
}

export interface SuggestedSection {
  act: string; // "BNS" | "IT Act"
  section: string;
  title: string;
  why: string;
}

export interface Draft {
  subject_en: string;
  body_en: string;
  summary_en: string;
  subject_local?: string;
  body_local?: string;
  summary_local?: string;
  sections: SuggestedSection[];
  rights_en: string[];
  rights_local?: string[];
  generatedAt: number;
}

export type CaseStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "FIR_REGISTERED"
  | "INVESTIGATION"
  | "CLOSED"
  | "REJECTED";

export const STATUS_LABEL: Record<CaseStatus, { en: string; hi: string; kn: string }> = {
  DRAFT: { en: "Draft", hi: "ड्राफ्ट", kn: "ಕರಡು" },
  SUBMITTED: { en: "Submitted to e-FIR portal", hi: "ई-एफआईआर पोर्टल पर जमा", kn: "ಇ-ಎಫ್‌ಐಆರ್ ಪೋರ್ಟಲ್‌ಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ" },
  UNDER_REVIEW: { en: "Under review by police", hi: "पुलिस द्वारा जांच में", kn: "ಪೊಲೀಸ್ ಪರಿಶೀಲನೆಯಲ್ಲಿ" },
  FIR_REGISTERED: { en: "FIR registered", hi: "एफआईआर दर्ज", kn: "ಎಫ್‌ಐಆರ್ ದಾಖಲಾಗಿದೆ" },
  INVESTIGATION: { en: "Investigation in progress", hi: "जांच जारी", kn: "ತನಿಖೆ ನಡೆಯುತ್ತಿದೆ" },
  CLOSED: { en: "Closed", hi: "बंद", kn: "ಮುಕ್ತಾಯ" },
  REJECTED: { en: "Returned by police", hi: "पुलिस द्वारा लौटाया गया", kn: "ಪೊಲೀಸರಿಂದ ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ" },
};

export interface StatusEvent {
  status: CaseStatus;
  at: number;
  note?: string;
  by?: string;
}

export interface PortalInfo {
  ackNo: string;
  receivedAt: number;
  station: string;
  district: string;
  firNo?: string;
  io?: string; // investigating officer
}

export interface CaseRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  lang: Lang; // detected from the person's speech (updated every turn), never picked from a menu
  mixed?: boolean; // the person mixes their language with English, so Bayaan replies in the same mix
  category: Category;
  urgency: Urgency;
  slots: CaseSlots;
  turns: Turn[];
  questionsAsked: number;
  askedTopics?: string[];
  interviewDone: boolean;
  draft?: Draft;
  status: CaseStatus;
  history: StatusEvent[];
  portal?: PortalInfo;
  telegramChats: number[];
}
