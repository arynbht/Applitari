import { saveListed, type Found } from "@/data/found";
import { askedBefore, noteAsked, notSeenSince, saveStillOpen } from "@/data/list-questions";
import { noted, waitingUntil } from "@/data/looks";
import { everySearch, savedSearches } from "@/data/searches";
import { LISTS, type ListKind } from "@/domain/lists";
import type { ListedPosting, Search } from "@/domain/posting";
import type { ListQuestion, Native } from "@/native/native";
import { namesInLink, readHimalayas } from "./himalayas";

/** A few questions at a look, one after another. What is left over goes first the next time. */
const MOST_QUESTIONS = 6;
const MOST_LOOKED_UP = 6;
const LONGEST_QUESTION = 100;
const HOUR_MS = 60 * 60 * 1000;

/** What the app needs to know about a public list to look at it. */
interface ListReader {
  read: (body: string, now: Date) => ListedPosting[];
  /** The names to ask about one job by, from its link. */
  names: (link: string) => { company: string; job: string } | null;
}

const READERS: Record<ListKind, ListReader> = { himalayas: { read: readHimalayas, names: namesInLink } };

/** The list said something other than an answer. `waitUntil` is there when it asked for a pause. */
class Refused extends Error {
  readonly waitUntil: Date | undefined;
  constructor(message: string, waitUntil?: Date) {
    super(message);
    this.waitUntil = waitUntil;
  }
}

function refusal(list: ListKind, status: number, now: Date): Refused {
  const { name } = LISTS[list];
  return status === 429
    ? new Refused(
        `${name} has had enough questions for now, so Applitari stopped asking. Look again in an hour, or leave it until the morning.`,
        new Date(now.getTime() + HOUR_MS),
      )
    : new Refused(`${name} answered with an error (${status}). It may work later.`);
}

/** The titles worth asking a list of remote jobs for: the first of each search, then the second. */
function titlesToAsk(searches: Search[]): string[] {
  const lists = searches
    .filter((search) => search.remote || search.places.length === 0)
    .map((search) => search.titles.map((title) => title.trim()).filter((t) => t && t.length <= LONGEST_QUESTION));
  const deepest = Math.max(0, ...lists.map((titles) => titles.length));
  const inTurn = Array.from({ length: deepest }, (_, i) => lists.flatMap((titles) => titles[i] ?? [])).flat();
  const same = inTurn.map((title) => title.toLowerCase());
  return inTurn.filter((_, i) => same.indexOf(same[i]!) === i);
}

const anHourBefore = (at: Date) => new Date(at.getTime() - HOUR_MS);

/** Those not asked within the hour, the longest ago first. */
async function questionsFor({ db, now }: Native, list: ListKind): Promise<string[]> {
  const asked = await askedBefore(db, list);
  const last = (title: string) => asked.get(title.toLowerCase()) ?? "";
  const anHourAgo = anHourBefore(now()).toISOString();
  return titlesToAsk(await savedSearches(db))
    .filter((title) => last(title) <= anHourAgo)
    .sort((a, b) => last(a).localeCompare(last(b)))
    .slice(0, MOST_QUESTIONS);
}

export interface ListLook extends Found {
  /** It had something to ask, and whether any answer came. */
  tried: boolean;
  reached: boolean;
  problem: string | null;
}

async function lookAt(native: Native, list: ListKind): Promise<ListLook> {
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
    for (const words of questions) {
      // Written down first, as long enough ago to ask again. One that fails goes behind the others.
      await noteAsked(db, list, words, anHourBefore(now()));
      const { status, body } = await ask({ kind: "search", words, country });
      if (status === 429) throw refusal(list, status, now());
      try {
        if (status !== 200) throw refusal(list, status, now());
        done.added += (await saveListed(native, list, words, READERS[list].read(body, now()))).added;
      } catch (error) {
        await failed(error);
      }
    }
    for (const { id, url } of await notSeenSince(db, list, anHourBefore(from), MOST_LOOKED_UP)) {
      const names = READERS[list].names(url);
      if (!names) continue;
      const { status } = await ask({ kind: "job", ...names });
      const closed = status === 404 || status === 410;
      if (status !== 200 && !closed) throw refusal(list, status, now());
      await saveStillOpen(native, id, !closed);
      done.closed += Number(closed);
    }
  } catch (error) {
    await failed(error);
  }
  return done;
}

/** Looks at each public list in turn. A list that refuses isn't asked again in the same look. */
export async function checkLists(native: Native): Promise<(ListLook & { name: string })[]> {
  const looks = [];
  for (const list of Object.keys(LISTS) as ListKind[]) {
    looks.push({ ...(await lookAt(native, list)), name: LISTS[list].name });
  }
  return looks;
}
