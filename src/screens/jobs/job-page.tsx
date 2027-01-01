import { useCallback, useId, useState, type CSSProperties } from "react";
import { markSent, skip, takeBack } from "@/data/applications";
import { allPlaces } from "@/data/facts";
import { bringBack, chooseFact, jobById } from "@/data/jobs";
import { savedSearches } from "@/data/searches";
import type { ApplicationState, Ask } from "@/data/today";
import { longDate } from "@/domain/dates";
import { isList, LISTS } from "@/domain/lists";
import { notCompared } from "@/domain/pay";
import type { Search } from "@/domain/posting";
import { STANDING_LABEL, tally } from "@/domain/standing";
import { capital, count, payOf } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { MarkedText } from "@/ui/marked-text";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { readPosting } from "@/work/read-posting";
import styles from "./job-page.module.css";
import { WhyDoubted } from "./why-doubted";
import { PostingText } from "./posting-text";

type Job = NonNullable<Awaited<ReturnType<typeof jobById>>>;

const STATE: Record<ApplicationState, string> = {
  ready: "Ready for you.",
  approved: "You approved it.",
  filled: "Their form is filled in.",
  sent: "You sent it.",
  heard: "They wrote back.",
  interview: "You have an interview.",
  offer: "They made an offer.",
  rejected: "They turned it down.",
};

export function JobPage({ id }: { id: string }) {
  const load = useCallback(
    async ({ db }: Native) => ({ job: await jobById(db, id), searches: await savedSearches(db) }),
    [id],
  );
  const { data, problem } = useLoad(load);

  if (!data) return <PageTop here="jobs" title={problem ? "The job didn’t load." : ""} more={problem} />;
  const { job, searches } = data;
  if (!job) {
    return (
      <>
        <PageTop here="jobs" title="That job isn’t here." />
        <div className="band">
          <BackToJobs />
        </div>
      </>
    );
  }
  return (
    <>
      <OneJob job={job} searches={searches} />
      <Problem>{problem}</Problem>
    </>
  );
}

function BackToJobs() {
  return (
    <a className={styles.back} href={linkTo("jobs")}>
      Back to all jobs
    </a>
  );
}

function OneJob({ job, searches }: { job: Job; searches: Search[] }) {
  const { native } = useApp();
  const [chosen, setChosen] = useState<string | null>(null);
  const [changing, setChanging] = useState<Ask | null>(null);
  const heading = useId();

  const chooseRow = (askId: string) => {
    setChosen(askId);
    document.querySelector(`[data-asks~="${CSS.escape(askId)}"]`)?.scrollIntoView({ block: "center" });
  };
  const chooseQuote = (askId: string) => {
    setChosen(askId);
    document.getElementById(`ask-${askId}`)?.scrollIntoView({ block: "center" });
  };

  return (
    <>
      <PageTop
        here="jobs"
        above={<BackToJobs />}
        title={`${job.title} at ${job.company}.`}
        more={summary(job, searches, native.now())}
      >
        <Actions job={job} />
        <WhyDoubted job={job} />
        {job.asks.length > 0 ? (
          <ul className={styles.rows} aria-label="What they ask">
            {job.asks.map((ask, i) => (
              <AskLine
                key={ask.id}
                ask={ask}
                order={i}
                chosen={ask.id === chosen}
                onChoose={() => chooseRow(ask.id)}
                onChange={() => setChanging(ask)}
              />
            ))}
          </ul>
        ) : (
          <Unread job={job} />
        )}
      </PageTop>
      <section className={`band ${styles.below}`} aria-labelledby={heading}>
        <h2 id={heading}>The posting</h2>
        <PostingText posting={job.posting} asks={job.asks} chosen={chosen} choose={chooseQuote} />
      </section>
      {changing ? <OtherFact ask={changing} onClose={() => setChanging(null)} /> : null}
    </>
  );
}

/** A posting nobody has read. A reading that finds nothing is refused, so read ones have asks. */
function Unread({ job }: { job: Job }) {
  const { run, busy, problem } = useAct();
  return (
    <>
      <Empty
        action={
          <Button look="main" onClick={() => void run((n) => readPosting(n, job.id))} disabled={busy}>
            Read it
          </Button>
        }
      >
        This posting hasn’t been read yet.
      </Empty>
      <p role="status">{busy ? "Claude is reading it." : null}</p>
      <Problem>{problem}</Problem>
    </>
  );
}

/** Only the dates the source gave, each called what it is. */
function datesOf({ firstPostedAt, updatedAt, closesAt }: Job, now: Date): string[] {
  const dated = (words: string, at: string | null) => (at ? [`${words} ${longDate(at, now)}.`] : []);
  return [...dated("First posted", firstPostedAt), ...dated("Updated", updatedAt), ...dated("Open until", closesAt)];
}

