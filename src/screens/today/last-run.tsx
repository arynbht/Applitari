import { plural } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { lastMorning, lookNow, type Morning } from "@/work/morning";

const load = ({ db }: Native) => lastMorning(db);

function since(when: Date, now: Date): string {
  if (when.toDateString() !== now.toDateString()) return "Last time";
  return when.getHours() < 12 ? "This morning" : "Today";
}

function summary({ when, found, read, prepared, byRules, problems }: Morning, now: Date): string {
  const jobs = found === 0 ? "no new jobs" : plural(found, "new job");
  const counts = `${jobs}, ${read || "none"} read, ${prepared || "none"} prepared${byRules ? `, ${byRules} done by your rules` : ""}.`;
  return [`${since(new Date(when), now)}: ${counts}`, ...problems].join(" ");
}

/** One quiet line under Today about what was done without the person, and a way to do it again. */
export function LastRun() {
  const { native, changed } = useApp();
  const { data: last, problem } = useLoad(load);
  const act = useAct();

  // The sample has nothing to look at: it reaches no board and no Claude.
  if (native.sample) return null;
  if (!last) return <Problem>{problem}</Problem>;

  return (
    <footer
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "4px 16px",
        padding: "0 var(--gutter) 16px",
        color: "var(--sub)",
        fontSize: 13,
      }}
    >
      <p role="status" style={{ maxWidth: "75ch" }}>
        {summary(last, native.now())}
      </p>
      <Button look="text" onClick={() => void act.run((n) => lookNow(n, changed))} disabled={act.busy}>
        {act.busy ? "Looking" : "Look again now"}
      </Button>
      <Problem>{act.problem ?? problem}</Problem>
    </footer>
  );
}
