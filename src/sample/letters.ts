import { insert, type Db } from "@/data/db";
import { letterAround } from "@/domain/letter";
import { JOBS, PERSON } from "./data";

/** The sample's one cover letter: each paragraph, and the facts it leans on. All of it is made up. */
export const PALMETTO = [
  {
    text: "At Tallis & Rowe I built the stock app that shop staff use on their phones. It keeps working with no signal, which is where people often are when they want to know about a bus.",
    facts: ["stock"],
  },
  {
    text: "I also wrote a browser add-on that reads a page aloud in the order that makes sense, and tested it with people who can’t see the screen. Some of your riders use a screen reader too, so I would start by listening to your app with one.",
    facts: ["aloud"],
  },
];

export async function fillLetters(db: Db): Promise<void> {
  const letters = JOBS.filter((job) => job.id === "palmetto").map((job) =>
    insert("letters", {
      job_id: job.id,
      text: letterAround(
        job,
        PERSON.name,
        PALMETTO.map((p) => p.text),
      ),
      fact_ids: JSON.stringify(PALMETTO.flatMap((p) => p.facts)),
      drafted: 1,
    }),
  );
  await db.batch(letters);
}
