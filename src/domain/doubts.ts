import { daysSince, longDate } from "./dates";
import { list } from "./words";

/**
 * Why a posting doesn't add up, by plain rules. It says what the posting asks or how long it has
 * been up, never what the employer is. When a sentence could be innocent, it isn't counted.
 */
export type DoubtKind = "pay" | "chat" | "details" | "old" | "again";

export interface Doubt {
  kind: DoubtKind;
  /** The posting's own words. Empty for the two about dates. */
  quote: string;
}

interface Doubted {
  company: string;
  posting: string;
  firstPostedAt: string | null;
  /** When the app saw it come back after it had left. */
  returns: string[];
}

const OLD_DAYS = 60;
const LONGEST_QUOTE = 300;

/** "We will never ask you to pay", "if anyone asks you", "at no cost". */
const DENIES =
  /\b(?:never|cannot|nobody|no one|without|do not|does not|will not|should not|must not|is not|are not)\b|n[’']t\b|\bno (?:\w+ )?(?:fees?|costs?|charges?|deposits?|payments?)\b|\bfree of charge\b|\bif (?:anyone|someone|you are asked)\b|\breport (?:it|them|this)\b/i;
/** A sentence near one of these is a warning about other people. */
const WARNS = /\b(?:scams?|scammers?|fraud\w*|fake|impersonat\w*|phishing|beware|pretend\w*|legitimate)\b/i;
/** The money, chat or details are someone else's, so this is the work and not the hiring. */
const SOMEONE_ELSE =
  /\b(?:customers?|clients?|users?|merchants?|tenants?|students?|borrowers?|members|patients?|suppliers?|vendors?|shoppers?|drivers(?![’'])|sellers?|donors?|guests?|residents?|invoices?)\b/i;
const IS_THE_WORK =
  /\b(?:build|design|develop|maintain|improve|integrat|implement|automat|support|own|test|engineer)(?:s|e|ing|ed|ion|ions)?\b/i;
const THEY_PAY =
  /\b(?:we|company|employer)(?:[’']ll| will| also| fully)? (?:pay|cover|fund|provide)|\breimburs|\bstipend|\ballowance|\bbudget\b|\b(?:paid|covered) by (?:us|the company)|\b(?:at|on) our (?:cost|expense)/i;

const AMOUNT = /[$£€₹]\s?\d[\d,]*(?:\.\d\d)?(?![\d,]*\s?(?:k|m|million)\b)/i;
const COST =
  "background check|dbs check|police check|credit check|drug test|application|registration|training|onboarding|processing|equipment|starter kit|laptop|certification|certificate|uniform|work permit|visa|paperwork|screening";
const YOU_MUST =
  "\\b(?:you|applicants?|candidates?|new hires?)(?:[’']ll)?(?: (?:will|must|should|need to|have to|are required to|are asked to|are expected to|be required to|be asked to|need|then|first|also|only|just))+ ";
const PLEASE = "^(?:please |then |kindly |first,? |to [\\w ]{3,60}, (?:please |you )?)?";
const PAYING = new RegExp(
  `(?:${YOU_MUST}|${PLEASE}|\\byou )(?:pay .{0,30}\\b(?:${COST})\\b|(?:pay|send|wire|transfer|deposit) .{0,20}[$£€₹]\\s?\\d.{0,20}\\b(?:fee|deposit|for|to|before|via|by|using)\\b)`,
  "i",
);
const BUYING = new RegExp(
  `(?:${YOU_MUST}|${PLEASE})(?:buy|purchase) (?:.{0,20}gift cards?|(?:your own|the|a) .{0,30}\\b(?:${COST})\\b)`,
  "i",
);
const FEE = new RegExp(
  `\\b(?:${COST}) (?:fee|deposit|charge)\\b.{0,60}\\b(?:required|due|payable|applies|must be paid|upfront|up front|before (?:you|your|the))|\\b(?:${COST}) (?:fee|deposit|charge)(?: is|:| of)? [$£€₹]\\s?\\d|\\brefundable (?:fee|deposit)\\b`,
  "i",
);
/** "Pay $45 an hour" is a wage. */
const WAGE =
  /\b(?:hour|hourly|hr|year|yearly|annual\w*|month|week|salary|range|bonus)\b|[$£€₹][\d,.]+\s?(?:to|-|–)\s?[$£€₹]/i;

const asksToPay = (sentence: string) =>
  (PAYING.test(sentence) || BUYING.test(sentence) || (FEE.test(sentence) && !IS_THE_WORK.test(sentence))) &&
  !WAGE.test(sentence) &&
  !THEY_PAY.test(sentence);

// "Signal" is also a word: "signal processing", "signal to noise".
const APP =
  "(?:whats ?app|telegram|wechat|viber|signal(?=[.,;:!)]|$| (?:to (?!noise)|at |for |so ))|google (?:chat|hangouts)|hangouts|(?:facebook )?messenger)";
const HIRING = "(?:us|me|hr|(?:our|the|your) (?:hr|hiring|recruit\\w*|talent|interviewer|team)\\b[\\w ]{0,20})";
const MOVES_TO_CHAT = new RegExp(
  `\\b(?:message|text|contact|reach|write to|chat with|talk to|add|ping|interview with) ${HIRING}.{0,30}\\b(?:on|via|through|over|using|by) (?:our )?${APP}` +
    `|\\binterviews?\\b.{0,40}\\b(?:on|via|through|over|using|by) ${APP}` +
    `|\\bwe(?:[’']ll| will)? (?:continue|talk|chat|speak|contact you|message you|text you|interview)\\b.{0,40}\\b(?:on|via|through|over|using|by) ${APP}`,
  "i",
);

const BANK =
  "bank(?:ing)? (?:account|details|information|login)|routing number|account number|(?:credit|debit) card|sort code|\\biban\\b|\\bifsc\\b";
const ID =
  "social security|ssn\\b|passport (?:number|copy|photo|scan)|driver[’']?s licen[cs]e|licen[cs]e number|national insurance number|(?:national |photo )?id (?:number|card)|passport\\b|aadhaa?r|\\bpan (?:card|number)|tax file number|\\bpps (?:number|no)|social insurance number";
const HANDS_OVER = "(?:send|provide|submit|share|give|include|enter|confirm|email|text|reply with|attach)";
const DETAILS = new RegExp(`\\b${HANDS_OVER}\\b.{0,50}\\byour\\b.{0,60}(?:${BANK}|${ID})`, "i");
const RIGHT_AWAY = new RegExp(`^(?:please |then |kindly |first,? )?${HANDS_OVER}\\b`, "i");
const BEFORE_INTERVIEW =
  /\bbefore (?:\w+ ){0,3}(?:interview|call|chat|apply|applying)|\bwith your (?:application|résumé|resume|cv)\b|\bto (?:apply|be considered|schedule|book|secure|reserve)\b|\bwhen (?:you )?apply/i;
const AFTER_OFFER =
  /\b(?:after|once|upon|following|if)\b.{0,40}\b(?:offer|hired?|hiring|accept\w*|start|successful)|\b(?:first day|onboarding|payroll|right to work|work authori[sz]ation|clearance|i-9)\b/i;

const asksForDetails = (sentence: string) =>
  DETAILS.test(sentence) &&
  !AFTER_OFFER.test(sentence) &&
  (BEFORE_INTERVIEW.test(sentence) || RIGHT_AWAY.test(sentence));

const chatIsTheirs = (company: string) => new RegExp(APP, "i").test(company);

function textDoubt(sentence: string, company: string): DoubtKind | null {
  if (SOMEONE_ELSE.test(sentence) || DENIES.test(sentence)) return null;
  if (asksToPay(sentence)) return "pay";
  if (MOVES_TO_CHAT.test(sentence) && !chatIsTheirs(company)) return "chat";
  return asksForDetails(sentence) ? "details" : null;
}

const sentences = (posting: string) =>
  posting
    .split(/\n+|(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

function textDoubts({ posting, company }: Doubted): Doubt[] {
  const all = sentences(posting);
  const found = new Map<DoubtKind, Doubt>();
  all.forEach((sentence, i) => {
    if (all.slice(Math.max(0, i - 2), i + 2).some((near) => WARNS.test(near))) return;
    // No real sentence needs more, and a posting is a stranger's: this keeps the reading quick.
    const quote = sentence.slice(0, LONGEST_QUOTE).trim();
    const kind = textDoubt(quote, company);
    if (kind && !found.has(kind)) found.set(kind, { kind, quote });
  });
  return [...found.values()];
}

/** Every reason this posting doesn't add up, or none. */
export function doubtsOf(job: Doubted, now: Date): Doubt[] {
  const old = job.firstPostedAt !== null && daysSince(job.firstPostedAt, now) >= OLD_DAYS;
  return [
    ...textDoubts(job),
    ...(old ? [{ kind: "old" as const, quote: "" }] : []),
    ...(job.returns.length > 0 ? [{ kind: "again" as const, quote: "" }] : []),
  ];
}

const PURPOSES: [RegExp, string][] = [
  [/background check/i, "a background check"],
  [/dbs check/i, "a DBS check"],
  [/police check/i, "a police check"],
  [/credit check/i, "a credit check"],
  [/drug test/i, "a drug test"],
  [/starter kit/i, "a starter kit"],
  [/training/i, "training"],
  [/registration/i, "registration"],
  [/equipment/i, "equipment"],
  [/laptop/i, "a laptop"],
  [/certificat/i, "a certificate"],
  [/uniform/i, "a uniform"],
  [/visa|work permit/i, "a visa"],
  [/onboarding/i, "onboarding"],
  [/application/i, "your application"],
];

function payReason(quote: string): string {
  if (/gift cards?/i.test(quote)) return "Asks you to buy gift cards";
  const amount = AMOUNT.exec(quote)?.[0].replace(/\s/, "");
  const purpose = PURPOSES.find(([words]) => words.test(quote))?.[1];
  return ["Asks you to pay", amount, purpose ? `for ${purpose}` : amount ? null : "money"].filter(Boolean).join(" ");
}

/** The reason in words, such as "Asks you to pay $85 for a background check". */
export function reason({ kind, quote }: Doubt, job: Pick<Doubted, "firstPostedAt" | "returns">, now: Date): string {
  switch (kind) {
    case "pay":
      return payReason(quote);
    case "chat":
      return "Wants to move to a private chat";
    case "details":
      return `Asks for ${new RegExp(BANK, "i").test(quote) ? "bank details" : "ID numbers"} before an interview`;
    case "old":
      return `First posted ${daysSince(job.firstPostedAt!, now)} days ago`;
    case "again":
      return `Put up again on ${list(job.returns.map((at) => longDate(at, now)))}`;
  }
}

/** Asking for money, a private chat or numbers is about the company. The dates are about the job. */
export const isAboutTheCompany = ({ kind }: Doubt): boolean => kind !== "old" && kind !== "again";
