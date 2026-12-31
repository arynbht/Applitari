import { useCallback, type SyntheticEvent } from "react";
import { jobById } from "@/data/jobs";
import type { SentJob } from "@/data/sent";
import { changeJob, keepPosting, takenDown } from "@/data/sheet";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./applied.module.css";

type Posted = Pick<SentJob, "jobId" | "company" | "url" | "closed">;

/** The copy kept of a posting, for when theirs is gone, or a place to keep one. */
export function SavedPosting({ job, onClose }: { job: Posted; onClose: () => void }) {
  const { jobId, company, url, closed } = job;
  const { data: posting, problem } = useLoad(
    useCallback(async ({ db }: Native) => (await jobById(db, jobId))?.posting ?? "", [jobId]),
  );
  return (
    <Dialog title={`${company}, their posting`} onClose={onClose}>
      <div className={styles.body}>
        {url ? <Theirs jobId={jobId} url={url} closed={closed === 1} /> : null}
        <Problem>{problem}</Problem>
        {posting ? <div className={styles.posting}>{posting}</div> : null}
        {posting === "" ? <NoCopy jobId={jobId} url={url} /> : null}
      </div>
    </Dialog>
  );
}

function Theirs({ jobId, url, closed }: { jobId: string; url: string; closed: boolean }) {
  const { run, busy, problem } = useAct();
  return (
    <>
      <p>
        {closed
          ? "They took it down. This is the copy kept when it was found."
          : "Their page didn’t open. It may be down, or you may be offline. This is the copy kept when it was found."}
      </p>
      <div className={styles.buttons}>
        <Button onClick={() => void run((n) => takenDown(n, jobId, !closed))} disabled={busy}>
          {closed ? "It’s still up" : "They took it down"}
        </Button>
        <Button look="text" onClick={() => void run((n) => n.openUrl(url))} disabled={busy}>
          Try their page
        </Button>
      </div>
      <Problem>{problem}</Problem>
    </>
  );
}

function NoCopy({ jobId, url }: { jobId: string; url: string }) {
  const { run, busy, problem } = useAct();
  function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const [address, posting] = [said("url"), said("posting")];
    void run(async (n) => {
      if (address) await changeJob(n, jobId, { url: address });
      if (posting || !address) await keepPosting(n, jobId, posting);
    });
  }
  return (
    <form className={styles.body} onSubmit={save}>
      <p>No copy of this one is kept yet.</p>
      {url ? null : <TextField label="Its address" name="url" inputMode="url" />}
      <TextArea
        label="Paste the posting"
        name="posting"
        rows={7}
        hint="Then you can read it after they take it down, and prepare from it."
      />
      <Problem>{problem}</Problem>
      <Button look="main" type="submit" disabled={busy}>
        Keep it
      </Button>
    </form>
  );
}
