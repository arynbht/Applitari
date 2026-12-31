import type { KeyboardEvent } from "react";
import { markQuotes } from "@/domain/marks";
import styles from "./job-page.module.css";

interface Props {
  posting: string;
  asks: { id: string; quote: string }[];
  chosen: string | null;
  choose: (askId: string) => void;
}

/** A posting with each ask's quote marked. It is a stranger's text, so it is only ever text. */
export function PostingText({ posting, asks, chosen, choose }: Props) {
  // A quote that holds several asks goes to the next of them each time.
  const nextOf = (ids: string[]) => ids[(ids.indexOf(chosen ?? "") + 1) % ids.length]!;
  const onKey = (ids: string[]) => (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    choose(nextOf(ids));
  };

  return (
    <div className={styles.posting}>
      {markQuotes(posting, asks).map((piece, i) =>
        piece.asks.length === 0 ? (
          piece.text
        ) : (
          // A button can't wrap over lines as words do, so the mark takes its role.
          <mark
            key={i}
            role="button"
            tabIndex={0}
            aria-pressed={piece.asks.includes(chosen ?? "")}
            data-asks={piece.asks.join(" ")}
            className={styles.quote}
            onClick={() => choose(nextOf(piece.asks))}
            onKeyDown={onKey(piece.asks)}
          >
            {piece.text}
          </mark>
        ),
      )}
    </div>
  );
}
