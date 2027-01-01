import { z } from "zod";
import type { Native } from "@/native/native";
import { ask } from "./ask";

/** Whether Claude can be asked on this computer. */
export type FoundClaude = "ready" | "signed out" | "unsure" | "missing";

/** Looks for Claude Code and its sign-in. It asks Claude nothing, so it uses none of the day's questions. */
export async function findClaude(native: Native): Promise<FoundClaude> {
  const isHere = await native.claudeVersion().then(
    () => true,
    () => false,
  );
  if (!isHere) return "missing";
  const signedIn = await native.claudeSignedIn();
  return signedIn === null ? "unsure" : signedIn ? "ready" : "signed out";
}

/** One small question, for a Claude Code too old to say whether it is signed in. */
export async function tryClaude(native: Native): Promise<void> {
  await ask(native, {
    purpose: "Check that Claude answers",
    model: "haiku",
    system: "You answer one question to show that you can be reached.",
    prompt: "Answer that you are ready.",
    answer: z.object({ ready: z.boolean() }),
  });
}
