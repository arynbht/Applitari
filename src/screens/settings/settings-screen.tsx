import { useId, useState, type SyntheticEvent } from "react";
import { claudeUse, extensionKey, saveDailyLimit } from "@/data/settings";
import { shortMoment } from "@/domain/dates";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { heardExtension } from "@/work/bridge";
import { EXTENSION_VERSION } from "@/work/extension-version";
import { OwnRulesLink } from "./own-rules-link";
import { PersonForm } from "./person-form";
import { SavedAnswers } from "./saved-answers";
import styles from "./settings.module.css";
import { UploadKind } from "./upload-kind";
import { Usajobs } from "./usajobs";
import { YourData } from "./your-data";

export function SettingsScreen() {
  return (
    <>
      <PageTop
        here="settings"
        title="Your details, and the way out."
        more="What goes on every form, how much Claude is asked, and your data. It is kept in one file on this computer."
      />
      <div className={`band ${styles.columns}`}>
        <div className={styles.column}>
          <PersonForm />
          <SavedAnswers />
        </div>
        <div className={styles.column}>
          <OwnRulesLink />
          <Claude />
          <Extension />
          <Usajobs />
          <YourData />
        </div>
      </div>
    </>
  );
}

const findVersion = (native: Native) => native.claudeVersion();

function Claude() {
  const id = useId();
  const version = useLoad(findVersion);
  const { data: use, problem } = useLoad(claudeUse);

  return (
    <section className={styles.part} aria-labelledby={id}>
      <h2 id={id}>Claude</h2>
      {version.data ? <p>Found on this computer: {version.data}</p> : null}
      <Problem>{version.problem}</Problem>
      <p>
        <a href={linkTo("start", "claude")}>Check that it is signed in, or set it up</a>
      </p>
      {use ? (
        <>
          <p>
            {use.today} of {use.limit} questions asked today.
          </p>
          <DailyLimit key={use.limit} limit={use.limit} />
          {use.last.length > 0 ? <h3 className={styles.small}>The latest questions</h3> : null}
          <ul>
            {use.last.map(({ id, at, purpose, problem }) => (
              <li key={id} className={styles.row}>
                <b className={styles.name}>{purpose}</b>
                <span className={styles.sub}>{shortMoment(at)}</span>
                {problem ? <span className={styles.wrong}>{problem}</span> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <Problem>{problem}</Problem>
    </section>
  );
}

function DailyLimit({ limit }: { limit: number }) {
  const { run, busy, problem } = useAct();

  function save(event: SyntheticEvent<HTMLFormElement>) {
    const typed = formText(event)("limit");
    void run(({ db }) => saveDailyLimit(db, Number(typed)));
  }

  return (
    <form className={styles.form} onSubmit={save}>
      <div className={styles.inline}>
        <TextField label="Questions a day, from 1 to 200" name="limit" inputMode="numeric" defaultValue={limit} />
        <Button type="submit" disabled={busy}>
          Save the limit
        </Button>
      </div>
      <Problem>{problem}</Problem>
    </form>
  );
}

const loadKey = ({ db }: Native) => extensionKey(db);
const findProblem = (native: Native) => native.extensionProblem();

function Extension() {
  const id = useId();
  const { data: key, problem } = useLoad(loadKey);
  const { data: closed, problem: unknown } = useLoad(findProblem);
  const save = useAct();
  const [folder, setFolder] = useState<string | null>(null);

  return (
    <section className={styles.part} aria-labelledby={id}>
      <h2 id={id}>Browser extension</h2>
      <p>It fills in an application you approved, and stops before Submit.</p>
      <Problem>{closed ?? unknown}</Problem>
      <OutOfDate />
      <div className={styles.buttons}>
        <Button onClick={() => void save.run(async (n) => setFolder(await n.saveExtension()))} disabled={save.busy}>
          Save the extension
        </Button>
      </div>
      <p role="status" className={styles.status}>
        {folder ? `Saved in ${folder}` : null}
      </p>
      <Problem>{save.problem}</Problem>
      <ol className={styles.steps}>
        <li>In Chrome, open chrome://extensions and turn on Developer mode.</li>
        <li>Press “Load unpacked” and choose the folder the extension was saved in.</li>
        <li>Click Applitari among your extensions, paste the key and press “Connect”.</li>
      </ol>
      {key ? <Key key={key} value={key} /> : null}
      <UploadKind />
      {key === null ? <p>The installed app makes the key when it starts.</p> : null}
      <Problem>{problem}</Problem>
    </section>
  );
}

/** The extension in the browser stays as it was saved until the person saves and reloads it. */
function OutOfDate() {
  const { data: heard, problem } = useLoad(heardExtension);
  const old = typeof heard === "string" && heard !== EXTENSION_VERSION;

  return (
    <>
      <p role="status" className={styles.status}>
        {old
          ? "The extension in your browser is out of date. Press “Save the extension”, then the reload arrow on Applitari’s card in chrome://extensions."
          : null}
      </p>
      <Problem>{problem}</Problem>
    </>
  );
}

function Key({ value }: { value: string }) {
  const { run, busy, problem } = useAct();
  const [copied, setCopied] = useState(false);

  async function copy() {
    const worked = await run(() =>
      navigator.clipboard.writeText(value).catch(() => {
        throw new Error("The key couldn’t be copied. Select it and copy it yourself.");
      }),
    );
    setCopied(worked);
  }

  return (
    <>
      <p>
        Your key <code className={styles.key}>{value}</code>
      </p>
      <div className={styles.buttons}>
        <Button onClick={() => void copy()} disabled={busy}>
          Copy the key
        </Button>
      </div>
      <p role="status" className={styles.status}>
        {copied ? "The key is copied." : null}
      </p>
      <Problem>{problem}</Problem>
    </>
  );
}
