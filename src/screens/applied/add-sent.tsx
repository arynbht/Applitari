import type { SyntheticEvent } from "react";
import { addSentYourself } from "@/data/sheet";
import { currencyOf, personCountry } from "@/domain/country";
import { dayOf } from "@/domain/days";
import { pay } from "@/domain/words";
import { useAct, useApp } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./applied.module.css";

/** Writes down an application the person sent themselves. */
export function AddSent({ onClose }: { onClose: () => void }) {
  const { native } = useApp();
  const { run, busy, problem } = useAct();
  const today = dayOf(native.now());

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const typed = {
      company: said("company"),
      title: said("title"),
      sentOn: said("sentOn"),
      url: said("url"),
      pay: said("pay"),
      place: said("place"),
      posting: said("posting"),
    };
    if (await run((n) => addSentYourself(n, typed))) onClose();
  }

  return (
    <Dialog title="Add one you sent yourself" onClose={onClose}>
      <form className={styles.body} onSubmit={(e) => void save(e)}>
        <div className={styles.pair}>
          <TextField label="Company" name="company" required />
          <TextField label="Role" name="title" required />
          <TextField label="The day you sent it" name="sentOn" type="date" defaultValue={today} max={today} required />
          <TextField label="Pay" name="pay" placeholder={pay(110_000, 130_000, currencyOf(personCountry()) ?? "USD")} />
        </div>
        <TextField label="Place" name="place" />
        <TextField label="Address of the posting" name="url" inputMode="url" />
        <TextArea
          label="The posting"
          name="posting"
          rows={5}
          hint="Paste it to keep a copy, and to prepare from it if they want to talk."
        />
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          Add it
        </Button>
      </form>
    </Dialog>
  );
}
