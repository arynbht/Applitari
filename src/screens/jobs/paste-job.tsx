import type { SyntheticEvent } from "react";
import { addPasted } from "@/data/jobs";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./jobs.module.css";

export type Typed = Record<string, string>;

interface Props {
  /** What was typed before the window was last closed. */
  typed: Typed;
  onType: (typed: Typed) => void;
  onClose: () => void;
  onSaved: (id: string) => void;
}

/** A posting the person came across, saved as they paste it. */
export function PasteJob({ typed, onType, onClose, onSaved }: Props) {
  const { run, busy, problem } = useAct();

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const text = formText(event);
    let id = "";
    const saved = await run(async (n) => {
      id = await addPasted(n, {
        company: text("company"),
        title: text("title"),
        place: text("place"),
        url: text("url"),
        posting: text("posting"),
      });
    });
    if (saved) onSaved(id);
  }

  return (
    <Dialog title="Paste a posting" onClose={onClose}>
      <form
        className={styles.form}
        onSubmit={(event) => void save(event)}
        onChange={(event) => onType(Object.fromEntries(new FormData(event.currentTarget)) as Typed)}
      >
        <TextField label="Company" name="company" defaultValue={typed.company} autoFocus />
        <TextField label="Job title" name="title" defaultValue={typed.title} />
        <TextField label="Place" name="place" defaultValue={typed.place} hint="The town, or “Remote”." />
        <TextField
          label="Link"
          name="url"
          defaultValue={typed.url}
          inputMode="url"
          hint="Where you apply, if you have it."
        />
        <TextArea label="The posting" name="posting" defaultValue={typed.posting} rows={8} />
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          Save and read it
        </Button>
      </form>
    </Dialog>
  );
}
