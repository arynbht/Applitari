import { useEffect, useState } from "react";
import { markDone } from "@/data/start";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { useCopy } from "@/ui/copy";
import { Problem } from "@/ui/notice";
import { findClaude, tryClaude, type FoundClaude } from "@/work/find-claude";
import type { PartProps } from "./start-screen";
import styles from "./start.module.css";

const GUIDE = "https://code.claude.com/docs/en/setup";

interface Terminal {
  name: string;
  open: string;
  install: string;
}

const TERMINALS: Record<"windows" | "mac" | "linux", Terminal> = {
  windows: {
    name: "PowerShell",
    open: "Open the Start menu, type PowerShell and press Enter.",
    install: "irm https://claude.ai/install.ps1 | iex",
  },
  mac: {
    name: "Terminal",
    open: "Press Command and the space bar, type Terminal and press Enter.",
    install: "curl -fsSL https://claude.ai/install.sh | bash",
  },
  linux: {
    name: "the terminal",
    open: "Open a terminal.",
    install: "curl -fsSL https://claude.ai/install.sh | bash",
  },
};

function thisComputer(): Terminal {
  const agent = navigator.userAgent;
  return agent.includes("Windows") ? TERMINALS.windows : agent.includes("Mac") ? TERMINALS.mac : TERMINALS.linux;
}

/** Whether Claude Code is here and signed in, and what to do when it isn't. */
export function ClaudePart(props: PartProps) {
  const [tries, setTries] = useState(0);
  return <Look key={tries} {...props} again={() => setTries(tries + 1)} />;
}

function Look({ start, onDone, skip, again }: PartProps & { again: () => void }) {
  const { native } = useApp();
  const { data: found, problem } = useLoad(findClaude);
  const { run, busy, problem: failed } = useAct();
  const marked = !start.left.includes("claude");
  // An old one that can't say has answered a question before, or the part wouldn't be marked.
  const ready = found === "ready" || (found === "unsure" && marked);

  useEffect(() => {
    if (ready && !marked) void run(({ db }) => markDone(db, "claude"));
  }, [ready, marked, run]);

  if (ready) return <Ready problem={failed} onDone={onDone} />;
  return (
    <div className={styles.form}>
      <p role="status" className={styles.says}>
        {found ? whatIsWrong(found, native.sample) : "Looking for Claude Code on this computer."}
      </p>
      {found === "missing" ? <Install /> : null}
      {found === "signed out" ? <SignIn /> : null}
      <Problem>{problem ?? failed}</Problem>
      <div className={styles.buttons}>
        {found === "unsure" ? (
          <Button look="main" onClick={() => void run(tryClaude)} disabled={busy}>
            {busy ? "Asking" : "Ask it a small question"}
          </Button>
        ) : (
          <Button look="main" onClick={again} disabled={!found && !problem}>
            Check again
          </Button>
        )}
        {skip}
      </div>
      <p className={styles.quiet}>
        Until it is set up you can write down what you have done by hand and save postings. Reading an old résumé or a
        posting, and wording your lines, wait for it.
      </p>
    </div>
  );
}

function Ready({ problem, onDone }: { problem: string | null; onDone: () => void }) {
  return (
    <div className={styles.form}>
      <p role="status" className={styles.says}>
        Claude Code is here and signed in, so there is nothing to do.
      </p>
      <p className={styles.quiet}>
        What it reads, such as a posting or your old résumé, goes to Claude under your own account. In Settings you
        choose how many questions a day it may be asked.
      </p>
      <Problem>{problem}</Problem>
      <div className={styles.buttons}>
        <Button look="main" onClick={onDone}>
          Go on
        </Button>
      </div>
    </div>
  );
}

function whatIsWrong(found: FoundClaude, sample: boolean): string {
  if (sample) return "The sample can’t look at your computer. The installed app does, and helps like this.";
  if (found === "missing") return "Claude Code isn’t on this computer yet. Here is how to get it.";
  if (found === "signed out") return "Claude Code is here, but nobody is signed in.";
  return "Claude Code is here, but it can’t say whether you’re signed in. One small question will show it.";
}

function Install() {
  const { copy, copied, problem } = useCopy();
  const { run, problem: unopened } = useAct();
  const terminal = thisComputer();
  return (
    <>
      <p>
        Claude Code is made by Anthropic. It needs a paid Claude plan or a Claude Console account. The free plan doesn’t
        include it.
      </p>
      <ol className={styles.steps}>
        <li>{terminal.open}</li>
        <li>
          Paste this line there and press Enter. It shows nothing while it downloads.
          <span className={styles.line}>
            <code>{terminal.install}</code>
            <Button onClick={() => void copy(terminal.install)}>Copy the line</Button>
          </span>
          <span role="status" className={styles.quiet}>
            {copied ? "The line is copied." : ""}
          </span>
          <Problem>{problem}</Problem>
        </li>
        <li>
          Close {terminal.name} and open it again. Type <code>claude</code>, press Enter, and sign in on the page that
          opens in your browser.
        </li>
        <li>Come back here and press “Check again”.</li>
      </ol>
      <p className={styles.quiet}>
        Installed it already? Quit Applitari from its icon near the clock and open it again, so that it sees it.{" "}
        <Button look="text" onClick={() => void run((n) => n.openUrl(GUIDE))}>
          Open Anthropic’s guide
        </Button>
      </p>
      <Problem>{unopened}</Problem>
    </>
  );
}

function SignIn() {
  return (
    <ol className={styles.steps}>
      <li>{thisComputer().open}</li>
      <li>
        Type <code>claude</code>, press Enter, and sign in on the page that opens in your browser.
      </li>
      <li>Come back here and press “Check again”.</li>
    </ol>
  );
}
