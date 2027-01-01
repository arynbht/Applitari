import { useState } from "react";
import { noteThanks } from "@/data/coming-up";
import { savedPerson } from "@/data/settings";
import { plainThanks, type KnownInterview } from "@/domain/coming-up";
import { addressIn, mailLink } from "@/domain/mail";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { useCopy } from "@/ui/copy";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { Problem } from "@/ui/notice";
import { draftThankYou } from "@/work/thank-you";
import styles from "./interview.module.css";

interface Props {
  interview: Pick<KnownInterview, "id" | "jobId" | "company" | "title" | "withWhom" | "contact">;
  onClose: () => void;
}

const loadName = async ({ db }: Native) => (await savedPerson(db)).name;

/** A thank-you to change and send from the person's own mail program. The app sends nothing. */
export function ThankYou({ interview, onClose }: Props) {
  const { data: name, problem } = useLoad(loadName);
  return (
    <Dialog title={`Thank ${interview.company}`} onClose={onClose}>
      {name === undefined ? (
        <Problem>{problem}</Problem>
      ) : (
        <Letter interview={interview} name={name} onClose={onClose} />
      )}
    </Dialog>
  );
}

function Letter({ interview, name, onClose }: Props & { name: string }) {
  const { id, jobId, title, contact } = interview;
  const { run, busy, problem } = useAct();
  const { copy, copied, problem: notCopied } = useCopy();
  const [to, setTo] = useState(addressIn(contact));
  const [subject, setSubject] = useState(`Thank you, ${title}`);
  const [text, setText] = useState(() => plainThanks(interview, name));
  const [fact, setFact] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);

  async function draft() {
    setDrafting(true);
    await run(async (n) => {
      const drafted = await draftThankYou(n, jobId);
      setText(drafted.text);
      setFact(drafted.fact);
    });
    setDrafting(false);
  }
  const sent = async () => {
    if (await run((n) => noteThanks(n, id, "sent"))) onClose();
  };

  return (
    <div className={styles.form}>
      <TextField
        label="To"
        type="email"
        value={to}
        onChange={(e) => setTo(e.target.value)}
        hint={to ? undefined : "Leave it empty to fill it in there."}
      />
      <TextField label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
      <TextArea label="Your thank-you" rows={9} value={text} onChange={(e) => setText(e.target.value)} />
      {fact ? <p className={styles.sub}>It leans on this fact of yours: {fact}</p> : null}
      <Button look="text" onClick={() => void draft()} disabled={busy}>
        {drafting ? "Claude is drafting it" : "Have Claude draft it from a fact of yours"}
      </Button>
      <p>Nothing is sent from here. Read it, send it yourself, then say so.</p>
      <Problem>{problem ?? notCopied}</Problem>
      <div className={styles.dialogButtons}>
        <Button
          look="main"
          onClick={() => void run(async (n) => n.openUrl(mailLink({ to, subject, text })))}
          disabled={busy || !text.trim()}
        >
          Open it in your mail program
        </Button>
        <Button onClick={() => void copy(text)}>Copy it</Button>
        <Button onClick={() => void sent()} disabled={busy}>
          I sent it
        </Button>
      </div>
      <p role="status">{copied === text ? "Copied." : null}</p>
    </div>
  );
}
