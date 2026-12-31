import { useState, type SyntheticEvent } from "react";
import { addLink, addPerson, explainNumber } from "@/data/facts";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { Problem } from "@/ui/notice";
import { formText } from "@/ui/form";
import styles from "./add-proof.module.css";

interface Props {
  factId: string;
  /** A number in the fact that nobody has explained yet. It comes before anything else. */
  number: string | null;
  onClose: () => void;
}

/** Closes the gap under a fact: where its number comes from, or something to show for it. */
export function AddProof({ factId, number, onClose }: Props) {
  const { run, busy, problem } = useAct();
  const [by, setBy] = useState<"link" | "person">("link");
  const [asked] = useState(number);

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const saved = await run((native) => {
      if (asked) return explainNumber(native, factId, asked, said("source"));
      return by === "link"
        ? addLink(native, factId, said("url"), said("label"))
        : addPerson(native, factId, said("who"));
    });
    if (saved) onClose();
  }

  return (
    <Dialog title={asked ? `Where does ${asked} come from?` : "What shows this is true?"} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} className={styles.form}>
        {asked ? (
          <TextArea
            label="How you know"
            name="source"
            required
            minLength={3}
            hint="Such as “page load times in our monitoring, the week before and the week after”. An interviewer will ask. If you can’t say, take the number out of the fact."
          />
        ) : (
          <>
            <div className={styles.kinds} role="radiogroup" aria-label="Kind of proof">
              {(["link", "person"] as const).map((kind) => (
                <label key={kind}>
                  <input type="radio" name="kind" checked={by === kind} onChange={() => setBy(kind)} />
                  {kind === "link" ? "Something on the web" : "Someone who was there"}
                </label>
              ))}
            </div>
            {by === "link" ? (
              <>
                <TextField
                  label="Link"
                  name="url"
                  required
                  placeholder="https://"
                  hint="Public code, an article, a video, the finished thing."
                />
                <TextField label="What it is" name="label" placeholder="Public code" />
              </>
            ) : (
              <TextField
                label="Who, and how you worked together"
                name="who"
                required
                minLength={3}
                hint="They stay in this list. Nobody is contacted."
              />
            )}
          </>
        )}
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          {busy ? (asked || by === "person" ? "Saving" : "Opening the link") : "Save"}
        </Button>
      </form>
    </Dialog>
  );
}
