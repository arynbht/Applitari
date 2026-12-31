import type { SyntheticEvent } from "react";
import { addPasted } from "@/data/jobs";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./jobs.module.css";

/** A posting the person came across, saved as they paste it. */
export function PasteJob({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const { run, busy, problem } = useAct();

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const text = formText(event);
    let id = "";
    const saved = await run(async (n) => {
      id = await addPasted(n, {
        company: text("company"),
        title: text("title"),
        place: "",
        url: text("url"),
        posting: text("posting"),
      });
    });
    if (saved) onSaved(id);
  }

  return (
    <Dialog title="Paste a posting" onClose={onClose}>
      <form className={styles.form} onSubmit={(event) => void save(event)}>
        <TextField label="Company" name="company" autoFocus />
        <TextField label="Job title" name="title" />
        <TextField label="Link" name="url" inputMode="url" hint="Where you apply, if you have it." />
        <TextArea label="The posting" name="posting" rows={8} />
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          Save and read it
        </Button>
      </form>
    </Dialog>
  );
}
