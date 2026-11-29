import type { Category } from "./types";

/**
 * Curated legal reference. The LLM may ONLY pick sections from this list,
 * so it cannot invent section numbers. Verified against the BNS 2023 / IT Act 2000 text.
 */
export interface LegalSection {
  act: "BNS" | "IT Act";
  section: string;
  title: string;
  covers: string;
  categories: Category[];
  keywords: string[];
}

export const SECTIONS: LegalSection[] = [
  { act: "BNS", section: "303", title: "Theft", covers: "dishonestly taking movable property without consent", categories: ["theft", "snatching", "burglary"], keywords: ["stole", "stolen", "theft", "missing", "chori", "taken"] },
  { act: "BNS", section: "304", title: "Snatching", covers: "suddenly or quickly or forcibly seizing or grabbing movable property (phone, chain, bag)", categories: ["snatching"], keywords: ["snatch", "grabbed", "chain", "bike", "chheen", "pulled"] },
  { act: "BNS", section: "305", title: "Theft in a dwelling house, transport or place of worship", covers: "theft in a house, vehicle used for transport of goods/passengers, or place of worship", categories: ["theft", "burglary"], keywords: ["house", "home", "bus", "train", "temple", "ghar"] },
  { act: "BNS", section: "309", title: "Robbery", covers: "theft or extortion with violence, hurt or fear of instant hurt", categories: ["robbery", "snatching"], keywords: ["knife", "weapon", "threatened", "robbed", "beat", "force", "loot"] },
  { act: "BNS", section: "308", title: "Extortion", covers: "putting a person in fear of injury to dishonestly obtain property or money", categories: ["threat", "cyber_fraud", "robbery"], keywords: ["extort", "demand", "pay or", "blackmail", "ransom"] },
  { act: "BNS", section: "331", title: "House-trespass or house-breaking", covers: "breaking into a house, especially by night, to commit an offence", categories: ["burglary", "trespass"], keywords: ["broke", "lock", "break-in", "night", "entered house"] },
  { act: "BNS", section: "329", title: "Criminal trespass and house-trespass", covers: "entering property in another's possession to commit an offence, intimidate, insult or annoy", categories: ["trespass", "burglary"], keywords: ["trespass", "entered", "land", "property", "encroach"] },
  { act: "BNS", section: "324", title: "Mischief", covers: "intentionally destroying or damaging property", categories: ["property_damage"], keywords: ["damage", "broke", "vandal", "burnt", "destroyed", "scratched"] },
  { act: "BNS", section: "115", title: "Voluntarily causing hurt", covers: "intentionally causing bodily pain, disease or infirmity", categories: ["assault", "domestic_violence"], keywords: ["hit", "slap", "beat", "punched", "hurt", "maara"] },
  { act: "BNS", section: "117", title: "Voluntarily causing grievous hurt", covers: "fracture, serious injury, loss of sight/hearing, permanent disfigurement", categories: ["assault", "domestic_violence"], keywords: ["fracture", "broken bone", "hospital", "serious", "stitches", "bleeding"] },
  { act: "BNS", section: "118", title: "Hurt or grievous hurt by dangerous weapons or means", covers: "hurt using a weapon, fire, acid, poison, etc.", categories: ["assault", "robbery"], keywords: ["knife", "rod", "weapon", "acid", "stick", "blade"] },
  { act: "BNS", section: "126", title: "Wrongful restraint", covers: "obstructing a person from going where they have a right to go", categories: ["assault", "harassment_women", "kidnapping"], keywords: ["stopped", "blocked", "restrained", "not let me"] },
  { act: "BNS", section: "127", title: "Wrongful confinement", covers: "restraining a person within certain limits (locking someone in)", categories: ["kidnapping", "domestic_violence"], keywords: ["locked", "confined", "kept inside", "band kar"] },
  { act: "BNS", section: "351", title: "Criminal intimidation", covers: "threatening injury to person, reputation or property to cause alarm", categories: ["threat", "harassment_women", "domestic_violence"], keywords: ["threat", "kill", "dhamki", "threaten", "warned"] },
  { act: "BNS", section: "352", title: "Intentional insult to provoke breach of peace", covers: "intentional insult meant to provoke a person", categories: ["threat", "assault"], keywords: ["abuse", "insult", "gaali", "abused"] },
  { act: "BNS", section: "318", title: "Cheating", covers: "deceiving a person to dishonestly deliver property or money", categories: ["cheating", "cyber_fraud"], keywords: ["cheat", "fraud", "fake", "deceived", "dhokha", "paid"] },
  { act: "BNS", section: "319", title: "Cheating by personation", covers: "cheating by pretending to be another person (e.g. fake officer, fake bank staff)", categories: ["cyber_fraud", "cheating"], keywords: ["pretend", "posing", "officer", "cbi", "bank employee", "customs", "police"] },
  { act: "BNS", section: "316", title: "Criminal breach of trust", covers: "dishonest misappropriation of property entrusted to someone", categories: ["cheating"], keywords: ["entrusted", "trust", "advance", "deposit", "kept my"] },
  { act: "BNS", section: "74", title: "Assault or criminal force to woman with intent to outrage her modesty", covers: "physical force on a woman intending to outrage modesty", categories: ["harassment_women"], keywords: ["touched", "groped", "molest", "grabbed me"] },
  { act: "BNS", section: "75", title: "Sexual harassment", covers: "unwelcome physical contact, demand for sexual favours, showing pornography, sexually coloured remarks", categories: ["harassment_women"], keywords: ["harass", "remarks", "comments", "sexual", "obscene"] },
  { act: "BNS", section: "78", title: "Stalking", covers: "following a woman or repeatedly contacting / monitoring her despite disinterest", categories: ["stalking", "harassment_women"], keywords: ["follow", "stalk", "keeps calling", "messages", "peecha"] },
  { act: "BNS", section: "79", title: "Word, gesture or act intended to insult the modesty of a woman", covers: "obscene words, sounds, gestures or objects directed at a woman", categories: ["harassment_women"], keywords: ["gesture", "whistle", "obscene", "vulgar"] },
  { act: "BNS", section: "85", title: "Cruelty by husband or relatives of husband", covers: "cruelty to a married woman by husband or his relatives, including dowry harassment", categories: ["domestic_violence"], keywords: ["husband", "in-laws", "dowry", "sasural", "pati"] },
  { act: "BNS", section: "80", title: "Dowry death", covers: "death of a woman within 7 years of marriage after cruelty linked to dowry", categories: ["domestic_violence"], keywords: ["dowry death"] },
  { act: "BNS", section: "109", title: "Attempt to murder", covers: "an act done with intention or knowledge that it could cause death", categories: ["assault"], keywords: ["kill me", "tried to kill", "strangle", "stabbed", "run over", "jaan se"] },
  { act: "BNS", section: "137", title: "Kidnapping", covers: "taking a minor or person of unsound mind away from lawful guardian, or a person out of India", categories: ["kidnapping", "missing_person"], keywords: ["kidnap", "took my child", "abducted", "uthaa"] },
  { act: "BNS", section: "356", title: "Defamation", covers: "making or publishing statements to harm a person's reputation", categories: ["other", "harassment_women"], keywords: ["defame", "reputation", "spread lies", "posted about me"] },
  { act: "IT Act", section: "66C", title: "Identity theft", covers: "fraudulent use of another person's electronic signature, password or unique identification", categories: ["cyber_fraud"], keywords: ["otp", "password", "account hacked", "my aadhaar", "identity"] },
  { act: "IT Act", section: "66D", title: "Cheating by personation using a computer resource", covers: "cheating by pretending to be someone else via phone, app, website or online", categories: ["cyber_fraud"], keywords: ["upi", "online", "call", "whatsapp", "link", "app", "video call"] },
];

/** Pick the most relevant candidate sections for the LLM to choose from. */
export function candidateSections(category: Category, text: string, max = 10): LegalSection[] {
  const t = text.toLowerCase();
  const scored = SECTIONS.map((s) => {
    let score = s.categories.includes(category) ? 5 : 0;
    for (const k of s.keywords) if (t.includes(k)) score += 2;
    return { s, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map((x) => x.s);
}

export function isKnownSection(act: string, section: string): LegalSection | undefined {
  return SECTIONS.find((s) => s.act.toLowerCase() === act.toLowerCase().trim() && s.section === section.trim());
}
