import { currencyOf, orThisComputers, paperAt, personCountry } from "@/domain/country";
import { remoteOnly } from "@/domain/lists";
import type { Search } from "@/domain/posting";
import { isAvoided, onlyNamed } from "@/domain/rules";
import type { Native } from "@/native/native";
import { skipped } from "./applications";
import { newId, update, type Db, type Param, type Statement } from "./db";
import { savedPerson, TAKE_BACK_EVERY_YES } from "./settings";
import { forgetBoxes } from "./start";

const NEVER_SHOW = "never_show";
const COUNTRY = "country";
const LONGEST_NAME = 60;

type Row = Omit<Search, "titles" | "places" | "remote"> & { titles: string; places: string; remote: number };

export async function savedSearches(db: Db): Promise<Search[]> {
  const rows = await db.all<Row>(
    "select id, name, titles, places, remote, min_pay as minPay, pay_currency as payCurrency from searches order by position, id",
  );
  return rows.map((row) => ({
    ...row,
    titles: JSON.parse(row.titles) as string[],
    places: JSON.parse(row.places) as string[],
    remote: row.remote === 1,
  }));
}

function addedLast(row: Record<string, Param>): Statement {
  const columns = Object.keys(row);
  return {
    sql: `insert into searches (${columns.join(", ")}, position)
      select ${columns.map(() => "?").join(", ")}, coalesce(max(position), 0) + 1 from searches`,
    params: Object.values(row),
  };
}

type Written = Omit<Search, "id" | "payCurrency"> & {
  id: string | null;
  /** The currency of the person's country when it isn't here. */
  payCurrency?: string;
};

/** Saves a new search, or an old one's changes. Its titles are asked for again at the next look. */
export async function saveSearch({ db }: Native, search: Written): Promise<string> {
  const name = search.name.trim();
  if (!name) throw new Error("Give the search a name, such as “Backend jobs near home”.");
  if (name.length > LONGEST_NAME) throw new Error(`Keep the name to ${LONGEST_NAME} letters.`);
  if (search.minPay !== null && search.minPay <= 0) throw new Error("Leave the least pay empty for any pay.");
  const id = search.id ?? newId();
  const row = {
    name,
    titles: JSON.stringify(search.titles),
    places: JSON.stringify(search.places),
    remote: search.remote,
    min_pay: search.minPay,
    pay_currency: search.payCurrency ?? currencyOf(personCountry()) ?? "USD",
  };
  // The first start's form is about the first search.
  const isFirst = id === ((await savedSearches(db))[0]?.id ?? id);
  await db.batch([
    search.id === null ? addedLast({ id, ...row }) : update("searches", row, { id }),
    ...(isFirst ? [forgetBoxes("work", ["titles", "where", "places", "minPay"])] : []),
    ...search.titles.map((title) => ({
      sql: "delete from list_questions where question in (?, ?)",
      params: [title.toLowerCase(), remoteOnly(title.toLowerCase())],
    })),
  ]);
  return id;
}

/** Removes a search. The jobs it found stay. The last one can only be changed. */
export async function removeSearch({ db }: Native, id: string): Promise<void> {
  const others = await db.all("select 1 from searches where id <> ? limit 1", [id]);
  if (others.length === 0)
    throw new Error("This is your only search, so nothing new would be found. Change it instead.");
  await db.batch([{ sql: "delete from searches where id = ?", params: [id] }]);
}

/** What holds for every search. */
export interface EverySearch {
  /** Companies never to show. One in quotes is that exact name. */
  neverShow: string[];
  /** The two-letter code of the country the person works from, or empty. */
  country: string;
}

export async function everySearch(db: Db): Promise<EverySearch> {
  const rows = await db.all<{ key: string; value: string }>("select key, value from settings where key in (?, ?)", [
    NEVER_SHOW,
    COUNTRY,
  ]);
  const said = new Map(rows.map(({ key, value }) => [key, JSON.parse(value) as unknown]));
  return { neverShow: (said.get(NEVER_SHOW) ?? []) as string[], country: (said.get(COUNTRY) ?? "") as string };
}

const setting = (key: string, value: unknown): Statement => ({
  sql: "insert into settings (key, value) values (?, ?) on conflict (key) do update set value = excluded.value",
  params: [key, JSON.stringify(value)],
});

/**
 * Skips what is open at companies new to the list, which also takes back a yes that hasn't gone out. A job
 * the person brought back from a company that was on it already stays.
 */
async function skipCompanies({ db, now }: Native, before: string[], neverShow: string[]): Promise<Statement[]> {
  const open = await db.all<{ id: string; company: string }>(
    `select j.id, j.company from jobs j left join applications a on a.job_id = j.id
    where j.closed_at is null and j.skipped_at is null and a.sent_at is null`,
  );
  return open
    .filter((job) => isAvoided(job.company, neverShow) && !isAvoided(job.company, before))
    .flatMap((job) => skipped(job.id, now(), { by: "never_show", why: "" }));
}

/** Brings back what was skipped only because its company was never to be shown, and now may be. */
async function bringBackCompanies(db: Db, neverShow: string[]): Promise<Statement[]> {
  const hidden = await db.all<{ id: string; company: string }>(
    "select id, company from jobs where skipped_at is not null and skipped_by = 'never_show'",
  );
  return hidden
    .filter((job) => !isAvoided(job.company, neverShow))
    .map((job) => update("jobs", { skipped_at: null, skipped_by: null }, { id: job.id }));
}

const changeNeverShow = async (native: Native, before: string[], neverShow: string[]): Promise<Statement[]> => [
  setting(NEVER_SHOW, neverShow),
  forgetBoxes("work", ["neverShow"]),
  ...(await bringBackCompanies(native.db, neverShow)),
  ...(await skipCompanies(native, before, neverShow)),
];

/** Another country has other remote jobs to ask for, and may print on other paper than a yes was for. */
async function changeCountry(db: Db, before: string, country: string): Promise<Statement[]> {
  if (country === before) return [];
  const { place } = await savedPerson(db);
  const paperIn = (code: string) => paperAt(place, orThisComputers(code));
  return [
    setting(COUNTRY, country),
    { sql: "delete from list_questions" },
    forgetBoxes("you", ["country"]),
    ...(paperIn(country) === paperIn(before) ? [] : [TAKE_BACK_EVERY_YES]),
  ];
}

export async function saveEverySearch(native: Native, { neverShow, country }: EverySearch): Promise<void> {
  const before = await everySearch(native.db);
  await native.db.batch([
    ...(await changeNeverShow(native, before.neverShow, neverShow)),
    ...(await changeCountry(native.db, before.country, country)),
  ]);
}

/** Says where the person is, which decides how days and money are written and which remote jobs are asked for. */
export async function saveCountry({ db }: Native, country: string): Promise<void> {
  await db.batch(await changeCountry(db, (await everySearch(db)).country, country));
}

/** Never shows this company again, in any search. Others with the name inside theirs still show. */
export async function hideCompany(native: Native, company: string): Promise<void> {
  const name = onlyNamed(company);
  const others = (await everySearch(native.db)).neverShow.filter((c) => c !== name);
  // Hidden once more, it also takes a job the person had brought back.
  await native.db.batch(await changeNeverShow(native, others, [...others, name]));
}
