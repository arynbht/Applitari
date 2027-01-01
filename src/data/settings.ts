import { signNotInFont } from "@/domain/font";
import { webAddress } from "@/domain/web-address";
import type { FileKind, Resume } from "@/domain/resume";
import type { Native } from "@/native/native";
import { insert, update, type Db, type Statement } from "./db";
import { forgetBoxes } from "./start";
import { USAJOBS_ACCESS } from "./usajobs";

type Person = Resume["person"];

/** What a new app starts with, as the migrations leave it. */
const AS_NEW: Statement[] = [
  insert("settings", { key: "daily_limit", value: "40" }),
  insert("settings", { key: "never_show", value: "[]" }),
  insert("searches", { id: "first", name: "My first search", position: 1 }),
  insert("person", { id: 1 }),
];

function webLink({ label, url }: Person["links"][number]): Person["links"][number] {
  const typed = url.trim();
  if (!typed) throw new Error(`Give the link called “${label.trim()}” an address, or clear its name.`);
  const address = webAddress(typed);
  if (!address) throw new Error(`“${typed}” isn’t a web address. Write it like github.com/you.`);
  return { label: label.trim() || new URL(address).hostname, url: address };
}

export async function savedPerson(db: Db): Promise<Person> {
  const [row] = await db.all<Omit<Person, "links"> & { links: string }>(
    "select name, headline, email, phone, place, links from person",
  );
  return { ...row!, links: JSON.parse(row!.links) as Person["links"] };
}

/** A yes covers the file as it was going out, so another kind or another paper takes it back. */
export const TAKE_BACK_EVERY_YES: Statement = {
  sql: "update applications set state = 'ready', approved_at = null where state in ('approved', 'filled')",
};

/** A yes covers the details as they were, so new ones take it back from what hasn't gone out. */
function takeBackYesUnlessSame(details: Record<string, string>): Statement {
  const columns = Object.keys(details);
  return {
    sql: `update applications set state = 'ready', approved_at = null
      where state in ('approved', 'filled') and exists (
        select 1 from person where (${columns.join(", ")}) <> (${columns.map(() => "?").join(", ")})
      )`,
    params: Object.values(details),
  };
}

/** Saves what goes on every form. A link with neither name nor address is left out. */
export async function savePerson({ db }: Native, { links, ...person }: Person): Promise<void> {
  const written = links.filter((l) => l.label.trim() || l.url.trim()).map(webLink);
  const trimmed = Object.fromEntries(Object.entries(person).map(([name, value]) => [name, value.trim()]));
  const details = { ...trimmed, links: JSON.stringify(written) };
  await db.batch([
    takeBackYesUnlessSame(details),
    update("person", details, { id: 1 }),
    forgetBoxes("you", ["name", "email", "phone", "place", "links"]),
  ]);
}

export async function saveDailyLimit(db: Db, limit: number): Promise<void> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error("Choose a daily limit from 1 to 200.");
  await db.batch([update("settings", { value: String(limit) }, { key: "daily_limit" })]);
}

const UPLOAD_KIND = "upload_kind";

/** What the extension uploads to a form: a PDF until the person chooses Word. */
export async function uploadKind(db: Db): Promise<FileKind> {
  const [row] = await db.all("select 1 from settings where key = ? and value = ?", [
    UPLOAD_KIND,
    JSON.stringify("docx"),
  ]);
  return row ? "docx" : "pdf";
}

export async function saveUploadKind(db: Db, kind: FileKind): Promise<void> {
  const isOther = kind !== (await uploadKind(db));
  await db.batch([
    {
      sql: "insert into settings (key, value) values (?, ?) on conflict (key) do update set value = excluded.value",
      params: [UPLOAD_KIND, JSON.stringify(kind)],
    },
    ...(isOther ? [TAKE_BACK_EVERY_YES] : []),
  ]);
}

/** Refuses words that the file to upload can't have, while the person can still change them. Word brings its own fonts. */
export async function checkCanGo(db: Db, words: string, where?: string): Promise<void> {
  const sign = signNotInFont(words);
  if (!sign || (await uploadKind(db)) === "docx") return;
  const problem = where
    ? `Your ${where} has “${sign}”, which the résumé font can’t write.`
    : `The résumé font can’t write “${sign}”.`;
  throw new Error(`${problem} Take it out, or choose a Word file under “What it uploads” in Settings.`);
}

/** How much Claude was asked today, out of how much it may be, and the latest questions. */
export async function claudeUse({ db, now }: Native) {
  const [counts] = await db.all<{ limit: number; today: number }>(
    `select cast(value as integer) as "limit",
      (select count(*) from claude_runs where day = ?) as today
    from settings where key = 'daily_limit'`,
    [now().toISOString().slice(0, 10)],
  );
  const last = await db.all<{ id: string; at: string; purpose: string; problem: string | null }>(
    "select id, started_at as at, purpose, problem from claude_runs order by started_at desc, rowid desc limit 10",
  );
  return { ...counts!, last };
}

/** What the extension shows to be let in. The installed app makes it when it starts. */
export async function extensionKey(db: Db): Promise<string | null> {
  const [row] = await db.all<{ value: string }>("select value from settings where key = 'bridge_key'");
  return row ? (JSON.parse(row.value) as string) : null;
}

async function tableNames(db: Db): Promise<string[]> {
  const tables = await db.all<{ name: string }>(
    "select name from sqlite_schema where type = 'table' and name not like 'sqlite^_%' escape '^'",
  );
  return tables.map((t) => t.name);
}

/** As good as passwords, so they stay out of the export. */
const KEYS = `'bridge_key', '${USAJOBS_ACCESS}'`;

/** Every table and its rows, without the keys. */
export async function exportAll(db: Db): Promise<Record<string, unknown[]>> {
  const tables = await Promise.all(
    (await tableNames(db)).map(async (name) => {
      const kept = name === "settings" ? ` where key not in (${KEYS})` : "";
      return [name, await db.all(`select * from "${name}"${kept}`)] as const;
    }),
  );
  return Object.fromEntries(tables);
}

/** Empties every table and leaves the app as new, all of it or none of it. */
export async function eraseAll(db: Db): Promise<void> {
  const tables = await tableNames(db);
  await db.batch([
    { sql: "pragma defer_foreign_keys = on" },
    // Triggers hold an approved application's résumé and answers for as long as it is there.
    { sql: "delete from applications" },
    ...tables.map((name) => ({ sql: `delete from "${name}"` })),
    ...AS_NEW,
  ]);
}

/** Deleted words stay in the file and its write-ahead log until both are rewritten. */
export async function clearDeleted(db: Db): Promise<void> {
  await db.all("vacuum");
  // A checkpoint that couldn't finish answers instead of failing.
  const [checkpoint] = await db.all<{ busy: number }>("pragma wal_checkpoint(truncate)");
  if (checkpoint!.busy) throw new Error("Something else is reading the app’s file.");
}
