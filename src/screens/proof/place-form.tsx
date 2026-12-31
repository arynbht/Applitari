import type { SyntheticEvent } from "react";
import { savePlace, type Place } from "@/data/facts";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { SelectField, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./proof.module.css";

/** Some webviews show a month box as plain text, so it says and checks the shape itself. */
const MONTH = { type: "month", pattern: "[0-9]{4}-(0[1-9]|1[0-2])", placeholder: "2024-03" };

export function PlaceForm({ onClose }: { onClose: () => void }) {
  const { run, busy, problem } = useAct();

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const place = {
      kind: said("kind") as Place["kind"],
      name: said("name"),
      role: said("role"),
      town: said("town"),
      started: said("started") || null,
      ended: said("ended") || null,
    };
    if (await run((native) => savePlace(native, place))) onClose();
  }

  return (
    <Dialog title="Add a place" onClose={onClose}>
      <form onSubmit={(e) => void save(e)} className={styles.form}>
        <SelectField label="What it was" name="kind">
          <option value="work">A job</option>
          <option value="project">A project</option>
          <option value="study">Study</option>
        </SelectField>
        <TextField label="Name" name="name" required hint="The employer, the project or the school." />
        <TextField label="Your role or course" name="role" />
        <TextField label="Town" name="town" />
        <div className={styles.months}>
          <TextField label="Started" name="started" {...MONTH} />
          <TextField label="Ended" name="ended" {...MONTH} hint="Leave empty if you’re still there." />
        </div>
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          Save
        </Button>
      </form>
    </Dialog>
  );
}
