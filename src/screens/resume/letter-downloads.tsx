import { useState } from "react";
import type { Letter } from "@/domain/letter";
import { letterFileName, type FileKind } from "@/domain/resume";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { makeFile } from "@/work/paper";
import styles from "./letter.module.css";

/** Takes the letter away as a file, as it is now or as it went out. */
export function LetterDownloads({ company, letter }: { company: string; letter: Letter }) {
  const { run, busy, problem } = useAct();
  const [saved, setSaved] = useState<string | null>(null);

  async function download(kind: FileKind) {
    setSaved(null);
    await run(async (n) => {
      const { makePdf } = await import("./download");
      const name = letterFileName(letter.person.name, company, kind);
      setSaved(`Saved as ${await n.saveFile(name, await makeFile(letter, kind, makePdf))}.`);
    });
  }

  return (
    <div className={styles.downloads}>
      <Button look="text" onClick={() => void download("pdf")} disabled={busy}>
        Download the letter as a PDF
      </Button>
      <Button look="text" onClick={() => void download("docx")} disabled={busy}>
        Download the letter for Word
      </Button>
      <p role="status">{saved}</p>
      <Problem>{problem}</Problem>
    </div>
  );
}
