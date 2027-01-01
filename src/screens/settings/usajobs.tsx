import { useId, useState, type SyntheticEvent } from "react";
import { forgetUsajobsAccess, saveUsajobsAccess, usajobsAccess } from "@/data/usajobs";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./settings.module.css";

const ASK_FOR_A_KEY = "https://developer.usajobs.gov/apirequest/";

/** Only whether there is a key. Once saved it is never shown again. */
const load = async ({ db }: Native) => (await usajobsAccess(db)) !== null;

export function Usajobs() {
  const id = useId();
  const { data: hasKey, problem: unread } = useLoad(load);
  const { run, busy, problem } = useAct();
  const [note, setNote] = useState<string | null>(null);

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const typed = { email: said("usajobs-email"), key: said("usajobs-key") };
    setNote(null);
    if (await run((native) => saveUsajobsAccess(native, typed))) {
      setNote("Your key is saved. The next look asks USAJOBS for the titles in your searches.");
    }
  }

  async function forget() {
    setNote(null);
    if (await run(forgetUsajobsAccess)) setNote("Your key is gone. The jobs it found stay.");
  }

  return (
    <section className={styles.part} aria-labelledby={id}>
      <h2 id={id}>US government jobs</h2>
      <p>
        {hasKey
          ? "Applitari asks USAJOBS, the US government’s own list, with your key."
          : "USAJOBS, the US government’s own list, answers only to a key. A key is free."}
      </p>
      {hasKey === false ? (
        <>
          <ol className={styles.steps}>
            <li>
              Ask for a key on USAJOBS’ page.{" "}
              <Button look="text" onClick={() => void run((native) => native.openUrl(ASK_FOR_A_KEY))} disabled={busy}>
                Open the page
              </Button>
            </li>
            <li>They email you the key. Paste it here, with the email address you gave them.</li>
          </ol>
          <form className={styles.form} onSubmit={(event) => void save(event)}>
            <TextField label="Email you asked with" name="usajobs-email" inputMode="email" autoComplete="email" />
            <TextField
              label="USAJOBS key"
              name="usajobs-key"
              type="password"
              autoComplete="off"
              hint="It is kept on this computer, sent only to USAJOBS, and left out of your export."
            />
            <div className={styles.buttons}>
              <Button type="submit" disabled={busy}>
                Save the key
              </Button>
            </div>
          </form>
        </>
      ) : null}
      {hasKey ? (
        <div className={styles.buttons}>
          <Button onClick={() => void forget()} disabled={busy}>
            Forget the key
          </Button>
        </div>
      ) : null}
      <p role="status" className={styles.status}>
        {note}
      </p>
      <Problem>{problem ?? unread}</Problem>
      <p className={styles.sub}>USAJOBS doesn’t run or endorse Applitari.</p>
    </section>
  );
}
