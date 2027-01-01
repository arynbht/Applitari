import { useEffect, useState, type ReactNode } from "react";
import { allPlaces, type Place } from "@/data/facts";
import { everySearch, savedSearches, type EverySearch } from "@/data/searches";
import { savedPerson } from "@/data/settings";
import {
  finishStart,
  isPart,
  openJobs,
  openPart,
  PARTS,
  startNow,
  typedBefore,
  type Part,
  type Start,
} from "@/data/start";
import type { Search } from "@/domain/posting";
import type { Resume } from "@/domain/resume";
import type { Native } from "@/native/native";
import { sentence, useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { ClaudePart } from "./claude-part";
import { JobsPart } from "./jobs-part";
import { PART_WORDS } from "./parts";
import { ProofPart } from "./proof-part";
import styles from "./start.module.css";
import { WorkPart } from "./work-part";
import { YouPart } from "./you-part";

async function load({ db }: Native) {
  const [start, typed, person, places, searches, every, open] = await Promise.all([
    startNow(db),
    typedBefore(db),
    savedPerson(db),
    allPlaces(db),
    savedSearches(db),
    everySearch(db),
    openJobs(db),
  ]);
  return { start, typed, person, places, searches, every, open };
}

/** What every part is given. */
export interface PartProps {
  start: Start;
  typed: Awaited<ReturnType<typeof typedBefore>>;
  person: Resume["person"];
  places: Place[];
  searches: Search[];
  every: EverySearch;
  /** How many jobs are open. */
  open: number;
  /** Goes to the next part, or back to Today from the last one. */
  onDone: () => void;
  /** The same without having done this one, as a button. */
  skip: ReactNode;
}

const PART: Record<Part, { title: string; more: string; Body: (props: PartProps) => ReactNode }> = {
  you: {
    title: "First, who you are.",
    more: "Applitari finds jobs, holds each one up against what you can show, and makes a résumé for it. Nothing goes out before you say yes, and everything here can wait.",
    Body: YouPart,
  },
  claude: {
    title: "Claude does the reading.",
    more: "Applitari asks the Claude Code on your own computer, signed in as you, to read postings and word your résumé.",
    Body: ClaudePart,
  },
  proof: {
    title: "What have you done?",
    more: "Write it down once, as plain facts. Each job gets the ones that fit it, and nothing you didn’t say.",
    Body: ProofPart,
  },
  work: {
    title: "What work do you want?",
    more: "Each morning Applitari looks for jobs that fit this. You can change it, or add more searches, on Jobs.",
    Body: WorkPart,
  },
  jobs: {
    title: "Find a first job.",
    more: "Look for some now, or paste a posting you came across.",
    Body: JobsPart,
  },
};

/** The first start, one part at a time. Without a part it opens where the person was last. */
export function StartScreen({ part }: { part: string | null }) {
  const { native } = useApp();
  const { data, problem } = useLoad(load);
  const { run, problem: unkept } = useAct();
  const [lost, setLost] = useState<string | null>(null);
  const shown = data && (isPart(part) ? part : data.start.at);

  useEffect(() => {
    if (shown) openPart(native.db, shown).catch((error: unknown) => setLost(sentence(error)));
  }, [native, shown]);

  if (!data || !shown) return <PageTop here="today" title={problem ? "This didn’t load." : ""} more={problem} />;

  const { title, more, Body } = PART[shown];
  const next = data.start.leading ? PARTS[PARTS.indexOf(shown) + 1] : undefined;
  const toToday = async () => {
    if (await run(({ db }) => finishStart(db))) window.location.hash = linkTo("today");
  };
  const onDone = () => {
    if (next) window.location.hash = linkTo("start", next);
    else void toToday();
  };

  return (
    <>
      <PageTop
        here="today"
        above={<Parts shown={shown} left={data.start.left} />}
        title={title}
        more={more}
        beside={
          <Button className={styles.later} onClick={() => void toToday()}>
            {data.start.leading ? "Finish later" : "Back to Today"}
          </Button>
        }
      >
        <Problem>{unkept ?? lost ?? problem}</Problem>
      </PageTop>
      <div className="band">
        <Body
          key={shown}
          {...data}
          onDone={onDone}
          skip={
            <Button look="text" className={styles.skip} onClick={onDone}>
              {next ? "Skip this for now" : "Go to Today"}
            </Button>
          }
        />
      </div>
    </>
  );
}

/** On a phone the row is wider than the window, so the open part is brought into it. */
const bringIn = (open: HTMLAnchorElement | null) => open?.scrollIntoView({ block: "nearest", inline: "center" });

function Parts({ shown, left }: { shown: Part; left: Part[] }) {
  return (
    <nav aria-label="Setting up" className={styles.parts}>
      <ol>
        {PARTS.map((part) => (
          <li key={part}>
            <a
              href={linkTo("start", part)}
              aria-current={part === shown ? "step" : undefined}
              ref={part === shown ? bringIn : undefined}
            >
              <b>{PART_WORDS[part].name}</b>
              <span>{left.includes(part) ? "Not yet" : "Done"}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
