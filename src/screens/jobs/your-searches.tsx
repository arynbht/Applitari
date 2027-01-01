import { useState } from "react";
import type { Search } from "@/domain/posting";
import { whereAndPay, whichTitles } from "@/domain/searches";
import { Button } from "@/ui/button";
import { linkTo } from "@/ui/route";
import { EverySearchDialog } from "./every-search-dialog";
import styles from "./look.module.css";

export function YourSearches({ searches, onChange }: { searches: Search[]; onChange: (search: Search) => void }) {
  const [every, setEvery] = useState(false);
  return (
    <section aria-labelledby="searches">
      <h2 id="searches">Your searches</h2>
      <ul className={styles.lines}>
        {searches.map((search) => (
          <li key={search.id}>
            <span>
              {search.name}
              <small>{whichTitles(search)}</small>
              <small>{whereAndPay(search)}</small>
            </span>
            <Button look="text" aria-label={`Change ${search.name}`} onClick={() => onChange(search)}>
              Change
            </Button>
          </li>
        ))}
      </ul>
      <p className={styles.quiet}>Every search leaves out companies you said never to show.</p>
      <Button look="text" onClick={() => setEvery(true)}>
        Companies and country
      </Button>
      <p className={styles.quiet}>
        <a className={styles.other} href={linkTo("roles")}>
          See other kinds of work your proof would fit
        </a>
      </p>
      {every ? <EverySearchDialog onClose={() => setEvery(false)} /> : null}
    </section>
  );
}