function summary(job: Job, searches: Search[], now: Date): string {
  const facts = [
    ...[job.place, payOf(job)].filter(Boolean).map((part) => `${part}.`),
    notCompared(job, searches) ?? "",
    ...datesOf(job, now),
  ].filter(Boolean);
  const { proven, word, gap } = tally(job.asks.map((a) => a.standing));
  const standings = job.asks.length
    ? [`${capital(count(proven))} proven, ${count(word)} on your word, ${count(gap)} not yet.`]
    : [];
  return [...facts, ...standings, stateOf(job)].join(" ");
}

/** The person's yes is on it and it hasn't gone out. */
const hasYes = (state: Job["state"]): state is "approved" | "filled" => state === "approved" || state === "filled";

function stateOf({ skipped, closed, read, state }: Job): string {
  if (skipped) return "You skipped this job.";
  if (closed) return hasYes(state) ? `This posting has closed. ${STATE[state]}` : "This posting has closed.";
  if (state) return STATE[state];
  return read ? "No résumé yet." : "Not read yet.";
}

function Actions({ job }: { job: Job }) {
  const { run, busy, problem } = useAct();
  return (
    <div className={styles.actions}>
      <a className={styles.resume} href={linkTo("resume", job.id)}>
        {job.state ? "See the résumé" : "Make the résumé"}
      </a>
      {hasYes(job.state) ? (
        <>
          <Button onClick={() => void run((n) => markSent(n, job.id))} disabled={busy}>
            I sent it
          </Button>
          <Button onClick={() => void run((n) => takeBack(n, job.id))} disabled={busy}>
            Take it back
          </Button>
        </>
      ) : null}
      {job.url ? (
        <Button onClick={() => void run((n) => n.openUrl(job.url))} disabled={busy}>
          {isList(job.publicList) ? `Open it on ${LISTS[job.publicList].name}` : "Open the posting"}
        </Button>
      ) : null}
      {job.skipped ? (
        <Button onClick={() => void run((n) => bringBack(n, job.id))} disabled={busy}>
          Bring it back
        </Button>
      ) : (
        <Button onClick={() => void run((n) => skip(n, job.id))} disabled={busy}>
          Skip this job
        </Button>
      )}
      <Problem>{problem}</Problem>
    </div>
  );
}

interface AskProps {
  ask: Ask;
  order: number;
  chosen: boolean;
  onChoose: () => void;
  onChange: () => void;
}

/** One ask and what answers it. Proven is one joined bar. Anything less leaves a gap. */
function AskLine({ ask, order, chosen, onChoose, onChange }: AskProps) {
  const proven = ask.standing === "proven";
  const change = (
    <button type="button" className={proven ? styles.change : styles.act} onClick={onChange}>
      Use another fact
    </button>
  );
  return (
    <li
      id={`ask-${ask.id}`}
      className={`${styles.row} ${styles[ask.standing]} ${chosen ? styles.chosen : ""}`}
      style={{ "--order": order } as CSSProperties}
    >
      <button type="button" className={styles.ask} aria-pressed={chosen} onClick={onChoose}>
        {ask.text}
      </button>
      {proven ? null : <div className={styles.middle}>{change}</div>}
      <div className={styles.evidence}>
        <p>{ask.fact ? <MarkedText text={ask.fact} number={ask.openNumber} /> : "Nothing to show yet."}</p>
        <em>{STANDING_LABEL[ask.standing]}</em>
        {proven ? change : null}
      </div>
    </li>
  );
}

const loadFacts = ({ db }: Native) => allPlaces(db);

/** The person's facts, to say which one shows this ask, or that none does. */
function OtherFact({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const { data: places, problem: unread } = useLoad(loadFacts);
  const { run, busy, problem } = useAct();
  const use = async (factId: string | null) => {
    if (await run((n) => chooseFact(n, ask.id, factId))) onClose();
  };
  const facts = places?.flatMap((p) => p.facts);

  return (
    <Dialog title="Use another fact" onClose={onClose}>
      <p className={styles.asked}>
        For “{ask.text}”, choose what shows it.
        {facts?.length === 0 ? (
          <>
            {" "}
            You have no facts yet. <a href={linkTo("proof")}>Add one in My proof</a>.
          </>
        ) : null}
      </p>
      {places
        ?.filter((place) => place.facts.length > 0)
        .map((place) => (
          <section key={place.id} className={styles.place}>
            <h3>{place.name}</h3>
            {place.facts.map((fact) => (
              <button
                key={fact.id}
                type="button"
                className={styles.fact}
                aria-current={fact.id === ask.factId ? "true" : undefined}
                disabled={busy}
                onClick={() => void use(fact.id)}
              >
                {fact.text}
              </button>
            ))}
          </section>
        ))}
      <Button className={styles.none} onClick={() => void use(null)} disabled={busy}>
        None of these
      </Button>
      <Problem>{problem ?? unread}</Problem>
    </Dialog>
  );
}
