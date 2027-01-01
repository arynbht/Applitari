import { useCallback, useId, useState, type SyntheticEvent } from "react";
import { jobsItFits, knownCompanies, saveRule, type OwnRule } from "@/data/own-rules";
import {
  checkedRule,
  DAYS,
  DEEDS,
  deedsFor,
  needsDays,
  needsWord,
  WHENS,
  type Deed,
  type RuleDraft,
  type When,
} from "@/domain/own-rules";
import type { Search } from "@/domain/posting";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { SelectField, TextField } from "@/ui/field";
import { Problem } from "@/ui/notice";
import styles from "./rules.module.css";

const NEW: RuleDraft = { when: "names_word", about: "", days: null, deed: "skip", reason: "" };
const USUAL_DAYS = 10;

const loadCompanies = ({ db }: Native) => knownCompanies(db);

interface Props {
  /** Null for a new one. */
  rule: OwnRule | null;
  searches: Search[];
  onClose: () => void;
}

/** A rule put together from short lists. Nothing to type but a word, a company or a reason. */
export function RuleDialog({ rule, searches, onClose }: Props) {
  const { run, busy, problem } = useAct();
  const { data: companies } = useLoad(loadCompanies);
  const [draft, setDraft] = useState<RuleDraft>(rule ?? NEW);
  const names = useId();
  const { when, about, days, deed, reason } = draft;
  const change = (part: Partial<RuleDraft>) => setDraft((old) => ({ ...old, ...part }));

  function changeWhen(next: When) {
    const deeds = deedsFor(next);
    change({
      when: next,
      about: "",
      days: needsDays(next) ? (days ?? USUAL_DAYS) : null,
      deed: deeds.includes(deed) ? deed : deeds[0]!,
    });
  }
  async function save(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await run((n) => saveRule(n, draft, rule?.id ?? null))) onClose();
  }

  return (
    <Dialog title={rule ? "Change this rule" : "Add a rule"} onClose={onClose}>
      <form className={styles.form} onSubmit={(event) => void save(event)}>
        <SelectField label="When" value={when} onChange={(e) => changeWhen(e.currentTarget.value as When)}>
          {WHENS.map(([is, said]) => (
            <option key={is} value={is}>
              {said}
            </option>
          ))}
        </SelectField>
        {when === "new_in_search" ? (
          <SelectField label="Which search" value={about} onChange={(e) => change({ about: e.currentTarget.value })}>
            <option value="">Any of them</option>
            {searches.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        ) : null}
        {needsWord(when) ? (
          <TextField
            label={when === "names_word" ? "The word" : "The company"}
            value={about}
            onChange={(e) => change({ about: e.target.value })}
            list={when === "at_company" ? names : undefined}
            hint={when === "names_word" ? "A word or a few words, as postings write them." : undefined}
          />
        ) : null}
        <datalist id={names}>
          {companies?.map((company) => (
            <option key={company} value={company} />
          ))}
        </datalist>
        {needsDays(when) ? (
          <SelectField
            label="How many days"
            value={String(days)}
            onChange={(e) => change({ days: Number(e.currentTarget.value) })}
          >
            {DAYS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </SelectField>
        ) : null}
        <SelectField label="Do" value={deed} onChange={(e) => change({ deed: e.currentTarget.value as Deed })}>
          {DEEDS.filter(([is]) => deedsFor(when).includes(is)).map(([is, said]) => (
            <option key={is} value={is}>
              {said}
            </option>
          ))}
        </SelectField>
        {deed === "skip" ? (
          <TextField
            label="Why"
            value={reason}
            onChange={(e) => change({ reason: e.target.value })}
            hint="It shows on every job it skips."
          />
        ) : null}
        <RightNow draft={draft} since={rule?.since} />
        <Problem>{problem}</Problem>
        <div className={styles.buttons}>
          <Button look="main" type="submit" disabled={busy}>
            {rule ? "Save the rule" : "Add the rule"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** How many jobs it would touch today, so a rule that is too wide shows before it is saved. */
function RightNow({ draft, since }: { draft: RuleDraft; since?: string }) {
  const { when, about, days, deed } = draft;
  const load = useCallback(
    async (native: Native) => {
      const typed = { when, about, days, deed, reason: "counting" };
      try {
        checkedRule(typed);
      } catch {
        return null;
      }
      return (await jobsItFits(native, typed, since ?? native.now().toISOString())).length;
    },
    [when, about, days, deed, since],
  );
  const { data: fits } = useLoad(load);
  const jobs = when === "no_answer" ? "application" : "job";
  const said =
    fits === 0
      ? `Right now that is no ${jobs}.`
      : `Right now that is ${count(fits ?? 0)} ${fits === 1 ? jobs : `${jobs}s`}.`;
  return (
    <p role="status" className={styles.quiet}>
      {fits === null || fits === undefined ? "" : capital(said)}
    </p>
  );
}
