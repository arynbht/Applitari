import { useRef, useState } from "react";
import { mostOnYourWord, sentJobs, unsentJobs, whatWorks, type SentJob, type UnsentJob } from "@/data/sent";
import { clockOf } from "@/domain/days";
import { capital, count, list } from "@/domain/words";
import type { Native } from "@/native/native";
import { useApp, useLoad } from "@/ui/app-context";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import styles from "./applied.module.css";
import { FollowUpDialog, useFollowUps } from "./follow-up";
import { FromYou } from "./from-you";
import { Going } from "./going";
import { AskedFor } from "./asked-for";
import { SentRow, UnsentRow } from "./reply-row";
import { TheyAnswered } from "./they-answered";
import { Filters, Views } from "./top";

async function load({ db, now }: Native) {
  const [sent, unsent, works, word] = await Promise.all([
    sentJobs(db, now()),
    unsentJobs(db),
    whatWorks(db),
    mostOnYourWord(db),
  ]);
  return { sent: sent.sort(byWhatNeedsYou), unsent, works, word };
}

type Shown = "Everything" | "Waiting" | "Heard back" | "Interviews" | "Offers" | "Said no" | "Not sent yet";

const isWaiting = (job: SentJob) => job.state === "sent" && job.letGoOn === null;

const SHOWS: Record<Exclude<Shown, "Everything" | "Not sent yet">, (job: SentJob) => boolean> = {
  Waiting: isWaiting,
  "Heard back": (job) => job.state === "heard",
  Interviews: (job) => job.state === "interview",
  Offers: (job) => job.state === "offer",
  "Said no": (job) => job.state === "rejected",
};

/** What needs the person first: an offer, ones gone quiet, interviews. What is over comes last. */
function rank(job: SentJob): number {
  if (job.quiet) return 1;
  if (job.state === "sent") return job.letGoOn ? 6 : job.followedUp ? 4 : 5;
  return { offer: 0, interview: 2, heard: 3, rejected: 7 }[job.state];
}

function byWhatNeedsYou(a: SentJob, b: SentJob): number {
  const over = rank(a) === 7;
  return rank(a) - rank(b) || (over ? b.sentOn.localeCompare(a.sentOn) : soonest(a).localeCompare(soonest(b)));
}

/** Interviews by their last day, the rest by how long ago they went out. */
const soonest = (job: SentJob) => (job.state === "interview" ? (job.interviews.at(-1)?.day ?? "") : job.sentOn);

/** What went out, held apart by the days waited, and what each one needs next. */
export function AppliedScreen() {
  const { data, problem } = useLoad(load);
  if (!data) return <PageTop here="applied" title={problem ? "Your applications didn’t load." : ""} more={problem} />;
  if (data.sent.length + data.unsent.length === 0) return <NothingSent />;
  return (
    <>
      <Replies {...data} />
      <Problem>{problem}</Problem>
    </>
  );
}

function NothingSent() {
  return (
    <>
      <PageTop here="applied" title="Nothing has been sent yet." beside={<Views on="applied" />} />
      <div className="band">
        <Empty
          action={
            <a className={styles.link} href={linkTo("today")}>
              Go to Today
            </a>
          }
        >
          Approve an application and send it, and it shows up here. One you sent yourself can be added in the sheet.
        </Empty>
      </div>
    </>
  );
}

