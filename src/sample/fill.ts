import { insert, update, type Db, type Statement } from "@/data/db";
import { chooseFacts } from "@/domain/compose";
import { questionKey } from "@/domain/questions";
import type { Question } from "@/native/native";
import {
  FILLED,
  FOLLOW_UPS,
  GUIDES,
  JOBS,
  PERSON,
  PLACES,
  SAVED_ANSWERS,
  SENT_JOBS,
  WORDED,
  type SampleJob,
  type SentSample,
} from "./data";

export type ProofKind = "link" | "file" | "person";

/** The sample stays on its own Wednesday morning, so it always looks the same. */
export const SAMPLE_NOW = "2026-12-09T14:10:00Z";
const at = "2026-12-09T11:00:00Z";

function person(): Statement[] {
  const { links, ...rest } = PERSON;
  return [
    update("person", { ...rest, links: JSON.stringify(links) }, { id: 1 }),
    ...PLACES.flatMap(({ facts, ...place }) => [
      insert("places", { ...place, created_at: at }),
      ...facts.flatMap((f) => [
        insert("facts", { id: f.id, place_id: place.id, text: f.text, created_at: at }),
        ...f.skills.map((skill) => insert("fact_skills", { fact_id: f.id, skill })),
        ...(f.proof
          ? [
              insert("proofs", {
                id: `${f.id}-proof`,
                fact_id: f.id,
                kind: f.proof[0],
                label: f.proof[1],
                url: f.proof[2],
                opens: 1,
                created_at: at,
              }),
            ]
          : []),
      ]),
    ]),
    ...SAVED_ANSWERS.map(([key, question, answer]) =>
      insert("saved_answers", { key, question, answer, updated_at: at }),
    ),
  ];
}

const PLACES_WITH_DATES = PLACES.map((place) => ({
  ...place,
  facts: place.facts.map((fact) => ({ ...fact, createdAt: at })),
}));

function jobs(some: SampleJob[]): Statement[] {
  return some.flatMap((job) => {
    const posting = [
      `${job.title} at ${job.company}`,
      job.intro,
      "What we ask for:",
      ...job.asks.map(([quote]) => `${quote}.`),
    ].join("\n");
    const chosen = chooseFacts(PLACES_WITH_DATES, new Set(job.asks.flatMap(([, , fact]) => fact ?? [])));
    const resume = `${job.id}-resume`;
    return [
      insert("jobs", {
        id: job.id,
        source_id: job.id,
        url: `https://jobs.example/${job.id}`,
        company: job.company,
        title: job.title,
        place: job.place,
        pay_min: job.pay?.[0],
        pay_max: job.pay?.[1],
        posting,
        found_at: at,
        read_at: at,
      }),
      ...job.asks.flatMap(([quote, text, fact, skill], i) => [
        insert("asks", { id: `${job.id}-${i}`, job_id: job.id, position: i + 1, text, quote, skill }),
        ...(fact ? [insert("matches", { ask_id: `${job.id}-${i}`, fact_id: fact, chosen_by: "claude" })] : []),
      ]),
      insert("resumes", { id: resume, job_id: job.id, created_at: at }),
      ...chosen.map((fact, i) =>
        insert("resume_lines", {
          id: `${resume}-${fact}`,
          resume_id: resume,
          fact_id: fact,
          position: i + 1,
          text: PLACES.flatMap((p) => p.facts).find((f) => f.id === fact)?.text ?? "",
        }),
      ),
      insert("applications", { job_id: job.id, resume_id: resume }),
      ...SAVED_ANSWERS.map(([key, question, answer]) =>
        insert("application_answers", { job_id: job.id, key, question, answer }),
      ),
      ...(job.extra
        ? [
            insert("application_answers", {
              job_id: job.id,
              key: questionKey(job.extra[0]),
              question: job.extra[0],
              answer: job.extra[1],
              fact_ids: JSON.stringify(job.extra[2]),
              drafted: 1,
            }),
          ]
        : []),
    ];
  });
}

function guides(): Statement[] {
  return GUIDES.flatMap(({ skill, project, resources, steps, cards }) => [
    ...resources.map(([kind, title, author, url, isbn, free], i) =>
      insert("resources", { id: `${skill}-${i}`, skill, kind, title, author, url, isbn, free, checked_at: at }),
    ),
    insert("guides", { skill, project, created_at: at }),
    ...steps.map(([week, kind, text, resource, done], i) =>
      insert("guide_steps", {
        id: `${skill}-step-${i}`,
        skill,
        week,
        position: i + 1,
        kind,
        text,
        resource_id: resource === null ? null : `${skill}-${resource}`,
        done_at: done ? at : null,
      }),
    ),
    ...cards.map(([question, answer], i) =>
      insert("review_cards", { id: `${skill}-card-${i}`, skill, question, answer, due_on: at.slice(0, 10) }),
    ),
  ]);
}

