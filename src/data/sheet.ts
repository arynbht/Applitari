import type { SentState } from "@/domain/applied";
import { dayOf, longDay } from "@/domain/days";
import { readPay } from "@/domain/pay";
import { sameJobKey } from "@/domain/same-job";
import type { Native } from "@/native/native";
import { insert, newId, update, type Db } from "./db";
import { webAddress } from "./jobs";
import { heardOn, momentOn, nothingHeard, recordReply, type SentJob } from "./sent";

const LONGEST_POSTING = 60_000;

const A_PASSWORD = new RegExp(
  String.raw`\b(?:pass ?(?:word|code|phrase)|passwd|pwd|pw|pin)\b` +
    // "Password: hunter2", but not "password is in my manager" or "PIN - kept at home".
    String.raw`(?:\s*(?:is\b|[:=]|[-–—]\s)(?!\s*(?:in|with|kept|saved|not)\b)\s*\S` +
    // "Password hunter2": a word with letters and digits in it.
    String.raw`|\s+(?=\S*\d)(?=\S*[a-z])\S+)`,
  "i",
);

/** There is no place for a password, so words that hold one are refused. */
function noPassword(words: string): string {
  if (A_PASSWORD.test(words)) throw new Error("Passwords are never kept here. Leave it in your password manager.");
  return words.trim();
}

/** An https address, without a name and password in it. Empty is none. */
function siteAddress(typed: string): string {
  const address = webAddress(typed);
  if (!address) return "";
  const site = URL.canParse(address) ? new URL(address) : null;
  if (site?.username || site?.password) throw new Error("Leave the name and password out of the address.");
  if (!site?.hostname.includes(".") || /\s/.test(address)) {
    throw new Error("That isn’t a web address. Write it like jobs.example.com.");
  }
  return address;
}

/** What the person keeps beside an application. Each is saved as it is written. */
export interface Kept {
  next: string;
  signInUrl: string;
  signInAs: string;
  statusUrl: string;
  contact: string;
  notes: string;
}

export async function keep({ db }: Native, jobId: string, kept: Partial<Kept>): Promise<void> {
  const words = (typed: string | undefined) => (typed === undefined ? undefined : noPassword(typed));
  const address = (typed: string | undefined) => (typed === undefined ? undefined : siteAddress(typed));
  await db.batch([
    update(
      "applications",
      {
        next_step: words(kept.next),
        sign_in_url: address(kept.signInUrl),
        sign_in_as: words(kept.signInAs),
        status_url: address(kept.statusUrl),
        contact: words(kept.contact),
        notes: words(kept.notes),
      },
      { job_id: jobId },
    ),
  ]);
}

export interface JobWords {
  company: string;
  title: string;
  place: string;
  pay: string;
  url: string;
}

/** Pay with no currency is in the money of where the job is. */
async function payWritten(db: Db, jobId: string, typed: string, place?: string) {
  const [job] = await db.all<{ place: string }>("select place from jobs where id = ?", [jobId]);
  const { min, max, currency, said } = readPay(typed, place ?? job?.place);
  return { pay_min: min, pay_max: max, pay_currency: currency, pay_said: said };
}

/** Puts right what the sheet says about the job itself. The posting's own words stay. */
export async function changeJob({ db }: Native, jobId: string, words: Partial<JobWords>): Promise<void> {
  const { company, title, place, pay, url } = words;
  if (company?.trim() === "") throw new Error("Say which company it is.");
  if (title?.trim() === "") throw new Error("Say what the job is called.");
  await db.batch([
    update(
      "jobs",
      {
        company: company?.trim(),
        title: title?.trim(),
        place: place?.trim(),
        ...(pay === undefined ? {} : await payWritten(db, jobId, pay, place)),
        url: url === undefined ? undefined : siteAddress(url),
      },
      { id: jobId },
    ),
  ]);
}

/** What the person says the status is. "Sent" takes back an answer written down by mistake. */
export function setStatus(native: Native, jobId: string, state: SentState): Promise<void> {
  return state === "sent" ? nothingHeard(native, jobId) : recordReply(native, jobId, state);
}

/** The day they were last heard from. Without one there was no answer, which can't be so after an interview. */
export async function setHeardOn(native: Native, { jobId, state }: Pick<SentJob, "jobId" | "state">, day: string) {
  if (day) return heardOn(native, jobId, day);
  if (state !== "sent" && state !== "heard")
    throw new Error("Choose the day. To take back what they said, change the status.");
  return nothingHeard(native, jobId);
}

function pastDay(day: string, now: Date): string {
  if (!day) throw new Error("Choose the day you sent it.");
  if (day > dayOf(now)) throw new Error("That day hasn’t come yet.");
  return momentOn(day, now);
}

