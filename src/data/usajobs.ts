import type { Native } from "@/native/native";
import type { Db } from "./db";

/** What USAJOBS lets a question in with: the key it sent, and the email it was asked for with. */
export interface UsajobsAccess {
  email: string;
  key: string;
}

/** A secret, kept beside the extension's key and left out of the export like it. */
export const USAJOBS_ACCESS = "usajobs_access";

const SHORTEST_KEY = 8;
const LONGEST_KEY = 200;

export async function usajobsAccess(db: Db): Promise<UsajobsAccess | null> {
  const [row] = await db.all<{ value: string }>("select value from settings where key = ?", [USAJOBS_ACCESS]);
  return row ? (JSON.parse(row.value) as UsajobsAccess) : null;
}

/** Keeps the key. The jobs are asked for again at the next look, whatever it said to an older one. */
export async function saveUsajobsAccess({ db }: Native, typed: UsajobsAccess): Promise<void> {
  const [email, key] = [typed.email.trim(), typed.key.trim()];
  if (!/^[!-~]+@[!-~]+$/.test(email)) throw new Error("Write the email address you asked for the key with.");
  if (!/^[!-~]+$/.test(key) || key.length < SHORTEST_KEY || key.length > LONGEST_KEY) {
    throw new Error("That isn’t a whole key. Copy it again from the email USAJOBS sent.");
  }
  await db.batch([
    {
      sql: "insert into settings (key, value) values (?, ?) on conflict (key) do update set value = excluded.value",
      params: [USAJOBS_ACCESS, JSON.stringify({ email, key })],
    },
    { sql: "delete from list_questions where list = 'usajobs'" },
    { sql: "update looks set wait_until = null where source = 'usajobs'" },
  ]);
}

/** Stops asking USAJOBS. The jobs it already gave stay. */
export const forgetUsajobsAccess = ({ db }: Native): Promise<void> =>
  db.batch([{ sql: "delete from settings where key = ?", params: [USAJOBS_ACCESS] }]);
