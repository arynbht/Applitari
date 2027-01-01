import { useState, type MouseEvent } from "react";
import { personCountry } from "@/domain/country";
import { officialSites } from "@/domain/official-sites";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import look from "./look.module.css";
import styles from "./jobs.module.css";

/** Links to where a government lists jobs itself. What is found there comes in by pasting it. */
export function OfficialSites() {
  const { run, problem } = useAct();
  const [all, setAll] = useState(false);
  const { own, others } = officialSites(personCountry());
  const everyone = all || own.length === 0;
  const open = (event: MouseEvent, url: string) => {
    event.preventDefault();
    void run((native) => native.openUrl(url));
  };
  return (
    <section className={styles.part} aria-labelledby="official">
      <h2 id="official">Official job sites</h2>
      <p>
        Applitari can’t look at these for you. Open one in your browser, and bring a job back with “Paste a posting”.
      </p>
      <ul className={look.lines}>
        {(everyone ? [...own, ...others] : own).map(({ name, what, url }) => (
          <li key={url}>
            <span>
              <a href={url} onClick={(event) => open(event, url)}>
                {name}
              </a>
              <small>{what}</small>
            </span>
          </li>
        ))}
      </ul>
      {everyone ? null : (
        <Button look="text" className={styles.more} onClick={() => setAll(true)}>
          Show other countries
        </Button>
      )}
      <Problem>{problem}</Problem>
    </section>
  );
}
