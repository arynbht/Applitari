import type { Native } from "@/native/native";
import { insert, newId, update } from "./db";

/** Says where a number in a fact comes from. */
export function explainNumber({ db }: Native, factId: string, number: string, source: string): Promise<void> {
  return db.batch([insert("number_sources", { fact_id: factId, number, source: source.trim() })]);
}

/** Adds a link that shows a fact is true. A link that doesn't open is refused. */
export async function addLink({ db, now, look }: Native, factId: string, url: string, label: string): Promise<void> {
  const address = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
  const seen = await look(address);
  if (!seen.opens) throw new Error("That link doesn’t open without signing in. Check it, or use another one.");
  await db.batch([
    insert("proofs", {
      id: newId(),
      fact_id: factId,
      kind: "link",
      label: label.trim() || seen.title || new URL(address).hostname,
      url: address,
      opens: 1,
      created_at: now().toISOString(),
    }),
  ]);
}

/** Someone who would confirm it if an employer asked. */
export function addPerson({ db, now }: Native, factId: string, who: string): Promise<void> {
  return db.batch([
    insert("proofs", {
      id: newId(),
      fact_id: factId,
      kind: "person",
      label: who.trim(),
      created_at: now().toISOString(),
    }),
  ]);
}

/** Changes the words of a fact. The database takes back any approval that leaned on the old ones. */
export function reword({ db }: Native, factId: string, text: string): Promise<void> {
  return db.batch([update("facts", { text: text.trim() }, { id: factId })]);
}
