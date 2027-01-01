import { useId, useState } from "react";
import { dismissRole, otherRoles, searchForRole, type OtherRole } from "@/data/roles";
import { guideStarts, hasProof } from "@/data/today";
import { whichTitles } from "@/domain/searches";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { AskRow } from "@/screens/today/ask-row";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { findOtherRoles } from "@/work/other-roles";
import styles from "./roles.module.css";

async function load({ db }: Native) {
  const [roles, starts, started] = await Promise.all([otherRoles(db), guideStarts(db), hasProof(db)]);
  return { roles, guides: new Set(starts.map((start) => start.skill)), started };
}

/** Kinds of work the person isn't searching for, each held up against their facts as a job would be. */
export function RolesScreen() {
  const { data, problem } = useLoad(load);
  const look = useAct();
  const [note, setNote] = useState<string | null>(null);
  if (!data) return <PageTop here="jobs" title={problem ? "This didn’t load." : ""} more={problem} />;
  const { roles, guides, started } = data;

  const find = async () => {
    setNote(null);
    await look.run(async (n) => {
      if ((await findOtherRoles(n)) === 0) setNote("Claude found no other kind of work your facts show enough for.");
    });
  };
  const title =
    roles.length === 0
      ? "See what else your proof would fit."
      : `${capital(count(roles.length))} other ${roles.length === 1 ? "kind" : "kinds"} of work your proof would fit.`;

  return (
    <>
      <PageTop
        here="jobs"
        above={
          <a className={styles.back} href={linkTo("jobs")}>
            Back to all jobs
          </a>
        }
        title={title}
        more="Claude names work you aren’t searching for. Under each is what such jobs usually ask, and the fact of yours that shows it."
      >
        {roles.map((role) => (
          <Role key={role.id} role={role} guides={guides} onSaid={setNote} />
        ))}
        <div className={styles.find}>
          {started ? (
            <Button look={roles.length === 0 ? "main" : "second"} onClick={() => void find()} disabled={look.busy}>
              {look.busy ? "Claude is looking" : roles.length === 0 ? "Look for other kinds of work" : "Look for more"}
            </Button>
          ) : (
            <a href={linkTo("proof")}>Add what you have done in My proof first</a>
          )}
          <p role="status">{note}</p>
        </div>
        <Problem>{look.problem ?? problem}</Problem>
      </PageTop>
    </>
  );
}

interface RoleProps {
  role: OtherRole;
  guides: Set<string>;
  onSaid: (note: string) => void;
}

function Role({ role, guides, onSaid }: RoleProps) {
  const id = useId();
  const { run, busy, problem } = useAct();
  const search = async () => {
    if (await run((n) => searchForRole(n, role.id)))
      onSaid(`${role.name} is one of your searches now. It starts with the next look, and you can change it in Jobs.`);
  };
  const dismiss = async () => {
    if (await run((n) => dismissRole(n, role.id))) onSaid(`${role.name} won’t be named again.`);
  };
  return (
    <section className={styles.role} aria-labelledby={id}>
      <div className={styles.head}>
        <div>
          <h2 id={id}>{role.name}</h2>
          <p>{whichTitles(role)}.</p>
        </div>
        <Button aria-label={`Search for ${role.name}`} onClick={() => void search()} disabled={busy}>
          Search for this
        </Button>
        <Button look="text" aria-label={`Never show ${role.name}`} onClick={() => void dismiss()} disabled={busy}>
          Never show this
        </Button>
      </div>
      <Problem>{problem}</Problem>
      <ul>
        {role.asks.map((ask, i) => (
          <AskRow key={ask.id} ask={ask} order={i} hasGuide={guides.has(ask.skill)} />
        ))}
      </ul>
    </section>
  );
}
