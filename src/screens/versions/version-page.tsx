import { useCallback, useState, type SyntheticEvent } from "react";
import type { Fact } from "@/data/facts";
import { versionAsResume } from "@/data/resumes";
import {
  copyVersion,
  deleteVersion,
  leaveOutOfVersion,
  makeUsual,
  moveInVersion,
  putInVersion,
  readVersion,
  renameVersion,
  type Version,
  type VersionPlace,
} from "@/data/versions";
import { resumeFileName } from "@/domain/resume";
import { capital, count, span } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import styles from "./versions.module.css";

/** One version: which facts are in it, and in what order. */
export function VersionPage({ id }: { id: string }) {
  const { data: version, problem } = useLoad(useCallback(({ db }: Native) => readVersion(db, id), [id]));

  if (version === undefined)
    return <PageTop here="proof" title={problem ? "The version didn’t load." : ""} more={problem} />;
  if (version === null) return <NoVersion />;

  const noFacts = version.places.length === 0;
  return (
    <>
      <PageTop
        here="proof"
        above={
          <a className={styles.back} href={linkTo("versions")}>
            Your versions
          </a>
        }
        title={`${version.name}.`}
        more={`${howMany(version)} ${version.usual ? "It is your usual one." : ""}`}
      >
        <Actions version={version} />
      </PageTop>
      <div className={`band ${styles.places}`}>
        {noFacts ? (
          <Empty
            action={
              <a className={styles.back} href={linkTo("proof")}>
                Go to My proof
              </a>
            }
          >
            There is nothing to choose from yet. Write down a few things you did first.
          </Empty>
        ) : (
          <p className={styles.quiet}>
            Tick the facts to put on it. Places keep the order of a résumé, newest first, and you set the order of the
            facts under each.
          </p>
        )}
        {version.places.map((place) => (
          <PlaceChoices key={place.id} versionId={id} place={place} />
        ))}
      </div>
      <Problem>{problem}</Problem>
    </>
  );
}

function NoVersion() {
  return (
    <>
      <PageTop here="proof" title="That version isn’t here." />
      <div className="band">
        <Empty
          action={
            <a className={styles.back} href={linkTo("versions")}>
              See your versions
            </a>
          }
        >
          It may have been deleted. Résumés that started from it are still there.
        </Empty>
      </div>
    </>
  );
}

/** What a page usually holds, as the app picks it. */
const ONE_PAGE = 14;

function howMany({ facts }: Version): string {
  if (facts === 0) return "No facts in it yet.";
  const has = `${capital(count(facts))} ${facts === 1 ? "fact" : "facts"}.`;
  return facts > ONE_PAGE ? `${has} That is likely more than one page.` : has;
}

function Actions({ version }: { version: Version }) {
  const { run, busy, problem } = useAct();
  const [asking, setAsking] = useState<"name" | "delete" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { id, name, usual, facts } = version;
  const close = () => setAsking(null);

  async function download() {
    setNote(null);
    await run(async (n) => {
      const resume = await versionAsResume(n.db, id);
      if (!resume) return;
      const { makePdf } = await import("@/screens/resume/download");
      setNote(`Saved as ${await n.saveFile(resumeFileName(resume.person.name, name), await makePdf(resume))}.`);
    });
  }

  async function copy() {
    let made = "";
    if (await run(async (n) => (made = await copyVersion(n, version)))) window.location.hash = linkTo("versions", made);
  }

  return (
    <>
      <div className={styles.buttons}>
        {usual ? null : (
          <Button look="main" onClick={() => void run((n) => makeUsual(n, id))} disabled={busy}>
            Make it the usual one
          </Button>
        )}
        <Button onClick={() => void download()} disabled={busy || facts === 0}>
          Download the PDF
        </Button>
        <Button onClick={() => setAsking("name")} disabled={busy}>
          Rename
        </Button>
        <Button onClick={() => void copy()} disabled={busy}>
          Copy
        </Button>
        <Button onClick={() => setAsking("delete")} disabled={busy}>
          Delete
        </Button>
      </div>
      <p role="status" className={styles.note}>
        {note}
      </p>
      <Problem>{problem}</Problem>
      {asking === "name" ? <Rename version={version} onClose={close} /> : null}
      {asking === "delete" ? <Delete version={version} onClose={close} /> : null}
    </>
  );
}

