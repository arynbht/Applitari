import type { Gap, GuideStart } from "@/data/today";
import { plural } from "@/domain/words";
import { linkTo } from "@/ui/route";
import styles from "./next-skill.module.css";

interface Props {
  wanted: Gap[];
  starts: GuideStart[];
  chosen: string | null;
  choose: (skill: string) => void;
}

/** The gaps in all the open jobs, so an hour of study goes where most of them ask. */
export function NextSkill({ wanted, starts, chosen, choose }: Props) {
  if (wanted.length === 0) {
    return (
      <section>
        <h2 className={styles.title}>What to learn next</h2>
        <p>You can show everything your open jobs ask for.</p>
      </section>
    );
  }
  const most = wanted[0]?.jobs ?? 1;
  const guide = starts.find((g) => g.skill === chosen);
  return (
    <section>
      <h2 className={styles.title}>
        What to learn next <small>open jobs that ask for it</small>
      </h2>
      <div className={styles.both}>
        <div>
          {wanted.slice(0, 5).map((gap) => (
            <button
              key={gap.skill}
              type="button"
              className={styles.skill}
              aria-pressed={gap.skill === chosen}
              onClick={() => choose(gap.skill)}
            >
              <span>{gap.skill}</span>
              <i>
                <u style={{ width: `${(gap.jobs / most) * 100}%` }} />
              </i>
              <em>{plural(gap.jobs, "job")}</em>
            </button>
          ))}
        </div>
        {guide ? (
          <ul className={styles.plan}>
            {guide.read ? (
              <li>
                <b>Read</b> {guide.read}
              </li>
            ) : null}
            {guide.practise ? (
              <li>
                <b>Practise</b> {guide.practise}
              </li>
            ) : null}
            <li>
              <b>Make</b> {guide.make}
            </li>
            <li className={styles.go}>
              <a href={linkTo("learn", guide.skill)}>Open your guide</a>
            </li>
          </ul>
        ) : chosen ? (
          <p>
            No guide for {chosen} yet. It takes about a minute to make one from a book and a course that exist.{" "}
            <a href={linkTo("learn", chosen)}>Build a guide</a>
          </p>
        ) : null}
      </div>
    </section>
  );
}
