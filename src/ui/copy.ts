import { useState } from "react";

/** Copies words for the person to paste elsewhere. `copied` is what was copied last. */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setProblem(null);
    } catch {
      setCopied(null);
      setProblem("It couldn’t be copied. Select the words and copy them yourself.");
    }
  }
  return { copy, copied, problem };
}
