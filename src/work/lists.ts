import { saveListed, type Found } from "@/data/found";
import { askedBefore, noteAsked, notSeenSince, saveStillOpen } from "@/data/list-questions";
import { noted, waitingUntil } from "@/data/looks";
import { everySearch, savedSearches } from "@/data/searches";
import { usajobsAccess, type UsajobsAccess } from "@/data/usajobs";
import { orThisComputers } from "@/domain/country";
import { LISTS, remoteOnly, type ListKind } from "@/domain/lists";
import type { ListedPosting, Search } from "@/domain/posting";
import type { ListQuestion, Native } from "@/native/native";
import { namesInLink, readHimalayas } from "./himalayas";
import { numberInLink, readPlatsbanken, titleAndPlaces } from "./platsbanken";
import { readUsajobs } from "./usajobs";

/** A few questions at a look, one after another. What is left over goes first the next time. */
const MOST_QUESTIONS = 6;
const MOST_LOOKED_UP = 6;
const LONGEST_QUESTION = 100;
const HOUR_MS = 60 * 60 * 1000;

/** One job title to ask a list for, as one search wants it. */
interface Wanted {
  title: string;
  /** Remote jobs alone, or only the others. Without it, every job the list has. */
  remote?: boolean;
  /** The places the searches name. */
  near: string[];
  /** One of the searches names no place, so the job can be in any. */
  anywhere?: boolean;
}

/** What the app needs to know about a public list to look at it. */
interface ListReader {
  /** What a search would ask it, for each of the search's titles. */
  wants: (search: Search) => Omit<Wanted, "title">[];
  read: (body: string, now: Date, wanted: Wanted) => ListedPosting[];
  /** The words to ask it for, when they are more than the title. */
  words?: (wanted: Wanted) => string;
  /** The names to ask about one job by, from its link. Without it, a job closes on the day the list gave. */
  names?: (link: string) => { company: string; job: string } | null;
}

const READERS: Record<ListKind, ListReader> = {
  himalayas: {
    // It has remote jobs alone.
    wants: ({ remote, places }) => (remote || places.length === 0 ? [{ near: [] }] : []),
    read: readHimalayas,
    names: namesInLink,
  },
  usajobs: {
    wants: ({ remote, places }) => [
      ...(remote || places.length === 0 ? [{ remote: true, near: [] }] : []),
      ...(!remote || places.length > 0 ? [{ remote: false, near: places }] : []),
    ],
    read: (body, now, { remote = false, near }) => readUsajobs(body, now, { remote, near }),
  },
  platsbanken: {
    wants: ({ remote, places }) => [
      ...(places.length > 0 || !remote ? [{ near: places, anywhere: places.length === 0 }] : []),
      ...(remote ? [{ remote: true, near: [] }] : []),
    ],
    read: readPlatsbanken,
    words: ({ title, near, remote, anywhere }) => (remote || anywhere ? title : titleAndPlaces(title, near)),
    names: numberInLink,
  },
};

const questionOf = ({ title, remote }: Wanted): string => (remote ? remoteOnly(title) : title);

/** The list said something other than an answer. `waitUntil` is there when it asked for a pause. */
class Refused extends Error {
  constructor(
    message: string,
    /** Every other question would be refused the same way. */
    readonly stops = false,
    readonly waitUntil?: Date,
  ) {
    super(message);
  }
}

function refusal(list: ListKind, status: number, now: Date): Refused | null {
  const { name, needsKey } = LISTS[list];
  if (status === 200) return null;
  if (needsKey && (status === 401 || status === 403)) {
    return new Refused(`${name} didn’t take your key. Check it in Settings.`, true);
  }
  if (status !== 429) return new Refused(`${name} answered with an error (${status}). It may work later.`);
  return new Refused(
    `${name} has had enough questions for now, so Applitari stopped asking. Look again in an hour, or leave it until the morning.`,
    true,
    new Date(now.getTime() + HOUR_MS),
  );
}

