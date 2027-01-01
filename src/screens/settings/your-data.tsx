import { useId, useState, type SyntheticEvent } from "react";
import { clearDeleted, eraseAll, exportAll } from "@/data/settings";
import type { Native } from "@/native/native";
import { sentence, useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextField } from "@/ui/field";
import { Problem } from "@/ui/notice";
import styles from "./settings.module.css";

async function saveExport({ db, now, saveFile }: Native): Promise<string> {
  const text = JSON.stringify(await exportAll(db), null, 2);
  return saveFile(`applitari-${now().toISOString().slice(0, 10)}.json`, new TextEncoder().encode(text));
}

/** Why a step failed, as a full sentence, or null when it worked. */
const whyFailed = (step: Promise<void>): Promise<string | null> =>
  step.then(
    () => null,
    (error: unknown) => sentence(error).replace(/(?<![.!?])$/, "."),
  );

async function eraseRows({ db }: Native): Promise<void> {
  await eraseAll(db).catch((error: unknown) => {
    throw new Error(`Nothing was erased. ${sentence(error)}`);
  });
}

/** Once the rows are gone, each step is tried whatever happens to the other. */
async function eraseTheRest({ db, afterErase }: Native): Promise<void> {
  const file = await whyFailed(clearDeleted(db));
  const copies = await whyFailed(afterErase());
  const left = [
    file && "traces of them are still in the app’s file",
    copies && "older copies may still be on this computer",
  ].filter(Boolean);
  if (!left.length) return;
  const why = [file, copies].filter(Boolean).join(" ");
  throw new Error(`Your words are erased, but ${left.join(", and ")}. Press “Erase everything” to try again. ${why}`);
}

async function eraseEverything(native: Native): Promise<void> {
  await eraseRows(native);
  await eraseTheRest(native);
}

/** The way out: everything in one file, or everything gone. */
export function YourData() {
  const id = useId();
  const { run, busy, problem } = useAct();
  const [note, setNote] = useState<string | null>(null);
  const [erasing, setErasing] = useState(false);

  async function save() {
    setNote(null);
    await run(async (native) => setNote(`Saved as ${await saveExport(native)}`));
  }

  return (
    <section className={styles.part} aria-labelledby={id}>
      <h2 id={id}>Your data</h2>
      <p>The export is one JSON file with everything Applitari keeps about you, except the extension’s key.</p>
      <div className={styles.buttons}>
        <Button onClick={() => void save()} disabled={busy}>
          Export everything
        </Button>
        <Button
          onClick={() => {
            setNote(null);
            setErasing(true);
          }}
        >
          Erase everything
        </Button>
      </div>
      <p role="status" className={styles.status}>
        {note}
      </p>
      <Problem>{problem}</Problem>
      {erasing ? (
        <Erase
          onClose={() => setErasing(false)}
          onErased={() => {
            setErasing(false);
            setNote(
              "Everything is erased. Before you use the extension again, copy the new key and paste it into the extension.",
            );
          }}
        />
      ) : null}
    </section>
  );
}

function Erase({ onClose, onErased }: { onClose: () => void; onErased: () => void }) {
  const { run, busy, problem } = useAct();
  const [typed, setTyped] = useState("");
  const sure = typed.trim().toLowerCase() === "erase";

  async function erase(event: SyntheticEvent) {
    event.preventDefault();
    if (sure && (await run(eraseEverything))) onErased();
  }

  return (
    <Dialog title="Erase everything?" onClose={onClose}>
      <form className={styles.form} onSubmit={(e) => void erase(e)}>
        <p>
          Your details, proof, jobs, résumés, applications (sent ones too), guides, saved answers and settings are
          deleted. You can’t bring them back.
        </p>
        <p>Files already saved to your computer, such as résumés and exports, stay. So does the extension in Chrome.</p>
        <TextField
          label="Type “erase” to confirm"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
        />
        <Problem>{problem}</Problem>
        <div className={styles.buttons}>
          <Button look="main" type="submit" disabled={!sure || busy}>
            Erase everything
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
