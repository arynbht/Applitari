import type { SyntheticEvent } from "react";
import { everySearch, saveEverySearch, type EverySearch } from "@/data/searches";
import { countries } from "@/domain/country";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { SelectField, TextArea } from "@/ui/field";
import { formText, linesOf } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./jobs.module.css";

const load = ({ db }: Native) => everySearch(db);

/** What holds for every search: companies never to show, and where the person works from. */
export function EverySearchDialog({ onClose }: { onClose: () => void }) {
  const { data: every, problem } = useLoad(load);
  return (
    <Dialog title="For every search" onClose={onClose}>
      {every ? <Fields every={every} onClose={onClose} /> : null}
      <Problem>{problem}</Problem>
    </Dialog>
  );
}

function Fields({ every, onClose }: { every: EverySearch; onClose: () => void }) {
  const { run, busy, problem } = useAct();
  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const text = formText(event);
    const kept = await run((n) =>
      saveEverySearch(n, { neverShow: linesOf(text("neverShow")), country: text("country") }),
    );
    if (kept) onClose();
  }
  return (
    <form className={styles.form} onSubmit={(event) => void save(event)}>
      <TextArea
        label="Companies never to show"
        name="neverShow"
        rows={4}
        defaultValue={every.neverShow.join("\n")}
        hint="One on each line. “Apple” in quotes leaves out Apple alone, and without them every name with Apple in it. Their open jobs are skipped, and a yes that hasn’t gone out is taken back."
      />
      <SelectField
        label="The country you work from"
        name="country"
        defaultValue={every.country}
        hint="Himalayas is asked for remote jobs open to people there. In Sweden, Platsbanken is asked too."
      >
        <option value="">Not said</option>
        {countries().map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </SelectField>
      <Problem>{problem}</Problem>
      <Button look="main" type="submit" disabled={busy}>
        Save
      </Button>
    </form>
  );
}
