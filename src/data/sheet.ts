import type { SentState } from "@/domain/applied";
import { dayOf, longDay } from "@/domain/days";
import { readPay } from "@/domain/pay";
import type { Native } from "@/native/native";
import { insert, newId, update, type Db } from "./db";
import { webAddress } from "./jobs";
import { momentOn, nothingHeard, recordReply } from "./sent";

const LONGEST_POSTING = 60_000;

const A_PASSWORD =
  /\b(?:pass ?(?:word|code|phrase)|passwd|pwd|pin)\b\s*(?:is\b(?! (?:in|with|kept|saved|not)\b)|[:=])\s*\S/i;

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

/** Puts right what the sheet says about the job itself. The posting's own words stay. */
export async function changeJob({ db }: Native, jobId: string, words: Partial<JobWords>): Promise<void> {
  const { company, title, place, pay, url } = words;
  if (company?.trim() === "") throw new Error("Say which company it is.");
  if (title?.trim() === "") throw new Error("Say what the job is called.");
  const read = pay === undefined ? undefined : readPay(pay);
  await db.batch([
    update(
      "jobs",
      {
        company: company?.trim(),
        title: title?.trim(),
        place: place?.trim(),
        pay_min: read?.min,
        pay_max: read?.max,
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

/** A job already here at this address, and how far its application has got. */
async function jobAt(db: Db, url: string) {
  if (!url) return null;
  const [job] = await db.all<{ id: string; state: string | null }>(
    "select j.id, a.state from jobs j left join applications a on a.job_id = j.id where j.url = ? limit 1",
    [url],
  );
  return job ?? null;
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
  const [url, pay] = [siteAddress(typed.url), readPay(typed.pay)];
  const known = await jobAt(db, url);
  if (known?.state) throw new Error(ALREADY[known.state] ?? "That one is already in your list.");
  const id = known?.id ?? newId();
  await db.batch([
    ...(known
      ? []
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