function Rename({ version, onClose }: { version: Version; onClose: () => void }) {
  const { run, busy, problem } = useAct();
  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const name = formText(event)("name");
    if (await run((n) => renameVersion(n, version.id, name))) onClose();
  }
  return (
    <Dialog title="Rename this version" onClose={onClose}>
      <form className={styles.form} onSubmit={(event) => void save(event)}>
        <TextField label="Name" name="name" required maxLength={60} defaultValue={version.name} />
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          Save the name
        </Button>
      </form>
    </Dialog>
  );
}

function Delete({ version, onClose }: { version: Version; onClose: () => void }) {
  const { run, busy, problem } = useAct();
  async function remove() {
    if (await run((n) => deleteVersion(n, version.id))) window.location.hash = linkTo("versions");
  }
  return (
    <Dialog title={`Delete “${version.name}”?`} onClose={onClose}>
      <div className={styles.form}>
        <p>Your facts stay in My proof, and résumés that started from it stay as they are.</p>
        <Problem>{problem}</Problem>
        <div className={styles.buttons}>
          <Button look="main" onClick={() => void remove()} disabled={busy}>
            Delete it
          </Button>
          <Button autoFocus onClick={onClose}>
            Keep it
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function PlaceChoices({ versionId, place }: { versionId: string; place: VersionPlace }) {
  const act = useAct();
  const when = [place.role, span(place.started, place.ended)].filter(Boolean).join(". ");
  return (
    <section aria-label={place.name}>
      <header className={styles.head}>
        <h2>{place.name}</h2>
        {when ? <p>{when}</p> : null}
      </header>
      <ul>
        {place.inIt.map((fact, i) => (
          <FactChoice
            key={fact.id}
            versionId={versionId}
            fact={fact}
            act={act}
            at={{ first: i === 0, last: i === place.inIt.length - 1 }}
          />
        ))}
        {place.others.map((fact) => (
          <FactChoice key={fact.id} versionId={versionId} fact={fact} act={act} at={null} />
        ))}
      </ul>
      <Problem>{act.problem}</Problem>
    </section>
  );
}

interface FactChoiceProps {
  versionId: string;
  fact: Fact;
  act: ReturnType<typeof useAct>;
  /** Where it is among the facts of its place, or null when it isn't in the version. */
  at: { first: boolean; last: boolean } | null;
}

function FactChoice({ versionId, fact, act: { run, busy }, at }: FactChoiceProps) {
  const turn = () =>
    void run((n) => (at ? leaveOutOfVersion(n, versionId, fact.id) : putInVersion(n, versionId, fact.id)));
  const move = (way: "up" | "down") => void run((n) => moveInVersion(n, versionId, fact.id, way));
  return (
    <li className={at ? styles.fact : `${styles.fact} ${styles.out}`}>
      <label className={styles.tick}>
        {/* Never disabled: a box that is would lose the keyboard. */}
        <input type="checkbox" checked={at !== null} onChange={() => (busy ? undefined : turn())} />
        <span>{fact.text}</span>
      </label>
      {at && !(at.first && at.last) ? (
        <span className={styles.moves}>
          <Button
            look="text"
            aria-label={`Move up: ${fact.text}`}
            aria-disabled={at.first}
            onClick={() => (busy || at.first ? undefined : move("up"))}
          >
            Up
          </Button>
          <Button
            look="text"
            aria-label={`Move down: ${fact.text}`}
            aria-disabled={at.last}
            onClick={() => (busy || at.last ? undefined : move("down"))}
          >
            Down
          </Button>
        </span>
      ) : null}
    </li>
  );
}
