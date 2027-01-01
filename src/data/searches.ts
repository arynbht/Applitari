import { currencyOf, personCountry } from "@/domain/country";
import { remoteOnly } from "@/domain/lists";
import type { Search } from "@/domain/posting";
import { isAvoided, onlyNamed } from "@/domain/rules";
import type { Native } from "@/native/native";
import { skipped } from "./applications";
import { newId, update, type Db, type Param, type Statement } from "./db";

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
  await db.batch([
    search.id === null ? addedLast({ id, ...row }) : update("searches", row, { id }),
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

/** Skips what is open at these companies, which also takes back a yes that hasn't gone out. */
async function skipCompanies({ db, now }: Native, neverShow: string[]): Promise<Statement[]> {
  const open = await db.all<{ id: string; company: string }>(
    `select j.id, j.company from jobs j left join applications a on a.job_id = j.id
    where j.closed_at is null and j.skipped_at is null and a.sent_at is null`,
  );
  return open
    .filter((job) => isAvoided(job.company, neverShow))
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

export async function saveEverySearch(native: Native, { neverShow, country }: EverySearch): Promise<void> {
  const before = await everySearch(native.db);
  await native.db.batch([
    setting(NEVER_SHOW, neverShow),
    setting(COUNTRY, country),
    ...(country === before.country ? [] : [{ sql: "delete from list_questions" }]),
    ...(await bringBackCompanies(native.db, neverShow)),
    ...(await skipCompanies(native, neverShow)),
  ]);
}

/** Says where the person is, which decides how days and money are written and which remote jobs are asked for. */
export async function saveCountry(native: Native, country: string): Promise<void> {
  await saveEverySearch(native, { ...(await everySearch(native.db)), country });
}

/** Never shows this company again, in any search. Others with the name inside theirs still show. */
export async function hideCompany(native: Native, company: string): Promise<void> {
  const every = await everySearch(native.db);
  const name = onlyNamed(company);
  await saveEverySearch(native, { ...every, neverShow: [...every.neverShow.filter((c) => c !== name), name] });
}
