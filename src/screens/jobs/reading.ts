import { useState } from "react";
import { useAct } from "@/ui/app-context";
import { readPosting } from "@/work/read-posting";

export type Reading = ReturnType<typeof useReading>;

/** One posting read at a time, kept by the page so it carries on after a window closes. */
export function useReading() {
  const { run, busy, problem } = useAct();
  const [jobId, setJobId] = useState<string | null>(null);
  const read = (id: string) => {
    setJobId(id);
    void run((n) => readPosting(n, id));
  };
  return { read, jobId, busy, problem };
}