export async function fillSample(db: Db): Promise<void> {
  await db.batch([...person(), ...jobs(JOBS), ...guides()]);
}

const onDay = (day: string) => `${day}T15:00:00Z`;

/** The app's history is written by the database with the real time. The sample's has its own. */
const inHistory = (job_id: string, what: string, day: string) =>
  update("application_events", { at: onDay(day) }, { job_id, what });

function interviews({ job, interviews = [], said, toAsk = [] }: SentSample): Statement[] {
  const question = { job_id: job.id, created_at: at };
  if (interviews.length === 0) return [];
  return [
    ...interviews.flatMap(({ asked = [], ...time }, i) => [
      insert("interviews", { id: `${job.id}-interview-${i}`, job_id: job.id, ...time, created_at: at }),
      ...asked.map((words, n) =>
        insert("interview_questions", {
          ...question,
          id: `${job.id}-asked-${i}-${n}`,
          kind: "asked",
          interview_id: `${job.id}-interview-${i}`,
          question: words,
          written_by: "you",
        }),
      ),
    ]),
    ...job.asks.flatMap(([, text], i) => {
      const worded = WORDED[text];
      if (!worded) return [];
      const { question: words, fact, ...notes } = worded;
      return insert("interview_questions", {
        ...question,
        id: `${job.id}-question-${i}`,
        kind: "expected",
        ask_id: `${job.id}-${i}`,
        question: words,
        written_by: "claude",
        notes: JSON.stringify(Object.fromEntries(Object.entries(notes).filter(([, note]) => note))),
        fact_ids: JSON.stringify([fact]),
        said_at: said?.asks.includes(text) ? onDay(said.on) : null,
      });
    }),
    ...toAsk.map((words, i) =>
      insert("interview_questions", {
        ...question,
        id: `${job.id}-to-ask-${i}`,
        kind: "to_ask",
        question: words,
        written_by: "claude",
      }),
    ),
  ];
}

function sentOut(sample: SentSample): Statement[] {
  const { job, reply, followedOn, site = ["", ""] } = sample;
  const sentAt = onDay(sample.sentOn);
  const [is, application] = [{ id: job.id }, { job_id: job.id }];
  return [
    update("jobs", { found_at: sentAt, read_at: sentAt, closed_at: sample.closed ? at : null }, is),
    update("applications", { state: "approved", approved_at: sentAt }, application),
    update("applications", { state: "sent", sent_at: sentAt }, application),
    update(
      "applications",
      {
        sign_in_url: site[0],
        sign_in_as: site[1],
        status_url: sample.statusUrl,
        contact: sample.contact,
        notes: sample.notes,
        ...(reply ? { state: reply.is, answered_at: onDay(reply.first), heard_at: onDay(reply.last) } : {}),
      },
      application,
    ),
    inHistory(job.id, "approved", sample.sentOn),
    inHistory(job.id, "sent", sample.sentOn),
    ...(reply ? [inHistory(job.id, reply.is, reply.first)] : []),
    ...(followedOn
      ? [insert("application_events", { job_id: job.id, at: onDay(followedOn), what: "followed_up" })]
      : []),
    ...interviews(sample),
  ];
}

/** Applications that already went out, for Applied, and one whose form is filled in. */
export async function fillSent(db: Db): Promise<void> {
  const filled = { job_id: FILLED.jobId };
  await db.batch([
    ...jobs(SENT_JOBS.map(({ job }) => job)),
    ...SENT_JOBS.flatMap(sentOut),
    update("applications", { state: "approved", approved_at: onDay(FILLED.on) }, filled),
    update("applications", { state: "filled" }, filled),
    inHistory(FILLED.jobId, "approved", FILLED.on),
    inHistory(FILLED.jobId, "filled", FILLED.on),
  ]);
}

/** What Claude would have answered, for the few things the sample can ask. */
export function writtenAlready({ prompt }: Question): unknown {
  const company = Object.keys(FOLLOW_UPS).find((name) => prompt.includes(` at ${name}\n`));
  return company && FOLLOW_UPS[company];
}
