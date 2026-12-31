import { useCallback, useState } from "react";
import { answersFor, approve, markSent, skip, takeBack } from "@/data/applications";
import type { Job } from "@/data/today";
import { list } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import styles from "./application.module.css";

const YOURS = "Gender, race, disability and veteran status are left to you.";

/** What would go to this employer, and the person's yes or no. Nothing moves without the yes. */
export function Application({ job, next }: { job: Job; next: () => void }) {
  const { native } = useApp();
  const { run, busy, problem } = useAct();
  const load = useCallback((n: Native) => answersFor(n, job.id), [job.id]);
  const answers = useLoad(load).data ?? [];
  const [opened, setOpened] = useState(false);

  const drafts = answers.filter((a) => a.drafted).length;
  const parts = list([
    "your résumé for this job",
    "your details",
    ...(drafts
      ? [drafts === 1 ? "one answer drafted from your facts" : `${drafts} answers drafted from your facts`]
      : []),
  ]);
  const openForm = () => {
    setOpened(true);
    void run((n) => n.openUrl(job.url));
  };

  if (job.state === "approved" || job.state === "filled") {
    return (
      <section className={styles.part}>
        <h2>{job.state === "filled" ? "Their form is filled in" : "Approved"}</h2>
        <p>
          {native.sample && opened
            ? "In the installed app, their form is open in your browser now, and the extension is filling it in."
            : "Their form opens in your browser and the extension fills it in. It stops at anything new, and you press their Submit button."}
        </p>
        <div className={styles.buttons}>
          <Button look="main" onClick={openForm} disabled={busy}>
            Open their form
          </Button>
          <Button onClick={() => void run((n) => markSent(n, job.id))} disabled={busy}>
            I sent it
          </Button>
          <Button onClick={() => void run((n) => takeBack(n, job.id))} disabled={busy}>
            Take it back
          </Button>
        </div>
        <Problem>{problem}</Problem>
      </section>
    );
  }

  if (!job.state) {
    return (
      <section className={styles.part}>
        <h2>Nothing is ready to send yet</h2>
        <p>First Vocatari puts together a résumé for this job from your facts. You read it before anything goes out.</p>
        <div className={styles.buttons}>
          <a className={styles.main} href={linkTo("resume", job.id)}>
            Make the résumé
          </a>
          <Button onClick={() => void run((n) => skip(n, job.id))} disabled={busy}>
            Skip
          </Button>
        </div>
        <Problem>{problem}</Problem>
      </section>
    );
  }

  return (
    <section className={styles.part}>
      <h2>Ready when you are</h2>
      <p>
        It sends {parts}. {YOURS}
      </p>
      <div className={styles.buttons}>
        <Button look="main" onClick={() => void run((n) => approve(n, job.id))} disabled={busy}>
          Approve and apply
        </Button>
        <a className={styles.second} href={linkTo("resume", job.id)}>
          See the résumé
        </a>
        <Button
          onClick={() => {
            next();
            void run((n) => skip(n, job.id));
          }}
          disabled={busy}
        >
          Skip
        </Button>
      </div>
      <Problem>{problem}</Problem>
    </section>
  );
}
