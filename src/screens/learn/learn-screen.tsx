import { companiesAsking, guidesMade } from "@/data/guides";
import { gaps, type Gap } from "@/data/today";
import { dayOf } from "@/domain/days";
import { capital, count, list, plural } from "@/domain/words";
import type { Native } from "@/native/native";
import { useLoad } from "@/ui/app-context";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { GuidePage } from "./guide-page";
import styles from "./learn.module.css";

async function load({ db, now }: Native) {
  const today = dayOf(now());
  const [wanted, asking, guides] = await Promise.all([gaps(db), companiesAsking(db), guidesMade(db, today)]);
  return { wanted, asking, others: guides.filter((g) => !wanted.some((gap) => gap.skill === g.skill)) };
}

/** What to learn first and why, or with a skill in the address, the guide for it. */
export function LearnScreen({ id }: { id: string | null }) {
  const skill = id?.trim();
  return skill ? <GuidePage skill={skill} /> : <WhatToLearn />;
}

function WhatToLearn() {
  const { data, problem } = useLoad(load);
  if (!data) return <PageTop here="learn" title={problem ? "Learn didn’t load." : ""} more={problem} />;

  const [first] = data.wanted;
  if (!first) return <NothingToLearn guides={data.others} />;
  const asks = `${capital(count(first.jobs))} of your jobs ${first.jobs === 1 ? "asks" : "ask"} for it.`;

  return (
    <>
      <PageTop
        here="learn"
        title={`${first.skill} comes first. ${asks}`}
        more="Everything your open jobs ask for that you can’t show yet."
      />
      <div className="band">
        <ul>
          {data.wanted.map((gap, i) => (
            <GapRow
              key={gap.skill}
              id={`gap-${i}`}
              gap={gap}
              most={first.jobs}
              companies={data.asking.filter((a) => a.skill === gap.skill).map((a) => a.company)}
            />
          ))}
        </ul>
        <OtherGuides guides={data.others} />
        <Problem>{problem}</Problem>
      </div>
    </>
  );
}

interface GapRowProps {
  id: string;
  gap: Gap;
  most: number;
  companies: string[];
}

function GapRow({ id, gap, most, companies }: GapRowProps) {
  return (
    <li className={styles.gap}>
      <h2 id={id}>{gap.skill}</h2>
      <i className={styles.bar} aria-hidden="true">
        <u style={{ width: `${(gap.jobs / most) * 100}%` }} />
      </i>
      <span className={styles.jobs}>{plural(gap.jobs, "job")}</span>
      <a className={`${styles.link} ${styles.go}`} href={linkTo("learn", gap.skill)} aria-describedby={id}>
        {gap.hasGuide ? "Open your guide" : "Build a guide"}
      </a>
      <p className={styles.companies}>{list(companies)}</p>
    </li>
  );
}

type OtherGuide = Awaited<ReturnType<typeof guidesMade>>[number];

/** Guides for skills no open job is missing, so their questions can still be gone over. */
function OtherGuides({ guides }: { guides: OtherGuide[] }) {
  if (guides.length === 0) return null;
  return (
    <section className={styles.others}>
      <h2>Your other guides</h2>
      <ul>
        {guides.map(({ skill, finished, due }) => (
          <li key={skill} className={styles.other}>
            <a className={styles.link} href={linkTo("learn", skill)}>
              {skill}
            </a>
            <span>
              {finished ? "Finished." : "Not finished."} {due > 0 ? `${plural(due, "question")} to go over.` : ""}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function NothingToLearn({ guides }: { guides: OtherGuide[] }) {
  return (
    <>
      <PageTop here="learn" title="Nothing to learn right now." />
      <div className="band">
        <Empty
          action={
            <a className={styles.link} href={linkTo("jobs")}>
              Go to Jobs
            </a>
          }
        >
          You can show everything your open jobs ask for.
        </Empty>
        <OtherGuides guides={guides} />
      </div>
    </>
  );
}
