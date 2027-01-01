import { useEffect, useRef, useState } from "react";
import type { FollowedBoard } from "@/data/boards";
import { capital, count } from "@/domain/words";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { readAllOf } from "@/work/read-all";

interface Props {
  board: FollowedBoard;
  onSaid: (note: string) => void;
}

/** Reads what a company's page brought, one posting after the other, until it is stopped or done. */
export function ReadAll({ board, onSaid }: Props) {
  const { run, busy } = useAct();
  const stopped = useRef(false);
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    stopped.current = false;
    // Nobody can press Stop once the page is gone, so it stops by itself.
    return () => {
      stopped.current = true;
    };
  }, []);

  async function read() {
    stopped.current = false;
    setStopping(false);
    await run(async (n) => {
      const onStep = (gone: number, all: number) => onSaid(`Claude is reading ${gone + 1} of ${all}.`);
      onSaid(await readAllOf(n, board.id, { onStep, stopped: () => stopped.current }));
    });
  }
  const stop = () => {
    stopped.current = true;
    setStopping(true);
  };

  if (busy)
    return (
      <Button look="text" aria-label={`Stop reading ${board.company}`} onClick={stop} disabled={stopping}>
        {stopping ? "Stopping after this one" : "Stop"}
      </Button>
    );
  if (board.unread === 0) return null;
  const words = board.unread === 1 ? "Read the one new job" : `Read all ${count(board.unread)}`;
  return (
    <Button look="text" aria-label={`${capital(words)}: ${board.company}`} onClick={() => void read()}>
      {words}
    </Button>
  );
}
