import type { Lang } from "./types";

const dict = {
  tagline: {
    hi: "आप बोलिए। बयान हम लिखेंगे।",
    en: "You speak. We write your complaint.",
    kn: "ನೀವು ಹೇಳಿ. ದೂರನ್ನು ನಾವು ಬರೆಯುತ್ತೇವೆ.",
  },
  intro: {
    hi: "माइक दबाइए और बताइए क्या हुआ। हिंदी, कन्नड़ या इंग्लिश, या मिलाकर, जैसे आप रोज़ बोलते हैं। बयान खुद भाषा पहचान लेगा, कुछ छोटे सवाल पूछेगा और फिर शिकायत लिख देगा।",
    en: "Tap the orb and tell what happened, in your own words. Speak English, Hindi or Kannada, or mix them the way you usually talk. Bayaan recognises the language by itself, asks a few short questions, then writes the complaint.",
    kn: "ಮೈಕ್ ಒತ್ತಿ, ಏನಾಯಿತು ಎಂದು ನಿಮ್ಮದೇ ಮಾತುಗಳಲ್ಲಿ ಹೇಳಿ. ಕನ್ನಡ, ಹಿಂದಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್, ಅಥವಾ ಬೆರೆಸಿ, ನೀವು ದಿನಾ ಮಾತನಾಡುವಂತೆಯೇ. ಬಯಾನ್ ಭಾಷೆಯನ್ನು ತಾನೇ ಗುರುತಿಸಿ, ಕೆಲವು ಸಣ್ಣ ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳಿ, ನಂತರ ದೂರು ಬರೆಯುತ್ತದೆ.",
  },
  greeting: {
    hi: "नमस्ते, मैं बयान हूँ। आराम से बताइए, क्या हुआ? हिंदी, कन्नड़ या इंग्लिश, जिसमें भी आप सहज हों, उसी में बोलिए।",
    en: "Hello, I'm Bayaan. Take your time and tell me what happened. Speak in English, Hindi or Kannada, whichever is easiest for you.",
    kn: "ನಮಸ್ಕಾರ, ನಾನು ಬಯಾನ್. ನಿಧಾನವಾಗಿ ಹೇಳಿ, ಏನಾಯಿತು? ಕನ್ನಡ, ಹಿಂದಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್, ನಿಮಗೆ ಯಾವುದು ಸುಲಭವೋ ಅದರಲ್ಲೇ ಮಾತನಾಡಿ.",
  },
  tapToSpeak: { hi: "बोलने के लिए दबाएँ", en: "Tap to speak", kn: "ಮಾತನಾಡಲು ಒತ್ತಿ" },
  start: { hi: "शुरू करने के लिए दबाएँ", en: "Tap to start", kn: "ಪ್ರಾರಂಭಿಸಲು ಒತ್ತಿ" },
  listening: { hi: "सुन रहा हूँ… रुकने पर अपने-आप भेज दूँगा", en: "Listening… I'll send when you pause", kn: "ಕೇಳುತ್ತಿದ್ದೇನೆ… ನೀವು ನಿಲ್ಲಿಸಿದಾಗ ಕಳುಹಿಸುತ್ತೇನೆ" },
  thinking: { hi: "समझ रहा हूँ…", en: "Understanding…", kn: "ಅರ್ಥಮಾಡಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ…" },
  speaking: { hi: "बोल रहा हूँ · बीच में बोलने के लिए दबाएँ", en: "Speaking · tap to interrupt", kn: "ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ · ಮಧ್ಯೆ ಮಾತನಾಡಲು ಒತ್ತಿ" },
  drafting: { hi: "आपकी शिकायत लिखी जा रही है…", en: "Writing your complaint…", kn: "ನಿಮ್ಮ ದೂರನ್ನು ಬರೆಯಲಾಗುತ್ತಿದೆ…" },
  typeInstead: { hi: "या यहाँ लिखें", en: "Or type here", kn: "ಅಥವಾ ಇಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ" },
  finishNow: { hi: "बस इतना ही, शिकायत लिखिए", en: "That's all, write the complaint", kn: "ಇಷ್ಟೇ, ದೂರು ಬರೆಯಿರಿ" },
  listen: { hi: "सुनिए", en: "Listen", kn: "ಕೇಳಿ" },
  stop: { hi: "रोकें", en: "Stop", kn: "ನಿಲ್ಲಿಸಿ" },
  correct: { hi: "बोलकर सुधारें", en: "Correct by voice", kn: "ಮಾತಿನ ಮೂಲಕ ತಿದ್ದಿ" },
  yourRights: { hi: "आपके अधिकार", en: "Your rights", kn: "ನಿಮ್ಮ ಹಕ್ಕುಗಳು" },
  sayAtStation: { hi: "थाने पर यह बोलिए", en: "Say this at the station", kn: "ಠಾಣೆಯಲ್ಲಿ ಇದನ್ನು ಹೇಳಿ" },
  isThisRight: { hi: "क्या यह सही है?", en: "Is this correct?", kn: "ಇದು ಸರಿಯೇ?" },
  conversation: { hi: "बातचीत", en: "Conversation", kn: "ಸಂಭಾಷಣೆ" },
} satisfies Record<string, Record<Lang, string>>;

export type Key = keyof typeof dict;
export function t(key: Key, lang: Lang): string {
  return dict[key][lang];
}
