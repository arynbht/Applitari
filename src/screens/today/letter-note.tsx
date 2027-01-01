import { useCallback, useState } from "react";
import { letterFor } from "@/data/letters";
import type { Native } from "@/native/native";
import { LetterWindow } from "@/screens/resume/letter-window";
import { useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import styles from "./letter-note.module.css";

/** The letter kept for a job. `goes` is its words when it goes along, and null when none does. */
export function useLetter(jobId: string) {
  const { data, problem } = useLoad(useCallback((n: Native) => letterFor(n.db, jobId), [jobId]));
  return {
    known: data !== undefined,
    goes: data?.leftOut === null ? data.text : null,
    changed: data?.leftOut === "fact",
    problem,
  };
}

type Kept = ReturnType<typeof useLetter>;

/** Before the yes, whether a cover letter goes along, and the way to it. After it, the letter to read. */
export function LetterNote({ jobId, letter, approved }: { jobId: string; letter: Kept; approved: boolean }) {
  const [reading, setReading] = useState(false);
  const toLetter = `${linkTo("resume", jobId)}/letter`;
  if (letter.problem) return <Problem>{letter.problem}</Problem>;
  if (!letter.known) return null;
  if (!letter.goes) return approved ? null : <NoneGoes toLetter={toLetter} changed={letter.changed} />;
  return (
    <>
      <p className={styles.note}>
        <Button look="text" onClick={() => setReading(true)}>
          Read the letter
        </Button>
        {approved ? null : (
          <>
            {" "}
            or <a href={toLetter}>change it</a>.
          </>
        )}
      </p>
      {reading ? <LetterWindow jobId={jobId} onClose={() => setReading(false)} /> : null}
    </>
  );
}

function NoneGoes({ toLetter, changed }: { toLetter: string; changed: boolean }) {
  return (
    <p className={styles.note}>
      {changed
        ? "Your cover letter stays behind, because something it says about you has changed. "
        : "No cover letter goes along. "}
      <a href={toLetter}>{changed ? "Read it again" : "Add one"}</a>.
    </p>
  );
}
