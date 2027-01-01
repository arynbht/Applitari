import { currencyOf, personCountry } from "@/domain/country";
import { isSearchedFor, roleKey } from "@/domain/roles";
import type { Native } from "@/native/native";
import { insert, newId, update, type Db } from "./db";
import { savedSearches, saveSearch } from "./searches";
import type { Ask } from "./today";

export interface RoleAsk {
  text: string;
  /** What to learn for it, or empty. */
  skill: string;
  factId: string | null;
}

export interface NewRole {
  name: string;
  titles: string[];
  asks: RoleAsk[];
}

export interface OtherRole {
  id: string;
  name: string;
  titles: string[];
  asks: Ask[];
}

/** The kinds of work put forward, each with what such jobs ask for and how that stands today. */
export async function otherRoles(db: Db): Promise<OtherRole[]> {
  const roles = await db.all<{ id: string; name: string; titles: string }>(
    "select id, name, titles from other_roles where dismissed_at is null order by rowid",
  );
  const asks = await db.all<Ask>(
    `select k.role_id || '-' || k.position as id, k.role_id as jobId, k.text, '' as quote, k.skill, 1 as must,
      s.fact_id as factId, f.text as fact, s.open_number as openNumber,
      case
        when s.fact_id is null then 'gap'
        when s.has_proof and s.open_number is null then 'proven'
        else 'word'
      end as standing
    from other_role_asks k left join fact_standing s on s.fact_id = k.fact_id left join facts f on f.id = s.fact_id
    order by k.position`,
  );
  return roles.map((role) => ({
    ...role,
    titles: JSON.parse(role.titles) as string[],
    asks: asks.filter((ask) => ask.jobId === role.id),
  }));
}

/** What not to name: work they search for already, and every kind put forward or dismissed before. */
export async function rolesKnown(db: Db) {
  const searches = await savedSearches(db);
  const named = await db.all<{ key: string; name: string }>("select key, name from other_roles order by rowid");
  const keys = new Set(named.map((role) => role.key));
  return {
    searched: [...new Set(searches.flatMap((search) => search.titles))],
    named: named.map((role) => role.name),
    isKnown: (name: string) => keys.has(roleKey(name)) || isSearchedFor(name, searches),
  };
}

export function saveRoles({ db, now }: Pick<Native, "db" | "now">, roles: NewRole[]): Promise<void> {
  const at = now().toISOString();
  return db.batch(
    roles.flatMap(({ name, titles, asks }) => {
      const id = newId();
      return [
        insert("other_roles", { id, key: roleKey(name), name, titles: JSON.stringify(titles), created_at: at }),
        ...asks.map(({ text, skill, factId }, i) =>
          insert("other_role_asks", { role_id: id, position: i + 1, text, skill, fact_id: factId }),
        ),
      ];
    }),
  );
}

/** It stays by its name only, so that it is never put forward again. */
export const dismissRole = ({ db, now }: Native, id: string): Promise<void> =>
  db.batch([
    update("other_roles", { dismissed_at: now().toISOString() }, { id }),
    { sql: "delete from other_role_asks where role_id = ?", params: [id] },
  ]);

/** Looks for it from now on, in the same places and for the same pay as the person's first search. */
export async function searchForRole(native: Native, id: string): Promise<void> {
  const role = (await otherRoles(native.db)).find((one) => one.id === id);
  if (!role) return;
  const [first] = await savedSearches(native.db);
  await saveSearch(native, {
    id: null,
    name: role.name,
    titles: role.titles,
    places: first?.places ?? [],
    remote: first?.remote ?? false,
    minPay: first?.minPay ?? null,
    payCurrency: first?.payCurrency ?? currencyOf(personCountry()) ?? "USD",
  });
  await native.db.batch([{ sql: "delete from other_roles where id = ?", params: [id] }]);
}