function Replies({ sent, unsent, works, word }: Awaited<ReturnType<typeof load>>) {
  const { native } = useApp();
  const clock = clockOf(native.now());
  const followUps = useFollowUps();
  const [show, setShow] = useState<Shown>("Everything");
  const [chosen, setChosen] = useState<string | null>(null);
  const [answering, setAnswering] = useState<SentJob | null>(null);
  const details = useRef<HTMLDivElement>(null);
  const job = sent.find((j) => j.jobId === chosen) ?? sent[0];
  const drafting = sent.find((j) => j.jobId === followUps.open);
  const rows = show === "Everything" ? sent : show === "Not sent yet" ? [] : sent.filter(SHOWS[show]);
  const forms = show === "Everything" || show === "Not sent yet" ? unsent : [];

  function choose(jobId: string) {
    setChosen(jobId);
    const top = details.current?.getBoundingClientRect().top ?? 0;
    if (top > window.innerHeight - 120) details.current?.scrollIntoView({ block: "center" });
  }

  return (
    <>
      <PageTop here="applied" {...headline(sent, unsent)} beside={<Views on="applied" />}>
        <Filters options={filters(sent, unsent)} chosen={show} choose={setShow} />
        {forms.length > 0 ? (
          <ul aria-label="Not sent yet">
            {forms.map((form) => (
              <UnsentRow key={form.jobId} job={form} today={clock.slice(0, 10)} />
            ))}
          </ul>
        ) : null}
        {rows.length > 0 ? (
          <div className={styles.waits}>
            <Axis />
            <ul aria-label="Sent">
              {rows.map((row) => (
                <SentRow
                  key={row.jobId}
                  job={row}
                  clock={clock}
                  chosen={row === job}
                  onChoose={() => choose(row.jobId)}
                  onFollowUp={() => followUps.show(row.jobId)}
                  onAnswered={() => setAnswering(row)}
                />
              ))}
            </ul>
          </div>
        ) : null}
        {rows.length + forms.length === 0 ? <p className={styles.none}>None right now.</p> : null}
      </PageTop>
      {job ? (
        <div className={`band ${styles.low}`} ref={details}>
          <div className={styles.about}>
            <FromYou
              title={`What ${job.company} has from you`}
              jobId={job.jobId}
              sentOn={job.sentOn}
              outside={job.outside === 1}
            />
            <AskedFor jobId={job.jobId} />
          </div>
          <Going sent={sent} works={works} word={word} />
        </div>
      ) : null}
      {drafting ? <FollowUpDialog key={drafting.jobId} job={drafting} followUps={followUps} /> : null}
      {answering ? <TheyAnswered job={answering} onClose={() => setAnswering(null)} /> : null}
    </>
  );
}

/** The days along the top, with ten marked: that is when to follow up. */
function Axis() {
  const at = (days: number) => ({ "--d": days }) as React.CSSProperties;
  return (
    <div aria-hidden="true">
      <div className={styles.axis}>
        <span style={at(0)}>Sent</span>
        <span style={at(5)}>5 days</span>
        <b style={at(10)}>10 days, time to follow up</b>
      </div>
      {[0, 5, 10].map((days) => (
        <i key={days} className={`${styles.mark} ${days === 10 ? styles.ten : ""}`} style={at(days)} />
      ))}
    </div>
  );
}

function filters(sent: SentJob[], unsent: UnsentJob[]): [Shown, number][] {
  const counted = (Object.keys(SHOWS) as (keyof typeof SHOWS)[]).map((s): [Shown, number] => [
    s,
    sent.filter(SHOWS[s]).length,
  ]);
  return [
    ["Everything", sent.length + unsent.length],
    ...counted.filter(([label, n]) => label !== "Heard back" || n > 0),
    ["Not sent yet", unsent.length],
  ];
}

const MOST_NAMED = 3;

function quietOnes(quiet: SentJob[]): string {
  const names = quiet.slice(0, MOST_NAMED).map((job) => job.company);
  const more = quiet.length - names.length;
  const who = list(more > 0 ? [...names, `${count(more)} more`] : names);
  return `${who} ${quiet.length === 1 ? "has" : "have"} been quiet for ten days or more.`;
}

function haventAnswered(silent: number, all: number): string {
  if (all === 1) return silent === 1 ? "The one you sent hasn’t been answered." : "The one you sent was answered.";
  if (silent === 0) return `All ${count(all)} have answered.`;
  if (silent === all) return `None of the ${count(all)} has answered.`;
  return `${capital(count(silent))} of ${count(all)} ${silent === 1 ? "hasn’t" : "haven’t"} answered.`;
}

function headline(sent: SentJob[], unsent: UnsentJob[]) {
  if (sent.length === 0) {
    return {
      title: `${capital(count(unsent.length))} approved, none sent yet.`,
      more: "Say so here once you press their Submit button.",
    };
  }
  const number = (which: (job: SentJob) => boolean) => sent.filter(which).length;
  const [offers, talk, no] = [number(SHOWS.Offers), number(SHOWS.Interviews), number(SHOWS["Said no"])];
  const good =
    offers > 0
      ? `${capital(count(offers))} made an offer.`
      : talk > 0
        ? `${capital(count(talk))} ${talk === 1 ? "wants" : "want"} to talk.`
        : null;
  const quiet = sent.filter((job) => job.quiet);
  const more = [
    offers > 0 && talk > 0 ? `${capital(count(talk))} ${talk === 1 ? "wants" : "want"} to talk.` : "",
    no > 0 ? `${capital(count(no))} said no.` : "",
    quiet.length > 0 ? quietOnes(quiet) : "",
  ];
  return {
    title: haventAnswered(
      number((job) => job.state === "sent"),
      sent.length,
    ),
    good,
    more: more.filter(Boolean).join(" ") || null,
  };
}
