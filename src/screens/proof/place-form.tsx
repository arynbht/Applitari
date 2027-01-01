import { useState, type SyntheticEvent } from "react";
import { removePlace, savePlace, type Place } from "@/data/facts";
import { count } from "@/domain/words";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { SelectField, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./proof.module.css";

/** Some webviews show a month box as plain text, so it says and checks the shape itself. */
export const MONTH = { type: "month", pattern: "[0-9]{4}-(0[1-9]|1[0-2])", placeholder: "2024-03" };

interface Props {
  /** The place to change. Without one, the form adds a place. */
  place?: Place;
  onClose: () => void;
}

/** A place's name and dates. Taking it out is asked about once, in the same window. */
export function PlaceForm({ place, onClose }: Props) {
  const { run, busy, problem } = useAct();
  const [asking, setAsking] = useState(false);

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const draft = {
      id: place?.id,
      kind: said("kind") as Place["kind"],
      name: said("name"),
      role: said("role"),
      town: said("town"),
      started: said("started") || null,
      ended: said("ended") || null,
    };
    if (await run((native) => savePlace(native, draft))) onClose();
  }

  const title = asking ? "Take this place out?" : place ? "Change this place" : "Add a place";

  return (
    <Dialog title={title} onClose={onClose}>
      {/* Hidden while asking, so "Keep it" comes back to what was typed. */}
      <form onSubmit={(e) => void save(e)} className={styles.form} hidden={asking}>
        <SelectField label="What it was" name="kind" defaultValue={place?.kind}>
          <option value="work">A job</option>
          <option value="project">A project</option>
          <option value="study">Study</option>
        </SelectField>
        <TextField
          label="Name"
          name="name"
          required
          defaultValue={place?.name}
          hint="The employer, the project or the school."
        />
        <TextField label="Your role or course" name="role" defaultValue={place?.role} />
        <TextField label="Town" name="town" defaultValue={place?.town} />
        <div className={styles.months}>
          <TextField label="Started" name="started" {...MONTH} defaultValue={place?.started ?? ""} />
          <TextField
            label="Ended"
            name="ended"
            {...MONTH}
            defaultValue={place?.ended ?? ""}
            hint="Leave empty if you’re still there."
          />
        </div>
        <Problem>{problem}</Problem>
        <div className={styles.buttons}>
          <Button look="main" type="submit" disabled={busy}>
            Save
          </Button>
          {place ? <Button onClick={() => setAsking(true)}>Take it out</Button> : null}
        </div>
      </form>
      {asking && place ? <TakeOut place={place} onDone={onClose} onKeep={() => setAsking(false)} /> : null}
    </Dialog>
  );
}

function whatGoesWithIt({ name, facts }: Place): string {
  if (facts.length === 0) return `${name} leaves your proof, and you can’t bring it back.`;
  const all = facts.length === 1 ? "its one fact" : `its ${count(facts.length)} facts`;
  const lines = facts.length === 1 ? "Its line leaves" : "Their lines leave";
  return `${name} leaves your proof with ${all}, and you can’t bring ${facts.length === 1 ? "it" : "them"} back. ${lines} every résumé you haven’t sent, and an application you approved with one waits for your yes again.`;
}

function TakeOut({ place, onDone, onKeep }: { place: Place; onDone: () => void; onKeep: () => void }) {
  const { run, busy, problem } = useAct();

  async function takeOut() {
    if (await run((native) => removePlace(native, place.id))) onDone();
  }

  return (
    <div className={styles.form}>
      <p>{whatGoesWithIt(place)}</p>
      <Problem>{problem}</Problem>
      <div className={styles.buttons}>
        <Button look="main" onClick={() => void takeOut()} disabled={busy}>
          Take it out
        </Button>
        <Button autoFocus onClick={onKeep}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
