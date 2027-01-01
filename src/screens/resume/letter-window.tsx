import { useCallback } from "react";
import { letterAsItGoes } from "@/data/letters";
import type { Native } from "@/native/native";
import { useLoad } from "@/ui/app-context";
import { Dialog } from "@/ui/dialog";
import { Problem } from "@/ui/notice";
import { LetterDownloads } from "./letter-downloads";
import styles from "./letter.module.css";

/** The letter that goes with an application, word for word, or the one that went. */
export function LetterWindow({ jobId, onClose }: { jobId: string; onClose: () => void }) {
  const { data, problem } = useLoad(useCallback((n: Native) => letterAsItGoes(n.db, jobId), [jobId]));
  return (
    <Dialog title="Your cover letter" onClose={onClose}>
      <div className={styles.letter}>
        {data ? (
          <>
            <div className={styles.page}>{data.letter.text}</div>
            <LetterDownloads {...data} />
          </>
        ) : null}
        <Problem>{problem}</Problem>
      </div>
    </Dialog>
  );
}
