import { useState } from "react";
import { noteFollowUp, type SentJob } from "@/data/sent";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { useCopy } from "@/ui/copy";
import { Dialog } from "@/ui/dialog";
import { TextArea } from "@/ui/field";
import { Problem } from "@/ui/notice";
import { draftFollowUp, type FromOneFact } from "@/work/follow-up";
import styles from "./applied.module.css";

/** Drafts are held here, so one is still there after its window is closed. */
export function useFollowUps() {
  const { run, problem } = useAct();
  const [open, setOpen] = useState<string | null>(null);
  const [writing, setWriting] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, FromOneFact>>({});
  const keep = (jobId: string, draft: FromOneFact) => setDrafts((all) => ({ ...all, [jobId]: draft }));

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

/** A follow-up to copy and send, and a way to say it was sent. The app sends nothing. */
export function FollowUpDialog({ job, followUps }: { job: Pick<SentJob, "jobId" | "company">; followUps: FollowUps }) {
  const { run, busy, problem } = useAct();
  const { copy, copied, problem: notCopied } = useCopy();
  const draft = followUps.drafts[job.jobId];
  const writing = followUps.writing === job.jobId;
  const sent = async () => {
    if (await run((n) => noteFollowUp(n, job.jobId))) followUps.close();
  };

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
              onChange={(e) => followUps.keep(job.jobId, { ...draft, text: e.target.value })}
            />
            <p className={styles.quiet}>It leans on this fact of yours: {draft.fact}</p>
            <p>Nothing is sent from here. Copy it, send it yourself, then say so.</p>
          </>
        ) : null}
        <Problem>{notCopied ?? problem ?? (writing || draft ? null : followUps.problem)}</Problem>
        <div className={styles.buttons}>
          {draft ? (
            <Button look="main" onClick={() => void copy(draft.text)}>
              Copy it
            </Button>
          ) : null}
          <Button aria-label={`I followed up: ${job.company}`} onClick={() => void sent()} disabled={busy}>
            I followed up
          </Button>
        </div>
        <p role="status">{draft && copied === draft.text ? "Copied." : null}</p>
      </div>
    </Dialog>
  );
}
