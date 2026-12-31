import { useState, type SyntheticEvent } from "react";
import { removeSearch, saveSearch } from "@/data/searches";
import type { Search } from "@/domain/posting";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { SelectField, TextArea, TextField } from "@/ui/field";
import { formText, linesOf } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./jobs.module.css";

type Where = "anywhere" | "remote" | "both" | "places";

function whereOf(search: Search | null): Where {
  if (!search) return "remote";
  if (search.places.length === 0) return search.remote ? "remote" : "anywhere";
  return search.remote ? "both" : "places";
}

function yearly(typed: string): number | null {
  const bare = typed.replace(/[$,\s]/g, "");
  if (!bare) return null;
  if (!/^\d+$/.test(bare)) throw new Error("Write the least pay as a yearly amount, such as 120,000.");
  return Number(bare);
}

function placesFor(where: Where, typed: string): string[] {
  if (where === "anywhere" || where === "remote") return [];
  const places = linesOf(typed);
  if (places.length === 0) throw new Error("Write at least one place, or choose another answer under Where.");
  return places;
}

/** React's own autoFocus runs before the window opens, which then puts the focus on Close. */
const startsHere = (box: HTMLInputElement | null) => box?.setAttribute("autofocus", "");

interface Props {
  /** The search to change, or nothing for a new one. */
  search: Search | null;
  /** The person's last search can only be changed. */
  only: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
  onPaste: () => void;
}

export function SearchDialog({ search, only, onClose, onSaved, onPaste }: Props) {
  const { run, busy, problem } = useAct();
  const [where, setWhere] = useState(whereOf(search));

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const text = formText(event);
    let id = "";
    const saved = await run(async (n) => {
      id = await saveSearch(n, {
        id: search?.id ?? null,
        name: text("name"),
        titles: linesOf(text("titles")),
        places: placesFor(where, text("places")),
        remote: where === "remote" || where === "both",
        minPay: yearly(text("minPay")),
      });
    });
    if (saved) onSaved(id);
  }

  async function remove(id: string) {
    if (await run((n) => removeSearch(n, id))) onClose();
  }

  return (
    <Dialog title={search ? "Change this search" : "Add a search"} onClose={onClose}>
      <form className={styles.form} onSubmit={(event) => void save(event)}>
        <TextField
          label="Name"
          name="name"
          defaultValue={search?.name}
          placeholder="Backend jobs near home"
          ref={startsHere}
        />
        <TextArea
          label="Job titles"
          name="titles"
          rows={3}
          defaultValue={search?.titles.join("\n")}
          hint="One on each line. A title needs one of them. With remote jobs, Himalayas is asked for these words too. Empty means any title at the companies you follow."
        />
        <SelectField
          label="Where"
          name="where"
          value={where}
          onChange={(event) => setWhere(event.currentTarget.value as Where)}
        >
          <option value="remote">Remote only</option>
          <option value="both">Remote, or in the places I name</option>
          <option value="places">Only in the places I name</option>
          <option value="anywhere">Anywhere</option>
        </SelectField>
        {where === "both" || where === "places" ? (
          <TextArea
            label="Places"
            name="places"
            rows={2}
            defaultValue={search?.places.join("\n")}
            hint="One on each line, such as Portland."
          />
        ) : null}
        <TextField
          label="Least pay a year"
          name="minPay"
          inputMode="numeric"
          defaultValue={search?.minPay?.toLocaleString("en-US")}
          hint="In dollars, such as 120,000. A job that gives no yearly pay in dollars is still shown."
        />
        <Problem>{problem}</Problem>
        <div className={styles.save}>
          <Button look="main" type="submit" disabled={busy}>
            {search ? "Save" : "Add it"}
          </Button>
          {search ? null : (
            <Button look="text" onClick={onPaste}>
              Paste one job instead
            </Button>
          )}
          {search && !only ? (
            <Button look="text" onClick={() => void remove(search.id)} disabled={busy}>
              Remove this search
            </Button>
          ) : null}
        </div>
      </form>
    </Dialog>
  );
}
