import { localDay } from "@/domain/dates";
import type { ListKind } from "@/domain/lists";
import type { Native } from "@/native/native";
import { insert, update, type Db, type Statement } from "./db";

/** The companies followed, or a public list. */
export type LookSource = "boards" | ListKind;

type Outcome =
  | "new"
  /** It fits none of the searches. */
  | "no_fit"
  /** The same job was already found somewhere else. */
  | "same"
  /** It was found on an earlier day. */
  | "seen"
  /** The company is one never to show. */
  | "never";

/** One posting that was looked at, and what became of it. */
export interface Looked {
  /** The source's own id for it. */
  key: string;
  company: string;
  title: string;
  place: string;
  url: string;
  outcome: Outcome;
  jobId: string | null;
}

interface Asked {
  source: LookSource;
  /** The companies looked at, or the job titles asked for. */
  asked: string[];
  problem?: string;
  waitUntil?: Date;
}

/**
 * Notes a look and every posting in it. Looking again on the same day adds to it: what was new
 * this morning is still new this afternoon.
 */
export async function noted({ db, now }: Native, look: Asked, postings: Looked[] = []): Promise<Statement[]> {
  const day = localDay(now());
  const { source } = look;
  const [before] = await db.all<{ asked: string }>("select asked from looks where day = ? and source = ?", [
    day,
    source,
  ]);
  const asked = [...new Set([...(before ? (JSON.parse(before.asked) as string[]) : []), ...look.asked])];
  const row = {
    at: now().toISOString(),
    asked: JSON.stringify(asked),
    problem: look.problem ?? null,
    wait_until: look.waitUntil?.toISOString() ?? null,
  };
  return [
    before ? update("looks", row, { day, source }) : insert("looks", { day, source, ...row }),
    ...postings.map(({ jobId, ...posting }) => {
      const kept = insert("looked_at", { day, source, ...posting, job_id: jobId });
      return {
        ...kept,
        sql: `${kept.sql} on conflict (day, source, key) do update
          set outcome = excluded.outcome, job_id = excluded.job_id where looked_at.outcome <> 'new'`,
      };
    }),
  ];
}

/** Until when a list asked to be left alone, if that is still ahead. */
export async function waitingUntil({ db, now }: Native, source: LookSource): Promise<Date | null> {
  const [row] = await db.all<{ until: string | null }>("select max(wait_until) as until from looks where source = ?", [
    source,
  ]);
  const until = row?.until ? new Date(row.until) : null;
  return until && until > now() ? until : null;
}

/** Why a posting that was looked at isn't shown. */
export type LeftOutWhy = Exclude<Outcome, "new"> | "closed";

export interface LookedAt extends Omit<Looked, "outcome" | "key"> {
  source: LookSource;
  /** Nothing for one that is shown. */
  why: LeftOutWhy | null;
}

export interface DaysLook {
  day: string;
  /** The day before this one that was looked at, if any. */
  before: string | null;
  sources: {
    source: LookSource;
    at: string;
    asked: string[];
    /** How many of the companies looked at aren't followed any more. They aren't in `asked`. */
    unfollowed: number;
    problem: string | null;
  }[];
  /** Every posting once. Those with no `why` are the new jobs. */
  postings: LookedAt[];
}

/** The latest day's look, as it stands now: a new job that was skipped since counts as left out. */
export async function latestLook(db: Db): Promise<DaysLook | null> {
  const days = await db.all<{ day: string }>("select distinct day from looks order by day desc limit 2");
  const [latest, before] = days;
  if (!latest) return null;
  const sources = await db.all<{ source: LookSource; at: string; asked: string; problem: string | null }>(
    "select source, at, asked, problem from looks where day = ? order by source <> 'boards', source",
    [latest.day],
  );
  const postings = await db.all<LookedAt>(
    `select l.source, l.company, l.title, l.place, l.url, l.job_id as jobId,
      case
        when l.outcome <> 'new' then l.outcome
        when j.id is null or j.closed_at is not null then 'closed'
        when j.skipped_at is not null then 'seen'
      end as why
    from looked_at l left join jobs j on j.id = l.job_id
    where l.day = ? order by l.company, l.title, l.key`,
    [latest.day],
  );
  const boards = await db.all<{ company: string }>("select company from boards where unfollowed_at is null");
  const followed = new Set(boards.map((board) => board.company));
  const askedOf = ({ source, asked }: (typeof sources)[number]) => {
    const all = JSON.parse(asked) as string[];
    const still = source === "boards" ? all.filter((company) => followed.has(company)) : all;
    return { asked: still, unfollowed: all.length - still.length };
  };
  return {
    day: latest.day,
    before: before?.day ?? null,
    sources: sources.map((s) => ({ ...s, ...askedOf(s) })),
    postings,
  };
}
