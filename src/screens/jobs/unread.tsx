import { useCallback } from "react";
import { isGivenUp } from "@/data/failed-reads";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Empty, Problem } from "@/ui/notice";
import { readPosting } from "@/work/read-posting";

/** A posting nobody has read. A reading that finds nothing is refused, so read ones have asks. */
export function Unread({ jobId }: { jobId: string }) {
  const { run, busy, problem } = useAct();
  const { data: givenUp } = useLoad(useCallback(({ db }: Native) => isGivenUp(db, jobId), [jobId]));
  return (
    <>
      <Empty
        action={
          <Button look="main" onClick={() => void run((n) => readPosting(n, jobId))} disabled={busy}>
            {givenUp ? "Try again" : "Read it"}
          </Button>
        }
      >
        {givenUp
          ? "Claude couldn’t read this posting on two mornings, so the morning work leaves it alone now."
          : "This posting hasn’t been read yet."}
      </Empty>
      <p role="status">{busy ? "Claude is reading it." : null}</p>
      <Problem>{problem}</Problem>
    </>
  );
}
