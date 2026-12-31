import { useState, type SyntheticEvent } from "react";
import { savedRules, saveRules } from "@/data/boards";
import type { Rules } from "@/domain/posting";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { SelectField, TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./jobs.module.css";

const load = ({ db }: Native) => savedRules(db);

const lines = (typed: string) =>
  typed
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

function yearly(typed: string): number | null {
  const bare = typed.replace(/[$,\s]/g, "");
  if (!bare) return null;
  if (!/^\d+$/.test(bare)) throw new Error("Write the least pay as a yearly amount, such as 120,000.");
  return Number(bare);
}

export function RulesForm() {
  const { data: rules, problem } = useLoad(load);
  return (
    <div className={styles.part}>
      <h2 id="rules">What you’ll consider</h2>
      <p className={styles.sub}>These decide which new jobs are kept when you check a company you follow.</p>
      {rules ? <Fields rules={rules} /> : null}
      <Problem>{problem}</Problem>
    </div>
  );
}

function Fields({ rules }: { rules: Rules }) {
  const { run, busy, problem } = useAct();
  const [saved, setSaved] = useState(false);

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const text = formText(event);
    setSaved(false);
    const kept = await run(async (n) =>
      saveRules(n, {
        titles: lines(text("titles")),
        places: lines(text("places")),
        remote: text("remote") === "yes",
        minPay: yearly(text("minPay")),
        avoid: lines(text("avoid")),
      }),
    );
    setSaved(kept);
  }

  return (
    <form
      className={styles.form}
      aria-labelledby="rules"
      onSubmit={(event) => void save(event)}
      onChange={() => setSaved(false)}
    >
      <TextArea
        label="Job titles"
        name="titles"
        rows={2}
        defaultValue={rules.titles.join("\n")}
        hint="One on each line. A title needs one of them. Empty means any title."
      />
      <TextArea
        label="Places"
        name="places"
        rows={2}
        defaultValue={rules.places.join("\n")}
        hint="One on each line. Empty means anywhere."
      />
      <SelectField label="Remote jobs" name="remote" defaultValue={rules.remote ? "yes" : "no"}>
        <option value="yes">Wherever they are</option>
        <option value="no">Only in my places</option>
      </SelectField>
      <TextField
        label="Least pay a year"
        name="minPay"
        inputMode="numeric"
        defaultValue={rules.minPay?.toLocaleString("en-US") ?? ""}
        hint="In dollars, such as 120,000. A job that gives no pay is still kept."
      />
      <TextArea
        label="Companies to avoid"
        name="avoid"
        rows={2}
        defaultValue={rules.avoid.join("\n")}
        hint="One on each line."
      />
      <Problem>{problem}</Problem>
      <div className={styles.save}>
        <Button type="submit" disabled={busy}>
          Save
        </Button>
        <p role="status">{saved ? "Saved." : null}</p>
      </div>
    </form>
  );
}
