import { useRef, useState } from "react";
import { noteThanks } from "@/data/coming-up";
import { savedPerson } from "@/data/settings";
import { plainThanks, signedThanks, type KnownInterview } from "@/domain/coming-up";
import { addressIn, mailLink } from "@/domain/mail";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { useCopy } from "@/ui/copy";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { Problem } from "@/ui/notice";
import type { FromOneFact } from "@/work/follow-up";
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
  const plain = plainThanks(interview, name);
  const [text, setText] = useState(plain);
  const [drafted, setDrafted] = useState<FromOneFact | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [asking, setAsking] = useState(false);
  /** What is in the box now, for a draft that was asked for earlier. */
  const inBox = useRef(text);

  function write(words: string) {
    inBox.current = words;
    setText(words);
  }

  async function draft() {
    setAsking(false);
    setDrafting(true);
    const before = inBox.current;
    await run(async (n) => {
      const said = await draftThankYou(n, jobId);
      const next = { ...said, text: signedThanks(interview, name, said.text) };
      if (inBox.current !== before)
        throw new Error("You started writing while it was being drafted, so your words stay.");
      write(next.text);
      setDrafted(next);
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
      <TextArea label="Your thank-you" rows={9} value={text} onChange={(e) => write(e.target.value)} />
      {drafted ? <p className={styles.sub}>It leans on this fact of yours: {drafted.fact}</p> : null}
      <Button
        look="text"
        onClick={() => (text === plain || !text.trim() ? void draft() : setAsking(true))}
        disabled={busy}
      >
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
      {asking ? (
        <DraftAgain yours={text !== drafted?.text} onDraft={() => void draft()} onKeep={() => setAsking(false)} />
      ) : null}
    </div>
  );
}

interface DraftAgainProps {
  /** The person wrote or changed the one that is there now. */
  yours: boolean;
  onDraft: () => void;
  onKeep: () => void;
}

/** Asks before a draft replaces what is in the box. */
function DraftAgain({ yours, onDraft, onKeep }: DraftAgainProps) {
  return (
    <Dialog title="Start the thank-you again?" onClose={onKeep}>
      <p>{yours ? "You wrote this one, and a new draft replaces your words." : "A new draft replaces this one."}</p>
      <div className={styles.dialogButtons}>
        <Button look="main" autoFocus={!yours} onClick={onDraft}>
          Draft a new one
        </Button>
        <Button autoFocus={yours} onClick={onKeep}>
          Keep these words
        </Button>
      </div>
    </Dialog>
  );
}