export async function setSentOn({ db, now }: Native, jobId: string, day: string): Promise<void> {
  const at = pastDay(day, now());
  const [row] = await db.all<{ answered: string | null }>(
    "select answered_at as answered from applications where job_id = ?",
    [jobId],
  );
  if (row?.answered && dayOf(row.answered) < day)
    throw new Error(`They answered on ${longDay(dayOf(row.answered))}, before that day.`);
  await db.batch([
    { sql: "update applications set sent_at = ? where job_id = ? and sent_at is not null", params: [at, jobId] },
  ]);
}

export interface SentYourself extends JobWords {
  sentOn: string;
  posting: string;
}

const MADE_HERE = "Its résumé was made here. Approve it on Today, then press “I sent it” there.";
const ALREADY: Partial<Record<string, string>> = { ready: MADE_HERE, approved: MADE_HERE, filled: MADE_HERE };

/**
 * The same job, if it is already here, and how far its application has got. A company can list every
 * job at one address, so the name has to agree unless a source gave that one its own. One that went out before counts only at this address:
 * a role can open again.
 */
async function alreadyHere(db: Db, { company, title, url }: Pick<JobWords, "company" | "title" | "url">) {
  type Here = { id: string; company: string; title: string; url: string; listed: number; state: string | null };
  const jobs = await db.all<Here>(
    `select j.id, j.company, j.title, j.url, j.source_id is not null as listed, a.state from jobs j left join applications a on a.job_id = j.id
    where j.url = ? or (a.sent_at is null and j.closed_at is null)`,
    [url || null],
  );
  const same = jobs.filter((job) => sameJobKey(job.company, job.title) === sameJobKey(company, title));
  const atThisAddress = jobs.filter((job) => url && job.url === url);
  return (
    atThisAddress.find((job) => job.listed) ??
    atThisAddress.find((job) => same.includes(job)) ??
    same.find((job) => job.state === null || ALREADY[job.state])
  );
}

/**
 * Writes down an application the person sent outside the app. It starts as sent, with no résumé or
 * approval, and the database lets it be nothing earlier.
 */
export async function addSentYourself({ db, now }: Native, typed: SentYourself): Promise<string> {
  const [company, title, posting] = [typed.company.trim(), typed.title.trim(), typed.posting.trim()];
  if (!company) throw new Error("Say which company it is.");
  if (!title) throw new Error("Say what the job is called.");
  if (posting.length > LONGEST_POSTING) throw new Error("That is too long for a posting. Paste only the posting.");
  const at = pastDay(typed.sentOn, now());
  const [url, pay] = [siteAddress(typed.url), readPay(typed.pay, typed.place)];
  const known = await alreadyHere(db, { company, title, url });
  if (known?.state) throw new Error(ALREADY[known.state] ?? "That one is already in your list.");
  const id = known?.id ?? newId();
  await db.batch([
    ...(known
      ? [{ sql: "update jobs set posting = ? where id = ? and posting = ''", params: [posting, id] }]
      : [
          insert("jobs", {
            id,
            company,
            title,
            posting,
            url,
            place: typed.place.trim(),
            pay_min: pay.min,
            pay_max: pay.max,
            pay_currency: pay.currency,
            pay_said: pay.said,
            found_at: now().toISOString(),
          }),
        ]),
    insert("applications", { job_id: id, state: "sent", sent_at: at, outside: 1 }),
  ]);
  return id;
}

/** Keeps a copy of a posting for a job that has none. */
export async function keepPosting({ db }: Native, jobId: string, posting: string): Promise<void> {
  if (!posting.trim()) throw new Error("Paste the posting.");
  if (posting.trim().length > LONGEST_POSTING)
    throw new Error("That is too long for a posting. Paste only the posting.");
  await db.batch([update("jobs", { posting: posting.trim() }, { id: jobId, posting: "" })]);
}

/** The person says whether the posting is still up. The copy stays either way. */
export function takenDown({ db, now }: Native, jobId: string, down: boolean): Promise<void> {
  return db.batch([update("jobs", { closed_at: down ? now().toISOString() : null }, { id: jobId })]);
}

const HIDDEN_COLUMNS = "sheet_hidden";

/** The columns the person hid, or null while they haven't chosen. */
export async function hiddenColumns(db: Db): Promise<string[] | null> {
  const [row] = await db.all<{ value: string }>("select value from settings where key = ?", [HIDDEN_COLUMNS]);
  return row ? (JSON.parse(row.value) as string[]) : null;
}

export function hideColumns({ db }: Native, hidden: string[]): Promise<void> {
  return db.batch([
    {
      sql: "insert into settings (key, value) values (?, ?) on conflict (key) do update set value = excluded.value",
      params: [HIDDEN_COLUMNS, JSON.stringify(hidden)],
    },
  ]);
}

export interface GivenAnswer {
  jobId: string;
  question: string;
  answer: string;
}

/** Every answer that went out, by job, in the order they were given. */
export function givenAnswers(db: Db): Promise<GivenAnswer[]> {
  return db.all<GivenAnswer>(
    `select n.job_id as jobId, n.question, n.answer from application_answers n
    join applications a on a.job_id = n.job_id where a.sent_at is not null order by n.rowid`,
  );
}
