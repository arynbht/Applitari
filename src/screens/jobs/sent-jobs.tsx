import { useState } from "react";
import { noteFollowUp, recordReply, sentJobs, whatWorks, type Reply, type SentJob, type WhatWorks } from "@/data/sent";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea } from "@/ui/field";
import { Empty, Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import { draftFollowUp, type FollowUp } from "@/work/follow-up";
import styles from "./sent-jobs.module.css";

const load = async ({ db, now }: Native) => ({ jobs: await sentJobs(db, now()), works: await whatWorks(db) });

const REPLIES: [Reply, string][] = [
  ["interview", "Got an interview"],
  ["offer", "Got an offer"],
  ["rejected", "Turned down"],
];
const REPLIED: Record<Reply, string> = { interview: "Interview.", offer: "Offer.", rejected: "Turned down." };

/** What has gone out, what came back, and a follow-up for the ones gone quiet. */
export function SentJobs() {
  const { data, problem } = useLoad(load);
  const followUps = useFollowUps();
  const open = data?.jobs.find((job) => job.jobId === followUps.open);

  return (
    <section className={styles.part} aria-labelledby="sent">
      <h2 id="sent">Sent</h2>
      {data?.works ? <Works {...data.works} /> : null}
      {data?.jobs.length === 0 ? (
        <Empty
          action={
            <a className={styles.today} href={linkTo("today")}>
              Go to Today
            </a>
          }
        >
          Nothing has been sent yet. Approve an application and send it, and it shows up here.
        </Empty>
      ) : (
        <ul>
          {data?.jobs.map((job) => (
            <Row
              key={job.jobId}
              job={job}
              drafting={followUps.writing !== null && followUps.writing !== job.jobId}
              onDraft={() => followUps.show(job.jobId)}
            />
          ))}
        </ul>
      )}
      <Problem>{problem}</Problem>
      {open ? <FollowUpDialog job={open} followUps={followUps} /> : null}
    </section>
  );
}

/** Drafts are held here, so one is still there after its window is closed. */
function useFollowUps() {
  const { run, problem } = useAct();
  const [open, setOpen] = useState<string | null>(null);
  const [writing, setWriting] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, FollowUp>>({});
  const keep = (jobId: string, draft: FollowUp) => setDrafts((all) => ({ ...all, [jobId]: draft }));

  async function write(jobId: string) {
    setWriting(jobId);
    await run(async (n) => keep(jobId, await draftFollowUp(n, jobId)));
    setWriting(null);
  }

  const show = (jobId: string) => {
    setOpen(jobId);
    if (!drafts[jobId] && writing === null) void write(jobId);
  };
  return { show, close: () => setOpen(null), keep, open, writing, drafts, problem };
}

type FollowUps = ReturnType<typeof useFollowUps>;

function FollowUpDialog({ job, followUps }: { job: SentJob; followUps: FollowUps }) {
  const { run, problem } = useAct();
  const [copied, setCopied] = useState(false);
  const draft = followUps.drafts[job.jobId];
  const writing = followUps.writing === job.jobId;

  async function copy(text: string) {
    setCopied(
      await run(() =>
        navigator.clipboard.writeText(text).catch(() => {
          throw new Error("It couldn’t be copied. Select the words and copy them yourself.");
        }),
      ),
    );
  }

  return (
    <Dialog title={`Follow up with ${job.company}`} onClose={followUps.close}>
      <div className={styles.body}>
        {writing ? <p role="status">Claude is drafting a follow-up from your facts.</p> : null}
        {draft ? (
          <>
            <TextArea
              label="Your follow-up"
              rows={7}
              value={draft.text}
              onChange={(e) => {
                setCopied(false);
                followUps.keep(job.jobId, { ...draft, text: e.target.value });
              }}
            />
            <p className={styles.sub}>It leans on this fact of yours: {draft.fact}</p>
            <p>Vocatari doesn’t send it. Copy it and send it yourself.</p>
            <Button look="main" onClick={() => void copy(draft.text)}>
              Copy it
            </Button>
            <p role="status">{copied ? "Copied." : null}</p>
          </>
        ) : null}
        <Problem>{problem ?? (writing || draft ? null : followUps.problem)}</Problem>
      </div>
    </Dialog>
  );
}

function sentWhen(days: number): string {
  return days === 0 ? "Sent today." : `Sent ${count(days)} ${days === 1 ? "day" : "days"} ago.`;
}

function Row({ job, drafting, onDraft }: { job: SentJob; drafting: boolean; onDraft: () => void }) {
  const { run, busy, problem } = useAct();
  const named = (label: string) => ({ "aria-label": `${label}: ${job.company}`, children: label });

  return (
    <li className={styles.row}>
      <a className={styles.job} href={linkTo("jobs", job.jobId)}>
        <b>{job.company}</b>
        <span>{job.title}</span>
      </a>
      <span className={styles.sub}>
        {sentWhen(job.days)} {job.followedUp && job.state === "sent" ? "You followed up." : null}
      </span>
      {job.state === "sent" ? null : <b className={styles.reply}>{REPLIED[job.state]}</b>}
      <span className={styles.choices}>
        {REPLIES.filter(([reply]) => reply !== job.state).map(([reply, label]) => (
          <Button
            key={reply}
            look="text"
            {...named(label)}
            onClick={() => void run((n) => recordReply(n, job.jobId, reply))}
            disabled={busy}
          />
        ))}
      </span>
      {job.quiet ? (
        <span className={styles.quiet}>
          <Button {...named("Draft a follow-up")} onClick={onDraft} disabled={drafting} />
          <Button
            look="text"
            {...named("I followed up")}
            onClick={() => void run((n) => noteFollowUp(n, job.jobId))}
            disabled={busy}
          />
        </span>
      ) : null}
      <Problem>{problem}</Problem>
    </li>
  );
}

function Works({ all, strong, rest }: WhatWorks) {
  const of = ({ sent, replied }: WhatWorks["all"]) => `${count(replied)} of ${count(sent)}`;
  return (
    <p>
      {capital(of(all))} sent got a reply. {strong.sent > 0 ? `With three or more asks proven: ${of(strong)}. ` : null}
      {strong.sent > 0 && rest.sent > 0 ? `The rest: ${of(rest)}.` : null}
    </p>
  );
}
