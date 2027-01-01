import { useCallback, useId, useState } from "react";
import { answersToRead } from "@/data/answers";
import { letterToSend } from "@/data/letters";
import { longDay } from "@/domain/days";
import { aboutAnswers, saidAboutPay } from "@/domain/going";
import { answersOf } from "@/domain/sheet";
import type { Native } from "@/native/native";
import { LetterWindow } from "@/screens/resume/letter-window";
import { useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import styles from "./applied.module.css";

interface Props {
  title: string;
  jobId: string;
  sentOn: string;
  /** Before an interview, what was said about pay is worth more than a list of topics. */
  payFirst?: boolean;
}

const isLetter = ({ question }: { question: string }) => /cover letter/i.test(question);

/** What one employer already has: the résumé and the answers, as they went out. */
export function FromYou({ outside, ...from }: Props & { outside: boolean }) {
  return outside ? <SentElsewhere {...from} /> : <SentHere {...from} />;
}

/** Sent by the person themselves, so nothing of it is kept here. */
function SentElsewhere({ title, sentOn }: Props) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul className={styles.lines}>
        <li>
          <span>
            What you sent yourself
            <small>Sent {longDay(sentOn)}. The résumé and answers aren’t kept here.</small>
          </span>
        </li>
      </ul>
    </section>
  );
}

function SentHere({ title, jobId, sentOn, payFirst = false }: Props) {
  const id = useId();
  const [reading, setReading] = useState(false);
  const { data: answers, problem } = useLoad(useCallback((n: Native) => answersToRead(n.db, jobId), [jobId]));
  const pay = payFirst && answers ? saidAboutPay(answers) : null;

  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul className={styles.lines}>
        <li>
          <span>
            Your résumé for this job
            <small>Sent {longDay(sentOn)}</small>
          </span>
          <a className={styles.link} href={linkTo("resume", jobId)}>
            {payFirst ? "Read it" : "See it"}
          </a>
        </li>
        {answers && answers.length > 0 ? (
          <li>
            <span>
              {answersOf(answers.length)}
              <small>{pay ? `For pay you said: ${pay}` : aboutAnswers(answers.map((a) => a.question))}</small>
            </span>
            <Button look="text" onClick={() => setReading(true)}>
              See them
            </Button>
          </li>
        ) : null}
        {answers ? <YourLetter jobId={jobId} sentOn={sentOn} sayNone={!payFirst && !answers.some(isLetter)} /> : null}
      </ul>
      <Problem>{problem}</Problem>
      {reading && answers ? <AnswersGiven answers={answers} onClose={() => setReading(false)} /> : null}
    </section>
  );
}

/** The cover letter that went with it, or that none did. */
function YourLetter({ jobId, sentOn, sayNone }: { jobId: string; sentOn: string; sayNone: boolean }) {
  const { data: letter, problem } = useLoad(useCallback((n: Native) => letterToSend(n.db, jobId), [jobId]));
  const [reading, setReading] = useState(false);
  if (letter === undefined) return <Problem>{problem}</Problem>;
  if (letter === null)
    return sayNone ? (
      <li>
        <span>No cover letter</span>
      </li>
    ) : null;
  return (
    <li>
      <span>
        Your cover letter
        <small>Sent {longDay(sentOn)}</small>
      </span>
      <Button look="text" onClick={() => setReading(true)}>
        Read the letter
      </Button>
      {reading ? <LetterWindow jobId={jobId} onClose={() => setReading(false)} /> : null}
    </li>
  );
}

/** What was sent, to read. It can't be changed any more. */
export function AnswersGiven({
  answers,
  onClose,
}: {
  answers: { question: string; answer: string }[];
  onClose: () => void;
}) {
  return (
    <Dialog title="What you answered" onClose={onClose}>
      <dl className={styles.given}>
        {answers.map(({ question, answer }) => (
          <div key={question}>
            <dt>{question}</dt>
            <dd>{answer}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
