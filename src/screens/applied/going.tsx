import { useId, useState } from "react";
import type { OnYourWord, SentJob, WhatWorks } from "@/data/sent";
import { howLongTheyTook, whatGotInterviews } from "@/domain/going";
import { nextProof } from "@/domain/standing";
import { capital, count } from "@/domain/words";
import { AddProof } from "@/screens/today/add-proof";
import { Button } from "@/ui/button";
import styles from "./applied.module.css";

interface Props {
  sent: SentJob[];
  /** Nothing until enough were sent to compare. */
  works: WhatWorks | null;
  word: OnYourWord | null;
}

/** What the numbers support saying so far, and nothing they don't. */
export function Going({ sent, works, word }: Props) {
  const id = useId();
  const [adding, setAdding] = useState<OnYourWord | null>(null);
  const took = howLongTheyTook(sent);
  return (
    <section className={styles.prose} aria-labelledby={id}>
      <h2 id={id}>How it’s going</h2>
      {works ? (
        <Compared sent={sent} works={works} />
      ) : (
        <p>You have sent {count(sent.length)}. With five there is enough to start comparing.</p>
      )}
      {word ? (
        <>
          <p>
            <b>
              “{word.ask}” came up in {count(word.jobs)} of the {count(sent.length)},
            </b>{" "}
            and it is still only on your word.{" "}
            {word.openNumber
              ? "Say where the number comes from, and show it, and it counts as proven in the next ones."
              : "Show it, and it counts as proven in the next ones."}
          </p>
          <Button look="main" onClick={() => setAdding(word)}>
            {nextProof(word.openNumber)}
          </Button>
        </>
      ) : null}
      {took ? <p>{took}</p> : null}
      {adding ? <AddProof factId={adding.factId} number={adding.openNumber} onClose={() => setAdding(null)} /> : null}
    </section>
  );
}

function Compared({ sent, works }: { sent: SentJob[]; works: WhatWorks }) {
  const finding = whatGotInterviews(sent);
  const unread = sent.filter((job) => job.asks === 0).length;
  return (
    <>
      {finding ? (
        <p>
          <b>{finding.main}</b> {finding.rest}
        </p>
      ) : (
        <Counts {...works} />
      )}
      {unread > 0 ? (
        <p>
          {capital(count(unread))} {unread === 1 ? "isn’t" : "aren’t"} compared, because the posting hasn’t been read.
        </p>
      ) : null}
    </>
  );
}

function Counts({ all, strong, rest }: WhatWorks) {
  const of = ({ sent, replied }: WhatWorks["all"]) => `${count(replied)} of ${count(sent)}`;
  return (
    <p>
      {capital(of(all))} sent got a reply. {strong.sent > 0 ? `With three or more asks proven: ${of(strong)}. ` : null}
      {strong.sent > 0 && rest.sent > 0 ? `The rest: ${of(rest)}.` : null}
    </p>
  );
}
