import { useState } from "react";
import { actsOf, ownRules, removeRule, takeBackAct, turnRule, type Act, type OwnRule } from "@/data/own-rules";
import { savedSearches } from "@/data/searches";
import { dayOf, longDay } from "@/domain/days";
import { ruleSaid, type Deed } from "@/domain/own-rules";
import type { Search } from "@/domain/posting";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { runOwnRules } from "@/work/own-rules";
import { RuleDialog } from "./rule-dialog";
import styles from "./rules.module.css";

const FIRST_SHOWN = 3;

async function load({ db }: Native) {
  const [rules, searches] = await Promise.all([ownRules(db), savedSearches(db)]);
  const acts = await Promise.all(rules.map((rule) => actsOf(db, rule.id)));
  return { rules: rules.map((rule, i) => ({ rule, acts: acts[i]! })), searches };
}

function headline(rules: OwnRule[]): string {
  if (rules.length === 0) return "No rules of your own yet.";
  const on = rules.filter((rule) => rule.on).length;
  const all = `${capital(count(rules.length))} ${rules.length === 1 ? "rule" : "rules"} of your own`;
  if (on === rules.length) return `${all}.`;
  return `${all}, ${on === 0 ? "none" : count(on)} turned on.`;
}

/** The person's own rules: what each says, what it did, and the way to take that back. */
export function RulesScreen() {
  const { data, problem } = useLoad(load);
  const [open, setOpen] = useState<OwnRule | "new" | null>(null);
  if (!data) return <PageTop here="settings" title={problem ? "Your rules didn’t load." : ""} more={problem} />;
  const { rules, searches } = data;
  const isOn = rules.some(({ rule }) => rule.on);

  return (
    <>
      <PageTop
        here="settings"
        above={
          <a className={styles.back} href={linkTo("settings")}>
            Back to Settings
          </a>
        }
        title={headline(rules.map(({ rule }) => rule))}
        more="They run every morning, within your limit of Claude questions, and do each thing to a job once. No rule ever approves, fills in or sends anything."
      >
        <div className={styles.top}>
          <Button look="main" onClick={() => setOpen("new")}>
            Add a rule
          </Button>
          {isOn ? <RunNow /> : null}
        </div>
      </PageTop>
      <div className="band">
        {rules.length === 0 ? (
          <Empty>
            Try: when a posting names a word you never want, skip it. Or: when an application had no answer for ten
            days, remind me to follow up.
          </Empty>
        ) : (
          <ul className={styles.rules} aria-label="Your rules">
            {rules.map(({ rule, acts }) => (
              <Rule key={rule.id} rule={rule} acts={acts} searches={searches} onChange={() => setOpen(rule)} />
            ))}
          </ul>
        )}
        <Problem>{problem}</Problem>
      </div>
      {open ? (
        <RuleDialog rule={open === "new" ? null : open} searches={searches} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}

function RunNow() {
  const { run, busy, problem } = useAct();
  const [note, setNote] = useState<string | null>(null);
  async function runThem() {
    setNote(null);
    await run(async (n) => {
      const { did, problems } = await runOwnRules(n);
      const done =
        did === 0 ? "Nothing to do for them now." : `${capital(count(did))} ${did === 1 ? "thing" : "things"} done.`;
      setNote([did === 0 && problems.length > 0 ? "Nothing was done." : done, ...problems].join(" "));
    });
  }
  return (
    <>
      <Button onClick={() => void runThem()} disabled={busy}>
        {busy ? "Running them" : "Run them now"}
      </Button>
      <p role="status">{note}</p>
      <Problem>{problem}</Problem>
    </>
  );
}

interface RuleProps {
  rule: OwnRule;
  acts: Act[];
  searches: Search[];
  onChange: () => void;
}

function Rule({ rule, acts, searches, onChange }: RuleProps) {
  const { run, busy, problem } = useAct();
  const [all, setAll] = useState(false);
  const search = searches.find((one) => one.id === rule.about)?.name ?? null;
  const said = ruleSaid(rule, search);
  const isGone = rule.when === "new_in_search" && rule.about !== "" && search === null;

  return (
    <li className={styles.rule}>
      <div className={styles.row}>
        <p>
          <b>{said}</b>
          {isGone ? <small>Its search is gone, so it does nothing. Change it or remove it.</small> : null}
          {rule.on ? null : <small>Turned off.</small>}
        </p>
        <span className={styles.choices}>
          <Button
            look="text"
            aria-label={`${rule.on ? "Turn off" : "Turn on"}: ${said}`}
            onClick={() => void run((n) => turnRule(n, rule.id, !rule.on))}
            disabled={busy}
          >
            {rule.on ? "Turn off" : "Turn on"}
          </Button>
          <Button look="text" aria-label={`Change: ${said}`} onClick={onChange}>
            Change
          </Button>
          <Button
            look="text"
            aria-label={`Remove: ${said}`}
            onClick={() => void run((n) => removeRule(n, rule.id))}
            disabled={busy}
          >
            Remove
          </Button>
        </span>
        <Problem>{problem}</Problem>
      </div>
      {acts.length > 0 ? (
        <ul className={styles.acts} aria-label={`What it did lately: ${said}`}>
          {(all ? acts : acts.slice(0, FIRST_SHOWN)).map((act) => (
            <Done key={`${act.jobId} ${act.did}`} ruleId={rule.id} act={act} />
          ))}
        </ul>
      ) : (
        <p className={styles.quiet}>It hasn’t done anything yet.</p>
      )}
      {!all && acts.length > FIRST_SHOWN ? (
        <Button look="text" className={styles.more} onClick={() => setAll(true)}>
          Show all {acts.length}
        </Button>
      ) : null}
    </li>
  );
}

const DID: Record<Deed, string> = {
  read: "Read",
  resume: "Made the résumé for",
  answers: "Drafted answers for",
  first: "Put first on Today:",
  skip: "Skipped",
  follow_up: "Reminded you of",
};

function Done({ ruleId, act }: { ruleId: string; act: Act }) {
  const { run, busy, problem } = useAct();
  const { jobId, company, title, did, problem: failed } = act;
  const undo = did === "skip" ? "Bring it back" : "Take it back";
  const words = failed ? `It couldn’t: ${failed}` : `${DID[did]} ${company}.`;
  return (
    <li>
      <span>
        {words}
        <small>
          <a href={linkTo("jobs", jobId)}>
            {title}
            {failed ? ` at ${company}` : ""}
          </a>
          , {longDay(dayOf(act.at))}
          {act.takenBack ? ". Taken back." : ""}
        </small>
      </span>
      {act.canTakeBack ? (
        <Button
          look="text"
          aria-label={`${undo}: ${company}`}
          onClick={() => void run((n) => takeBackAct(n, ruleId, jobId, did))}
          disabled={busy}
        >
          {undo}
        </Button>
      ) : null}
      <Problem>{problem}</Problem>
    </li>
  );
}