/** What is worth asking a list: the first title of each search, then the second. */
function wantedFrom(list: ListKind, searches: Search[]): Wanted[] {
  const each = searches.flatMap((search) =>
    READERS[list].wants(search).map((wants) =>
      search.titles
        .map((title) => title.trim())
        .filter((title) => title && title.length <= LONGEST_QUESTION)
        .map((title): Wanted => ({ title, ...wants })),
    ),
  );
  const deepest = Math.max(0, ...each.map((titles) => titles.length));
  const inTurn = Array.from({ length: deepest }, (_, i) => each.flatMap((titles) => titles[i] ?? [])).flat();
  const once = new Map<string, Wanted>();
  for (const wanted of inTurn) {
    const key = questionOf(wanted).toLowerCase();
    const same = once.get(key);
    const both = same && {
      near: [...new Set([...same.near, ...wanted.near])],
      anywhere: same.anywhere || wanted.anywhere,
    };
    once.set(key, same ? { ...same, ...both } : wanted);
  }
  return [...once.values()];
}

const anHourBefore = (at: Date) => new Date(at.getTime() - HOUR_MS);

/** Those not asked within the hour, the longest ago first. */
async function questionsFor({ db, now }: Native, list: ListKind): Promise<Wanted[]> {
  const asked = await askedBefore(db, list);
  const last = (wanted: Wanted) => asked.get(questionOf(wanted).toLowerCase()) ?? "";
  const anHourAgo = anHourBefore(now()).toISOString();
  return wantedFrom(list, await savedSearches(db))
    .filter((wanted) => last(wanted) <= anHourAgo)
    .sort((a, b) => last(a).localeCompare(last(b)))
    .slice(0, MOST_QUESTIONS);
}

export interface ListLook extends Found {
  /** It had something to ask, and whether any answer came. */
  tried: boolean;
  reached: boolean;
  problem: string | null;
}

/** Open jobs the list didn't name again, and how to ask about each, where the list takes such a question. */
async function unnamedSince({ db }: Native, list: ListKind, since: Date) {
  const { names: namesOf } = READERS[list];
  if (!namesOf) return [];
  const jobs = await notSeenSince(db, list, since, MOST_LOOKED_UP);
  return jobs.flatMap(({ id, url }) => {
    const names = namesOf(url);
    return names ? [{ id, names }] : [];
  });
}

async function lookAt(native: Native, list: ListKind, access?: UsajobsAccess): Promise<ListLook> {
  const { db, now } = native;
  const done: ListLook = { added: 0, closed: 0, tried: false, reached: false, problem: null };
  if (await waitingUntil(native, list)) return done;
  const from = now();
  const questions = await questionsFor(native, list);
  const { country } = await everySearch(db);

  const ask = async (question: ListQuestion) => {
    done.tried = true;
    const said = await native.readList(list, question);
    done.reached = true;
    return said;
  };

  const failed = async (error: unknown) => {
    done.problem = error instanceof Error ? error.message : String(error);
    const waitUntil = error instanceof Refused ? error.waitUntil : undefined;
    await db.batch(await noted(native, { source: list, asked: [], problem: done.problem, waitUntil }));
  };

  try {
    for (const wanted of questions) {
      const question = questionOf(wanted);
      // Written down first, as long enough ago to ask again. One that fails goes behind the others.
      await noteAsked(db, list, question, anHourBefore(now()));
      const { title, remote } = wanted;
      const words = READERS[list].words?.(wanted) ?? title;
      const { status, body } = await ask({ kind: "search", words, country, remote, access });
      const refused = refusal(list, status, now());
      if (refused?.stops) throw refused;
      try {
        if (refused) throw refused;
        done.added += (await saveListed(native, list, question, READERS[list].read(body, now(), wanted))).added;
      } catch (error) {
        await failed(error);
      }
    }
    for (const { id, names } of await unnamedSince(native, list, anHourBefore(from))) {
      const { status } = await ask({ kind: "job", ...names });
      const closed = status === 404 || status === 410;
      const refused = closed ? null : refusal(list, status, now());
      if (refused) throw refused;
      await saveStillOpen(native, id, !closed);
      done.closed += Number(closed);
    }
  } catch (error) {
    await failed(error);
  }
  return done;
}

/**
 * Looks at each public list in turn, leaving out one whose key the person hasn't given and one of
 * another country. A list that refuses isn't asked again in the same look.
 */
export async function checkLists(native: Native): Promise<(ListLook & { name: string })[]> {
  const looks = [];
  const access = (await usajobsAccess(native.db)) ?? undefined;
  const country = orThisComputers((await everySearch(native.db)).country);
  for (const list of Object.keys(LISTS) as ListKind[]) {
    const { name, needsKey, onlyIn } = LISTS[list];
    if ((needsKey && !access) || (onlyIn && onlyIn !== country)) continue;
    looks.push({ ...(await lookAt(native, list, needsKey ? access : undefined)), name });
  }
  return looks;
}
