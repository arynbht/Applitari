import { useState } from "react";
import { capital, count } from "@/domain/words";
import { Companies } from "@/screens/jobs/companies";
import { PasteJob, type Typed } from "@/screens/jobs/paste-job";
import { useReading } from "@/screens/jobs/reading";
import { useAct, useApp } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import { lastMorning, lookNow, type Morning } from "@/work/morning";
import type { PartProps } from "./start-screen";
import styles from "./start.module.css";
import { useTyped } from "./use-typed";

/** A first look for jobs, a first posting pasted, or a company to follow. */
export function JobsPart({ start, open, typed, onDone }: PartProps) {
  const { changed } = useApp();
  const look = useAct();
  const reading = useReading();
  const typing = useTyped("jobs");
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState<Typed>((typed.jobs ?? {}) as Typed);
  const [found, setFound] = useState<string | null>(null);
  const noClaude = start.left.includes("claude");
  const type = (words: Typed) => {
    setPasted(words);
    typing.keep(words);
  };

  function lookForJobs() {
    setFound(null);
    void look.run(async (n) => {
      await lookNow(n, changed);
      const last = await lastMorning(n.db);
      setFound(whatCame(last));
    });
  }

  const says = reading.busy ? "Claude is reading the posting." : look.busy ? "Looking for jobs." : found;
  return (
    <div className={styles.sides}>
      <section className={styles.form} aria-labelledby="first-look">
        <WhatIsThere open={open} noClaude={noClaude} />
        <div className={styles.buttons}>
          <Button look={open > 0 ? "second" : "main"} onClick={lookForJobs} disabled={look.busy}>
            {look.busy ? "Looking" : "Look for jobs now"}
          </Button>
          <Button onClick={() => setPasting(true)} disabled={reading.busy}>
            Paste a posting
          </Button>
        </div>
        <p role="status">{says}</p>
        <Problem>{look.problem ?? reading.problem ?? typing.problem}</Problem>
        <div className={styles.buttons}>
          <Button look={open > 0 ? "main" : "text"} className={open > 0 ? "" : styles.skip} onClick={onDone}>
            Go to Today
          </Button>
        </div>
      </section>
      <Companies />
      {pasting ? (
        <PasteJob
          typed={pasted}
          onType={type}
          onClose={() => setPasting(false)}
          onSaved={(id) => {
            setPasting(false);
            type({});
            if (!noClaude) reading.read(id);
          }}
        />
      ) : null}
    </div>
  );
}

function WhatIsThere({ open, noClaude }: { open: number; noClaude: boolean }) {
  return (
    <>
      <h2 id="first-look">
        {open > 0 ? `You have ${count(open)} open ${open === 1 ? "job" : "jobs"}` : "Look, or paste one"}
      </h2>
      {open > 0 ? (
        <p>
          They are on <a href={linkTo("jobs")}>Jobs</a>. The best fits come to Today once they are read, with what they
          ask for beside what you can show.
        </p>
      ) : (
        <p>A look asks the public job lists and the companies you follow. It can take a few minutes.</p>
      )}
      {noClaude ? (
        <p>
          A posting is read once Claude Code is set up. <a href={linkTo("start", "claude")}>Set it up</a>
        </p>
      ) : null}
    </>
  );
}

function whatCame(last: Morning | null): string {
  const { found = 0, problems = [], unreached = false } = last ?? {};
  // Other job titles won't help someone with no connection.
  if (unreached) return ["No job list could be looked at.", ...problems].join(" ");
  const jobs =
    found === 0
      ? "Nothing new was found. Try other job titles, or follow a company you like."
      : `${capital(count(found))} new ${found === 1 ? "job was" : "jobs were"} found.`;
  return [jobs, ...problems].join(" ");
}
