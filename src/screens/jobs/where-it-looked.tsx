import { useState, type MouseEvent } from "react";
import type { DaysLook, LookedAt, LeftOutWhy } from "@/data/looks";
import { personCountry } from "@/domain/country";
import { dayInWords, localDay } from "@/domain/dates";
import { isList, LISTS } from "@/domain/lists";
import { count, list, plural } from "@/domain/words";
import { useAct, useApp } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import { lookNow } from "@/work/morning";
import styles from "./look.module.css";

const WHY: [LeftOutWhy, string][] = [
  ["no_fit", "Didn’t fit any of your searches"],
  ["same", "Were the same job in a second place"],
  ["seen", "You had already seen or skipped"],
  ["never", "Were from companies you said never to show"],
  ["closed", "Closed since"],
];
const MOST_TITLES = 3;
const WITH_A_KEY = "With a key in Settings it asks USAJOBS too.";
const IN_SWEDEN = "It asks Platsbanken, the public employment service’s own list, for them too.";

function whenOf(day: string, latest: string, now: Date): string {
  if (day !== localDay(now)) {
    const words = dayInWords(day, now);
    return words === "yesterday" ? words : `on ${words}`;
  }
  return new Date(latest).getHours() < 12 ? "this morning" : "today";
}

type Source = DaysLook["sources"][number];

function companiesNote({ asked, unfollowed }: Source): string {
  const others = `${count(unfollowed)} you no longer follow`;
  if (asked.length > 0)
    return `${plural(asked.length, "company", "companies")}, their own pages${unfollowed > 0 ? `, and ${others}` : ""}`;
  return unfollowed > 0
    ? `None now. It looked at ${others}`
    : "None now. It only looked whether jobs you found before are still open";
}

function noteOf(from: Source): string {
  const { source, asked } = from;
  if (!isList(source)) return companiesNote(from);
  const { what } = LISTS[source];
  if (asked.length === 0) return what;
  const more = asked.length - MOST_TITLES;
  return `${what}. Asked for ${list(more > 1 ? [...asked.slice(0, MOST_TITLES), `${count(more)} more titles`] : asked)}`;
}

function SourceName({ source }: Source) {
  const { native } = useApp();
  if (!isList(source)) return "Companies you follow";
  const { name, home } = LISTS[source];
  const open = (event: MouseEvent) => {
    event.preventDefault();
    void native.openUrl(home);
  };
  return (
    <a href={home} onClick={open}>
      {name}
    </a>
  );
}

/** Only the places that were really looked at, with how many postings each had. */
export function WhereItLooked({ look }: { look: DaysLook | null }) {
  const { native, changed } = useApp();
  const { run, busy, problem } = useAct();
  const latest = look?.sources
    .map((source) => source.at)
    .sort()
    .at(-1);
  return (
    <section aria-labelledby="looked">
      <h2 id="looked">
        {look && latest ? `Where it looked ${whenOf(look.day, latest, native.now())}` : "Where it looks"}
      </h2>
      {look ? (
        <ul className={styles.lines}>
          {look.sources.map((source) => (
            <li key={source.source}>
              <span>
                <SourceName {...source} />
                <small>{noteOf(source)}</small>
                {source.problem ? <small className={styles.wrong}>{source.problem}</small> : null}
              </span>
              <b>{look.postings.filter((posting) => posting.source === source.source).length}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          Each morning it reads the careers pages of the companies you follow, and asks Himalayas, a public list of
          remote jobs, for the job titles in your searches. {personCountry() === "SE" ? IN_SWEDEN : WITH_A_KEY}
        </p>
      )}
      {native.sample ? null : (
        <Button look="text" onClick={() => void run((n) => lookNow(n, changed))} disabled={busy}>
          {busy ? "Looking" : look ? "Look again now" : "Look now"}
        </Button>
      )}
      <Problem>{problem}</Problem>
    </section>
  );
}

/** Every posting that was found and isn't shown, counted by the reason. */
export function LeftOut({ postings }: { postings: LookedAt[] }) {
  const [open, setOpen] = useState(false);
  const left = postings.filter((posting) => posting.why !== null);
  const shown = postings.length - left.length;
  const reasons = WHY.map(([why, words]) => ({ words, left: left.filter((posting) => posting.why === why) })).filter(
    (reason) => reason.left.length > 0,
  );
  return (
    <section aria-labelledby="left-out">
      <h2 id="left-out">What it left out</h2>
      <p>
        {postings.length === 0
          ? "It found no jobs to choose from."
          : `It found ${plural(postings.length, "job")} and shows you ${count(shown)}.`}
      </p>
      <ul className={styles.lines}>
        {reasons.map((reason) => (
          <li key={reason.words}>
            <span>{reason.words}</span>
            <b>{reason.left.length}</b>
          </li>
        ))}
      </ul>
      {left.length > 0 ? (
        <Button look="text" onClick={() => setOpen(true)}>
          See the {left.length === 1 ? "one" : left.length}
        </Button>
      ) : null}
      {open ? (
        <Dialog title={`${plural(left.length, "job")} left out`} onClose={() => setOpen(false)}>
          {reasons.map((reason) => (
            <section key={reason.words} className={styles.reason}>
              <h3>{reason.words}</h3>
              <ul className={styles.lines}>
                {reason.left.map((posting, i) => (
                  <LeftOutJob key={i} posting={posting} />
                ))}
              </ul>
            </section>
          ))}
        </Dialog>
      ) : null}
    </section>
  );
}

/** One the app kept opens here. Any other opens where it was found. */
function LeftOutJob({ posting: { source, company, title, place, url, jobId } }: { posting: LookedAt }) {
  const { native } = useApp();
  const open = (event: MouseEvent) => {
    event.preventDefault();
    void native.openUrl(url);
  };
  const name = `${title} at ${company}`;
  return (
    <li>
      <span>
        {jobId ? (
          <a href={linkTo("jobs", jobId)}>{name}</a>
        ) : url ? (
          <a href={url} onClick={open}>
            {name}
          </a>
        ) : (
          name
        )}
        <small>{[place, isList(source) ? `On ${LISTS[source].name}` : ""].filter(Boolean).join(". ")}</small>
      </span>
    </li>
  );
}
