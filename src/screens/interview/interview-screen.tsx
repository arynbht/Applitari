import { useCallback, useRef, useState } from "react";
import { preparation, type Preparation } from "@/data/interviews";
import { isOver, lengthOf, nthInterview, timeOf } from "@/domain/applied";
import { clockOf, longDay, onDay } from "@/domain/days";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { FromYou } from "@/screens/applied/from-you";
import { SavedPosting } from "@/screens/applied/saved-posting";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { readPosting } from "@/work/read-posting";
import { wordInterview } from "@/work/word-interview";
import { AskedBefore } from "./asked-before";
import { Interviews } from "./interviews";
import styles from "./interview.module.css";
import { PlanDialog, Practice } from "./practice";
import { QuestionRow } from "./question-row";
import { TalkPoints } from "./talk-points";
import { expectedTalk, type ExpectedTalk, type Talk } from "./talk";
import { ToAsk } from "./to-ask";

/** Getting ready for one interview: what they may ask, and what there is to say to it. */
export function InterviewScreen({ jobId }: { jobId: string }) {
  const { data, problem } = useLoad(useCallback(({ db }: Native) => preparation(db, jobId), [jobId]));
  if (data === undefined)
    return <PageTop here="applied" title={problem ? "The interview didn’t load." : ""} more={problem} />;
  if (data === null) {
    return (
      <>
        <PageTop here="applied" title="There is no application out for that job." />
        <div className="band">
          <a className={styles.link} href={linkTo("applied")}>
            See what you sent
          </a>
        </div>
      </>
    );
  }
  return (
    <>
      <Ready it={data} />
      <Problem>{problem}</Problem>
    </>
  );
}

function Ready({ it }: { it: Preparation }) {
  const { native } = useApp();
  const clock = clockOf(native.now());
  const talks = it.questions.map((q) => expectedTalk(q, it.facts));
  const next = talks.find((t) => t.saidOn === null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [practising, setPractising] = useState<Talk | null>(null);
  const [planning, setPlanning] = useState<Talk | null>(null);
  const low = useRef<HTMLDivElement>(null);
  const current = talks.find((t) => t.key === chosen) ?? next ?? talks[0];
  const acts = { onPractise: setPractising, onPlan: setPlanning };

  function choose(key: string) {
    setChosen(key);
    const top = low.current?.getBoundingClientRect().top ?? 0;
    if (top > window.innerHeight - 160) low.current?.scrollIntoView({ block: "center" });
  }

  return (
    <>
      <PageTop here="applied" {...headline(it, talks, clock)}>
        {talks.length > 0 ? (
          <ul aria-label="What they may ask">
            {talks.map((talk) => (
              <QuestionRow
                key={talk.key}
                talk={talk}
                today={clock.slice(0, 10)}
                isNext={talk === next}
                chosen={talk === current}
                onChoose={() => choose(talk.key)}
                {...acts}
              />
            ))}
          </ul>
        ) : (
          <NoQuestions it={it} />
        )}
        <WordThem jobId={it.jobId} questions={it.questions} />
      </PageTop>
      <div className={`band ${styles.low}`}>
        <div className={styles.column} ref={low}>
          {current ? <TalkPoints talk={current} isNext={current === next} {...acts} /> : null}
          <AskedBefore asked={it.asked} today={clock.slice(0, 10)} {...acts} />
        </div>
        <ToAsk jobId={it.jobId} questions={it.toAsk} />
        <div className={styles.column}>
          <FromYou
            title="What they have from you"
            jobId={it.jobId}
            sentOn={it.sentOn}
            outside={it.outside === 1}
            payFirst
          />
          <Interviews it={it} clock={clock} />
        </div>
      </div>
      {practising ? <Practice talk={practising} onClose={() => setPractising(null)} /> : null}
      {planning ? <PlanDialog talk={planning} onClose={() => setPlanning(null)} /> : null}
    </>
  );
}

/** The questions are made from what the posting asks for, so without it there are none. */
function NoQuestions({ it }: { it: Preparation }) {
  const { run, busy, problem } = useAct();
  const [adding, setAdding] = useState(false);
  return (
    <div className={styles.none}>
      <p>
        {it.posting
          ? "Their posting hasn’t been read yet. Claude finds what it asks for, and the questions come from that."
          : "There is no copy of their posting, so there is nothing to make questions from."}
      </p>
      {it.posting ? (
        <Button look="main" onClick={() => void run((n) => readPosting(n, it.jobId))} disabled={busy}>
          {busy ? "Reading it" : "Read their posting"}
        </Button>
      ) : (
        <Button look="main" onClick={() => setAdding(true)}>
          Add their posting
        </Button>
      )}
      <Problem>{problem}</Problem>
      {adding ? <SavedPosting job={it} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

/** Offered until Claude has worded them. The plain questions work without it. */
function WordThem({ jobId, questions }: Pick<Preparation, "jobId" | "questions">) {
  const { run, busy, problem } = useAct();
  const [said, setSaid] = useState<string | null>(null);
  const plain = questions.length > 0 && questions.every((q) => q.question === null);
  async function word() {
    await run(async (n) => {
      const { worded, all } = await wordInterview(n, jobId);
      setSaid(worded === all ? null : aboutWording(worded, all));
    });
  }
  return (
    <div className={plain || said ? styles.wording : undefined}>
      {plain ? (
        <Button onClick={() => void word()} disabled={busy}>
          {busy ? "Claude is wording them" : "Have Claude word these"}
        </Button>
      ) : null}
      <p role="status">{said}</p>
      <Problem>{problem}</Problem>
    </div>
  );
}

function aboutWording(worded: number, all: number): string {
  const why = "said something your facts or their posting don’t";
  if (worded === 0) return `What Claude wrote ${why}, so the plain questions stay.`;
  return `${capital(count(worded))} of ${count(all)} are worded. For the rest Claude ${why}, so those stay plain.`;
}

function howReady(ready: number, all: number): string | null {
  if (ready === 0) return null;
  if (all === 1) return "Your one answer is ready.";
  return `${capital(count(ready))} of ${count(all)} answers ${ready === 1 ? "is" : "are"} ready.`;
}

function headline(it: Preparation, talks: ExpectedTalk[], clock: string) {
  const today = clock.slice(0, 10);
  const coming = it.interviews.findIndex((i) => !isOver(i, clock));
  const last = it.interviews.at(-1);
  const ready = talks.filter((t) => t.saidOn !== null).length;
  const good = howReady(ready, talks.length);
  const where = talks.length > 0 ? "The questions come from their posting. They may ask others." : "";
  if (coming >= 0) {
    const time = it.interviews[coming]!;
    const nth = coming > 0 ? `${nthInterview(coming)}, ` : "";
    const when = [timeOf(time, longDay), lengthOf(time)].filter(Boolean).join(", ");
    return {
      title: `${it.company} is ${onDay(time.day, today)}.`,
      good,
      more: `${nth}${when}. ${it.title}. ${where}`.trim(),
    };
  }
  return {
    title: last ? `You talked to ${it.company} ${onDay(last.day, today)}.` : `Getting ready for ${it.company}.`,
    good,
    more: `${it.title}. ${last ? "" : "No interview is written down yet. "}${where}`.trim(),
  };
}
