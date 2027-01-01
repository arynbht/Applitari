/** The columns of the sheet, how each one sorts, and what goes into the download. */

import { nextStep, statusOf, STATUSES, type Interview, type SentState } from "./applied";
import { capital, count, payOf } from "./words";

export interface SheetJob {
  jobId: string;
  company: string;
  title: string;
  place: string;
  payMin: number | null;
  payMax: number | null;
  payCurrency: string;
  paySaid: string;
  url: string;
  state: SentState;
  outside: number;
  closed: number;
  nextWritten: string;
  signInUrl: string;
  signInAs: string;
  statusUrl: string;
  contact: string;
  notes: string;
  sentOn: string;
  heardOn: string | null;
  letGoOn: string | null;
  followedUpOn: string | null;
  days: number;
  interviews: Interview[];
}

export interface Given {
  jobId: string;
  question: string;
  answer: string;
}

type Sorted = "words" | "days" | "pay" | "status";

interface Column {
  id: string;
  label: string;
  /** How wide it is on a laptop, in pixels. */
  width: number;
  sorts: Sorted;
}

export const COLUMNS = [
  { id: "job", label: "Company and role", width: 166, sorts: "words" },
  { id: "status", label: "Status", width: 100, sorts: "status" },
  { id: "sent", label: "Sent", width: 86, sorts: "days" },
  { id: "heard", label: "Last heard", width: 92, sorts: "days" },
  { id: "next", label: "What’s next", width: 156, sorts: "days" },
  { id: "pay", label: "Pay and place", width: 134, sorts: "pay" },
  { id: "resume", label: "Résumé", width: 84, sorts: "words" },
  { id: "login", label: "Login", width: 270, sorts: "words" },
  { id: "posting", label: "Posting", width: 94, sorts: "words" },
  { id: "statusPage", label: "Status page", width: 104, sorts: "words" },
  { id: "contact", label: "Contact", width: 200, sorts: "words" },
  { id: "notes", label: "Notes", width: 260, sorts: "words" },
  { id: "answers", label: "Answers you gave", width: 150, sorts: "days" },
] as const satisfies Column[];

export type ColumnId = (typeof COLUMNS)[number]["id"];

/** What is left out until the person says otherwise. */
export const HIDDEN_AT_FIRST: ColumnId[] = ["contact", "notes", "answers"];

export interface Sort {
  by: ColumnId;
  down: boolean;
}

const WAY: Record<Sorted, [up: string, down: string]> = {
  words: ["A to Z", "Z to A"],
  days: ["Oldest first", "Newest first"],
  pay: ["Lowest first", "Highest first"],
  status: ["Sent first", "Sent last"],
};

const WAYS: Partial<Record<ColumnId, [up: string, down: string]>> = {
  next: ["Soonest first", "Latest first"],
  answers: ["Fewest first", "Most first"],
};

/** "Newest first", for the column the sheet is sorted by. */
export function wayOf({ by, down }: Sort): string {
  const { sorts } = COLUMNS.find((c) => c.id === by)!;
  return (WAYS[by] ?? WAY[sorts])[down ? 1 : 0];
}

/** Days and pay are most wanted from the top, and what's next from the soonest. */
export const firstWay = (by: ColumnId): boolean =>
  by !== "next" && ["days", "pay"].includes(COLUMNS.find((c) => c.id === by)!.sorts);

/** Without "https://" and "www.", as people say an address. */
export function siteName(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : url;
}

const POSTING = { open: "Open", saved: "Saved copy", none: "" };
export const postingOf = ({ closed, url }: Pick<SheetJob, "closed" | "url">) =>
  closed ? POSTING.saved : url ? POSTING.open : POSTING.none;

type Key = string | number | null;

function sortKey(job: SheetJob, by: ColumnId, clock: string, answers: number): Key {
  const keys: Record<ColumnId, () => Key> = {
    job: () => `${job.company} ${job.title}`,
    status: () => STATUSES.indexOf(statusOf(job)),
    sent: () => job.sentOn,
    heard: () => job.heardOn,
    next: () => nextStep(job, clock)?.day ?? null,
    pay: () => job.payMax ?? job.payMin,
    resume: () => (job.outside ? null : "here"),
    login: () => siteName(job.signInUrl) || job.signInAs,
    posting: () => postingOf(job),
    statusPage: () => siteName(job.statusUrl),
    contact: () => job.contact,
    notes: () => job.notes,
    answers: () => answers,
  };
  return keys[by]();
}

/** An empty cell comes last, whichever way the rest goes. */
export function sorted<J extends SheetJob>(jobs: J[], { by, down }: Sort, clock: string, given: Given[]): J[] {
  const keyed = jobs.map((job) => ({
    job,
    key: sortKey(job, by, clock, given.filter((a) => a.jobId === job.jobId).length),
  }));
  const empty = (key: Key) => key === null || key === "";
  // Amounts in two currencies have no order, so each currency keeps to itself.
  const group = ({ job }: { job: J }) => (by === "pay" ? job.payCurrency : "");
  return keyed
    .sort((a, b) => {
      if (empty(a.key) || empty(b.key)) return Number(empty(a.key)) - Number(empty(b.key));
      if (group(a) !== group(b)) return group(a) < group(b) ? -1 : 1;
      const order =
        typeof a.key === "number" && typeof b.key === "number"
          ? a.key - b.key
          : String(a.key).localeCompare(String(b.key), "en", { sensitivity: "base" });
      return down ? -order : order;
    })
    .map(({ job }) => job);
}

const HEADS = [
  "Company",
  "Role",
  "Status",
  "Sent",
  "Last heard",
  "What’s next",
  "When",
  "Pay",
  "Place",
  "Résumé",
  "Sign-in page",
  "Email or username",
  "Posting",
  "Taken down",
  "Status page",
  "Contact",
  "Notes",
  "Answers you gave",
];

/** Every column, shown or not, one thing in each. */
export function sheetRows(jobs: SheetJob[], clock: string, given: Given[]): string[][] {
  return [
    HEADS,
    ...jobs.map((job) => {
      const next = nextStep(job, clock);
      return [
        job.company,
        job.title,
        statusOf(job),
        job.sentOn,
        job.heardOn ?? "",
        next?.what ?? "",
        next?.when ?? "",
        payOf(job),
        job.place,
        job.outside ? "Sent outside the app" : "Made for this job",
        job.signInUrl,
        job.signInAs,
        job.url,
        job.closed ? "Yes" : "",
        job.statusUrl,
        job.contact,
        job.notes,
        given
          .filter((a) => a.jobId === job.jobId)
          .map((a) => `${a.question} ${a.answer}`)
          .join("\n"),
      ];
    }),
  ];
}

/** "Four answers", or nothing. */
export const answersOf = (n: number): string =>
  n === 0 ? "" : `${capital(count(n))} ${n === 1 ? "answer" : "answers"}`;
