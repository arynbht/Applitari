import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import styles from "./resume.module.css";

interface KeepMineProps {
  /** Some line isn't the person's own. */
  others: boolean;
  onClose: () => void;
  onWord: (mineToo: boolean) => void;
}

/** Asks before Claude words a line the person wrote. */
export function KeepMine({ others, onClose, onWord }: KeepMineProps) {
  return (
    <Dialog title="Keep the lines you wrote?" onClose={onClose}>
      <p>Wording a line you wrote replaces your words.</p>
      <div className={`${styles.buttons} ${styles.asked}`}>
        {others ? (
          <Button look="main" autoFocus onClick={() => onWord(false)}>
            Word the other lines
          </Button>
        ) : null}
        <Button onClick={() => onWord(true)}>Word every line</Button>
      </div>
    </Dialog>
  );
}

/** Asks before the facts' own words replace changed ones. */
export function StartAgain({ onKeep, onStart }: { onKeep: () => void; onStart: () => void }) {
  return (
    <Dialog title="Start again from your facts?" onClose={onKeep}>
      <p>
        Your facts’ own words replace every changed line, also those you left out. Lines you left out can come back.
      </p>
      <div className={`${styles.buttons} ${styles.asked}`}>
        <Button look="main" onClick={onStart}>
          Start again
        </Button>
        <Button autoFocus onClick={onKeep}>
          Keep these words
        </Button>
      </div>
    </Dialog>
  );
}
