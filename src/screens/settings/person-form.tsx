import { useId, useState, type SyntheticEvent } from "react";
import { everySearch, saveCountry } from "@/data/searches";
import { savedPerson, savePerson } from "@/data/settings";
import { countries } from "@/domain/country";
import type { Resume } from "@/domain/resume";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { SelectField, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./settings.module.css";

type Person = Resume["person"];

const load = async ({ db }: Native) => ({ person: await savedPerson(db), country: (await everySearch(db)).country });

/** The saved links and one empty row for the next. */
const linkRows = (links: Person["links"]) => [...links, { label: "", url: "" }];

function typedPerson(said: (name: string) => string, rows: number): Person {
  return {
    name: said("name"),
    headline: said("headline"),
    email: said("email"),
    phone: said("phone"),
    place: said("place"),
    links: Array.from({ length: rows }, (_, i) => ({ label: said(`label-${i}`), url: said(`url-${i}`) })),
  };
}

export function PersonForm() {
  const id = useId();
  const { data, problem: unread } = useLoad(load);
  const person = data?.person;
  const { run, busy, problem } = useAct();
  const [saved, setSaved] = useState(false);

  async function save(event: SyntheticEvent<HTMLFormElement>, rows: number) {
    const said = formText(event);
    const typed = typedPerson(said, rows);
    const country = said("country");
    setSaved(
      await run(async (native) => {
        await savePerson(native, typed);
        if (country !== data?.country) await saveCountry(native, country);
      }),
    );
  }

  return (
    <section className={styles.part} aria-labelledby={id}>
      <h2 id={id}>Your details</h2>
      {person ? (
        <form
          className={styles.form}
          onSubmit={(e) => void save(e, linkRows(person.links).length)}
          onChange={() => setSaved(false)}
        >
          {/* Filled again when what is saved changes. */}
          <Fields key={JSON.stringify(data)} person={person} country={data.country} />
          <p className={styles.sub}>A change here takes back your yes on applications that haven’t gone out.</p>
          <div className={styles.buttons}>
            <Button look="main" type="submit" disabled={busy}>
              Save your details
            </Button>
          </div>
          <p role="status" className={styles.status}>
            {saved ? "Your details are saved." : null}
          </p>
          <Problem>{problem}</Problem>
        </form>
      ) : null}
      <Problem>{unread}</Problem>
    </section>
  );
}

function Fields({ person, country }: { person: Person; country: string }) {
  return (
    <>
      <TextField label="Name" name="name" autoComplete="name" defaultValue={person.name} />
      <TextField label="Headline" name="headline" defaultValue={person.headline} />
      <TextField label="Email" name="email" inputMode="email" autoComplete="email" defaultValue={person.email} />
      <TextField
        label="Phone"
        name="phone"
        inputMode="tel"
        autoComplete="tel"
        defaultValue={person.phone}
        hint="Start with + and your country’s code if you apply in other countries."
      />
      <TextField
        label="Place"
        name="place"
        defaultValue={person.place}
        hint="As you want it on a résumé: the town, and the region or the country."
      />
      <SelectField
        label="Country you are in"
        name="country"
        autoComplete="country"
        defaultValue={country}
        hint="Dates, money and a résumé’s paper size follow it. So do the remote jobs Himalayas is asked for."
      >
        <option value="">Not said, so this computer’s</option>
        {countries().map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </SelectField>
      {linkRows(person.links).map((link, i) => (
        <div key={i} className={styles.link}>
          <TextField label={`Link ${i + 1} name`} name={`label-${i}`} defaultValue={link.label} />
          <TextField label={`Link ${i + 1} address`} name={`url-${i}`} inputMode="url" defaultValue={link.url} />
        </div>
      ))}
      <p className={styles.sub}>Save to get another empty link. Clear both boxes of a link to take it out.</p>
    </>
  );
}
