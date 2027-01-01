import type { SyntheticEvent } from "react";
import { saveCountry } from "@/data/searches";
import { savePerson } from "@/data/settings";
import { forgetTyped } from "@/data/start";
import { countries } from "@/domain/country";
import { shortLink, type Resume } from "@/domain/resume";
import { webAddress } from "@/domain/web-address";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { SelectField, TextArea, TextField } from "@/ui/field";
import { formText, linesOf } from "@/ui/form";
import { Problem } from "@/ui/notice";
import type { PartProps } from "./start-screen";
import styles from "./start.module.css";
import { useTyped } from "./use-typed";

type Link = Resume["person"]["links"][number];

/** One link to a line. One that was there before keeps the name it was given. */
const linksFrom = (typed: string, before: Link[]): Link[] =>
  linesOf(typed).map((url) => before.find((link) => link.url === webAddress(url)) ?? { label: "", url });

export function YouPart({ person, every, typed: { you = {} }, onDone, skip }: PartProps) {
  const { run, busy, problem } = useAct();
  const typing = useTyped("you");

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const saved = await run(async (n) => {
      if (!said("name").trim()) throw new Error("Write your name, as it should stand on your résumé.");
      if (!/^\S+@\S+\.\S+$/.test(said("email").trim()))
        throw new Error("Write the email address employers should answer to.");
      await savePerson(n, {
        ...person,
        name: said("name"),
        email: said("email"),
        phone: said("phone"),
        place: said("place"),
        links: linksFrom(said("links"), person.links),
      });
      if (said("country") !== every.country) await saveCountry(n, said("country"));
      await forgetTyped(n.db, "you");
    });
    if (saved) onDone();
  }

  return (
    <form noValidate className={styles.form} onSubmit={(e) => void save(e)} onChange={typing.onChange}>
      <div className={styles.pair}>
        <TextField label="Name" name="name" autoComplete="name" defaultValue={you.name ?? person.name} />
        <TextField
          label="Email"
          name="email"
          inputMode="email"
          autoComplete="email"
          defaultValue={you.email ?? person.email}
        />
        <TextField
          label="Phone"
          name="phone"
          inputMode="tel"
          autoComplete="tel"
          defaultValue={you.phone ?? person.phone}
          hint="Only if you want it on your résumé."
        />
        <TextField
          label="Town"
          name="place"
          defaultValue={you.place ?? person.place}
          hint="As it should stand on your résumé."
        />
        <SelectField
          label="Country you are in"
          name="country"
          autoComplete="country"
          defaultValue={you.country ?? every.country}
          hint="Dates, money and a résumé’s paper size follow it. So do the remote jobs you are shown."
        >
          <option value="">Not said, so this computer’s</option>
          {countries().map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </SelectField>
      </div>
      <TextArea
        label="Links"
        name="links"
        rows={2}
        defaultValue={you.links ?? person.links.map((link) => shortLink(link.url)).join("\n")}
        hint="One on each line, such as your own page or a profile. Leave it empty if you have none."
      />
      <p className={styles.quiet}>It is kept in one file on this computer, and goes on what you send.</p>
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
