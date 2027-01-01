import { useState, type SyntheticEvent } from "react";
import { saveEverySearch, saveSearch, type EverySearch } from "@/data/searches";
import { forgetTyped, markDone, type Typed } from "@/data/start";
import type { Search } from "@/domain/posting";
import { countries } from "@/screens/jobs/every-search-dialog";
import { placesFor, whereOf, yearly, type Where } from "@/screens/jobs/search-dialog";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { SelectField, TextArea, TextField } from "@/ui/field";
import { formText, linesOf } from "@/ui/form";
import { Problem } from "@/ui/notice";
import type { PartProps } from "./start-screen";
import styles from "./start.module.css";
import { useTyped } from "./use-typed";

/** What is saved already, by box. */
const savedBefore = (search: Search | undefined, { neverShow, country }: EverySearch): Typed => ({
  titles: search?.titles.join("\n"),
  where: whereOf(search ?? null),
  places: search?.places.join("\n"),
  minPay: search?.minPay?.toLocaleString("en-US"),
  neverShow: neverShow.join("\n"),
  country,
});

/** What the person is looking for: their first search, and what holds for every one. */
export function WorkPart({ searches, every, typed, onDone, skip }: PartProps) {
  const { run, busy, problem } = useAct();
  const typing = useTyped("work");
  const search = searches[0];
  const before = { ...savedBefore(search, every), ...typed.work };
  const [where, setWhere] = useState(before.where as Where);

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const saved = await run(async (n) => {
      await saveSearch(n, {
        id: search?.id ?? null,
        name: search?.name ?? "My first search",
        titles: linesOf(said("titles")),
        places: placesFor(where, said("places")),
        remote: where === "remote" || where === "both",
        minPay: yearly(said("minPay")),
      });
      await saveEverySearch(n, { neverShow: linesOf(said("neverShow")), country: said("country") });
      await markDone(n.db, "work");
      await forgetTyped(n.db, "work");
    });
    if (saved) onDone();
  }

  return (
    <form className={styles.form} onSubmit={(e) => void save(e)} onChange={typing.onChange}>
      <div className={styles.pair}>
        <TextArea
          label="Job titles"
          name="titles"
          rows={3}
          defaultValue={before.titles}
          hint="One on each line, such as “support” or “data analyst”. A job’s title needs one of them."
        />
        <TextArea
          label="Companies never to show"
          name="neverShow"
          rows={3}
          defaultValue={before.neverShow}
          hint="One on each line, such as where you work now."
        />
        <SelectField
          label="Where"
          name="where"
          value={where}
          onChange={(event) => setWhere(event.currentTarget.value as Where)}
        >
          <option value="anywhere">Anywhere</option>
          <option value="remote">Remote only</option>
          <option value="both">Remote, or in the places I name</option>
          <option value="places">Only in the places I name</option>
        </SelectField>
        {where === "both" || where === "places" ? (
          <TextArea
            label="Places"
            name="places"
            rows={2}
            defaultValue={before.places}
            hint="One on each line, such as a town."
          />
        ) : null}
        <SelectField
          label="The country you work from"
          name="country"
          defaultValue={before.country}
          hint="Lists of remote jobs are asked for ones open to people there."
        >
          <option value="">Not said</option>
          {countries().map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Least pay a year"
          name="minPay"
          inputMode="numeric"
          defaultValue={before.minPay}
          hint="In dollars. Leave it empty for any. A job that doesn’t say its pay is still shown."
        />
      </div>
      <Problem>{problem ?? typing.problem}</Problem>
      <div className={styles.buttons}>
        <Button look="main" type="submit" disabled={busy}>
          Save and go on
        </Button>
        {skip}
      </div>
    </form>
  );
}
