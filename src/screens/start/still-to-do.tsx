import { hideStart, startNow } from "@/data/start";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import { PART_WORDS } from "./parts";
import styles from "./still-to-do.module.css";

const load = ({ db }: Native) => startNow(db);

/** On Today, what the first start left undone, until the person hides it. */
export function StillToDo() {
  const { data: start, problem: unread } = useLoad(load);
  const { run, busy, problem } = useAct();
  if (!start?.shown) return <Problem>{unread}</Problem>;
  return (
    <section className={styles.left} aria-labelledby="still-to-do">
      <header>
        <h2 id="still-to-do">Still to set up</h2>
        <Button look="text" onClick={() => void run(({ db }) => hideStart(db))} disabled={busy}>
          Hide this
        </Button>
      </header>
      <ul>
        {start.left.map((part) => (
          <li key={part}>
            <div>
              <b>{PART_WORDS[part].name}</b>
              <p>{PART_WORDS[part].why}</p>
            </div>
            <a href={linkTo("start", part)}>{PART_WORDS[part].go}</a>
          </li>
        ))}
      </ul>
      <Problem>{problem}</Problem>
    </section>
  );
}
