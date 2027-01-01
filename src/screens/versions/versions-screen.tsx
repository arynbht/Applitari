import { useState, type SyntheticEvent } from "react";
import { addVersion, allVersions, copyVersion, makeUsual, type FirstFacts, type Version } from "@/data/versions";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { SelectField, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { VersionPage } from "./version-page";
import styles from "./versions.module.css";

/** The person's résumé versions, or one of them. */
export function VersionsScreen({ id }: { id: string | null }) {
  return id === null ? <VersionList /> : <VersionPage id={id} />;
}

const load = ({ db }: Native) => allVersions(db);

const WHAT =
  "A version is a name and a choice of your facts, such as “Support” or “Data”. A job’s résumé can start from one.";

function VersionList() {
  const { data: versions, problem } = useLoad(load);
  const [adding, setAdding] = useState(false);

  if (!versions) return <PageTop here="proof" title={problem ? "Your versions didn’t load." : ""} more={problem} />;

  const add = (
    <Button look="main" onClick={() => setAdding(true)}>
      Add a version
    </Button>
  );
  const usual = versions.find((v) => v.usual);

  return (
    <>
      {versions.length === 0 ? (
        <>
          <PageTop here="proof" title="You have no résumé versions." />
          <div className="band">
            <Empty action={add}>{WHAT} Until you have one, the facts are picked for each job.</Empty>
          </div>
        </>
      ) : (
        <>
          <PageTop
            here="proof"
            title={`You have ${count(versions.length)} résumé ${versions.length === 1 ? "version" : "versions"}.`}
            more={`${usual ? `A job’s résumé starts from “${usual.name}” unless you choose another. ` : ""}A change here doesn’t touch résumés already made.`}
          >
            {add}
          </PageTop>
          <div className="band">
            <ul aria-label="Your résumé versions">
              {versions.map((version) => (
                <Row key={version.id} version={version} />
              ))}
            </ul>
          </div>
        </>
      )}
      <Problem>{problem}</Problem>
      {adding ? <AddVersion onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function Row({ version }: { version: Version }) {
  const { run, busy, problem } = useAct();
  const { id, name, usual, facts } = version;
  const has = facts === 0 ? "No facts in it yet" : `${capital(count(facts))} ${facts === 1 ? "fact" : "facts"}`;
  return (
    <li className={styles.version}>
      <a className={styles.name} href={linkTo("versions", id)}>
        {name}
      </a>
      <span className={styles.quiet}>
        {has}.{usual ? " Your usual one." : ""}
      </span>
      <span className={styles.choices}>
        {usual ? null : (
          <Button
            look="text"
            aria-label={`Make ${name} the usual one`}
            onClick={() => void run((n) => makeUsual(n, id))}
            disabled={busy}
          >
            Make it the usual one
          </Button>
        )}
        <Button
          look="text"
          aria-label={`Copy ${name}`}
          onClick={() => void run((n) => copyVersion(n, version))}
          disabled={busy}
        >
          Copy
        </Button>
      </span>
      <Problem>{problem}</Problem>
    </li>
  );
}

function AddVersion({ onClose }: { onClose: () => void }) {
  const { run, busy, problem } = useAct();

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    let id = "";
    const saved = await run(async (n) => {
      id = await addVersion(n, said("name"), said("which") as FirstFacts);
    });
    if (saved) window.location.hash = linkTo("versions", id);
  }

  return (
    <Dialog title="Add a version" onClose={onClose}>
      <form className={styles.form} onSubmit={(event) => void save(event)}>
        <TextField label="Name" name="name" required maxLength={60} placeholder="Support" />
        <SelectField label="Start with" name="which" hint="You choose the facts and their order next.">
          <option value="page">Facts for one page</option>
          <option value="all">All my facts</option>
          <option value="none">No facts</option>
        </SelectField>
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          Add it
        </Button>
      </form>
    </Dialog>
  );
}
