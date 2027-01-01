import { useCallback } from "react";
import { letterFor } from "@/data/letters";
import type { Native } from "@/native/native";
import { useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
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

interface Props {
  jobId: string;
  letter: ReturnType<typeof useLetter>;
  approved: boolean;
  onRead: () => void;
}

/** Before the yes, whether a cover letter goes along, and the way to it. After it, the letter to read. Part of a sentence. */
export function LetterNote({ jobId, letter, approved, onRead }: Props) {
  const toLetter = `${linkTo("resume", jobId)}/letter`;
  if (!letter.known) return null;
  if (!letter.goes) return approved ? null : <NoneGoes toLetter={toLetter} changed={letter.changed} />;
  return (
    <span className={styles.note}>
      <Button look="text" onClick={onRead}>
        Read the letter
      </Button>
      {approved ? null : (
        <>
          {" "}
          or <a href={toLetter}>change it</a>
        </>
      )}
      .
    </span>
  );
}

function NoneGoes({ toLetter, changed }: { toLetter: string; changed: boolean }) {
  return (
    <span className={styles.note}>
      {changed
        ? "Your cover letter stays behind, because something it says about you has changed. "
        : "No cover letter goes along. "}
      <a href={toLetter}>{changed ? "Read it again" : "Add one"}</a>.
    </span>
  );
}
