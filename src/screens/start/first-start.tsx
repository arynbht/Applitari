import type { ReactNode } from "react";
import { startNow } from "@/data/start";
import type { Native } from "@/native/native";
import { useLoad } from "@/ui/app-context";
import { StartScreen } from "./start-screen";

const load = async ({ db }: Native) => (await startNow(db)).leading;

/** Leads someone new through setting up. Everyone else sees what is inside. */
export function FirstStart({ children }: { children: ReactNode }) {
  const { data: leading, problem } = useLoad(load);
  // Not known yet. A problem is for the screen inside to say.
  if (leading === undefined && !problem) return null;
  return leading ? <StartScreen part={null} /> : children;
}
