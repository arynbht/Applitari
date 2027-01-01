import { useState } from "react";
import { createPortal } from "react-dom";
import type { VersionForJob } from "@/data/versions";
import { capital, count } from "@/domain/words";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import { suggestVersion, type Suggestion } from "@/work/suggest-version";
import styles from "./start-from.module.css";

interface Props {
  jobId: string;
  versions: VersionForJob[];
  /** The version the résumé started from, when there is a résumé and it did. */
  from: string | null;
  /** Some line's words were changed, and starting again replaces them. */
  reworded: boolean;
  busy: boolean;
  /** Called with a version, or null for facts picked for this job. */
  onStart: (from: string | null) => void;
}

/** A button, and a window to choose which version a job's résumé starts from. */
export function StartFrom({ onStart, busy, ...shown }: Props) {
  const [open, setOpen] = useState(false);
  // Kept here, so that closing the window doesn't throw away an answer that cost a question.
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={busy}>
        Choose a version
      </Button>
      {/* Outside the blue field, whose button colours would reach into the window. */}
      {open
        ? createPortal(
            <Choices
              {...shown}
              suggestion={suggestion}
              onSuggested={setSuggestion}
              onClose={() => setOpen(false)}
              onStart={(from) => {
                setOpen(false);
                onStart(from);
              }}
            />,
            document.body,
          )
        : null}
    </>
  );
}

interface ChoicesProps extends Omit<Props, "busy"> {
  suggestion: Suggestion | null;
  onSuggested: (suggestion: Suggestion) => void;
  onClose: () => void;
}

function Choices({ jobId, versions, from, reworded, suggestion, onSuggested, onClose, onStart }: ChoicesProps) {
  const { run, busy, problem } = useAct();
  const canCompare = versions.filter((v) => v.facts > 0).length > 1;

  return (
    <Dialog title="Where should it start?" onClose={onClose}>
      <div className={styles.body}>
        <p>
          The résumé gets that version’s facts, in their own words.
          {reworded ? " They replace every line you changed." : ""}
        </p>
        <ul>
          {versions.map((version) => (
            <li key={version.id} className={styles.row}>
              <div className={styles.what}>
                <b>{version.name}</b>
                <p>{about(version, version.id === from)}</p>
                {suggestion?.id === version.id ? (
                  <p className={styles.suggested}>Claude suggests this one. {suggestion.reason}</p>
                ) : null}
              </div>
              <Button
                aria-label={`Start from ${version.name}`}
                onClick={() => onStart(version.id)}
                disabled={busy || version.facts === 0}
              >
                Start from this
              </Button>
            </li>
          ))}
          <li className={styles.row}>
            <div className={styles.what}>
              <b>Picked for this job</b>
              <p>A page chosen from all your facts, with what they ask for first.</p>
            </div>
            <Button aria-label="Start from facts picked for this job" onClick={() => onStart(null)} disabled={busy}>
              Start from this
            </Button>
          </li>
        </ul>
        <div className={styles.buttons}>
          {canCompare ? (
            <Button onClick={() => void run(async (n) => onSuggested(await suggestVersion(n, jobId)))} disabled={busy}>
              {busy ? "Claude is comparing them" : "Ask Claude which fits best"}
            </Button>
          ) : null}
          <a className={styles.link} href={linkTo("versions")} onClick={onClose}>
            Change your versions
          </a>
        </div>
        <p role="status" className="visually-hidden">
          {suggestion ? "Claude suggested a version." : ""}
        </p>
        <Problem>{problem}</Problem>
      </div>
    </Dialog>
  );
}

function about({ usual, facts, answers, asks }: VersionForJob, isStart: boolean): string {
  if (facts === 0) return "No facts in it yet.";
  const has = `${capital(count(facts))} ${facts === 1 ? "fact" : "facts"}`;
  const shows = asks > 0 ? `, showing ${count(answers)} of the ${count(asks)} things they ask for` : "";
  return [`${has}${shows}.`, usual ? "Your usual one." : "", isStart ? "This résumé started from it." : ""]
    .filter(Boolean)
    .join(" ");
}
