import { noteFailedReads } from "@/data/failed-reads";
import { unreadAt } from "@/data/boards";
import type { Native } from "@/native/native";
import { BadAnswer } from "./ask";
import { isUsageLimit, limitReached, said } from "./limit";
import { readPosting } from "./read-posting";

interface Watch {
  /** Called before each one, with how many were gone through. */
  onStep: (gone: number, all: number) => void;
  /** Whether to stop before the next one. */
  stopped: () => boolean;
}

/** Reads every unread posting of one company, one after the other, and says how it went. */
export async function readAllOf(native: Native, boardId: string, { onStep, stopped }: Watch): Promise<string> {
  const jobs = await unreadAt(native.db, boardId);
  const failed: string[] = [];
  let read = 0;
  let why = "";
  for (const [i, jobId] of jobs.entries()) {
    if (stopped()) break;
    if (await limitReached(native)) {
      why = "That is today’s limit of Claude questions. Read the others tomorrow, or raise it in Settings.";
      break;
    }
    // The person, or the morning, may have read or skipped it meanwhile.
    if (!(await unreadAt(native.db, boardId)).includes(jobId)) continue;
    onStep(i, jobs.length);
    try {
      await readPosting(native, jobId);
      read += 1;
    } catch (error) {
      if (!(error instanceof BadAnswer) || isUsageLimit(error)) {
        why = said(error);
        break;
      }
      failed.push(jobId);
    }
  }
  if (failed.length > 0) await noteFailedReads(native, failed);
  const couldnt = failed.length > 0 ? `${failed.length} couldn’t be read.` : "";
  return [`${read} of ${jobs.length} read.`, couldnt, why].filter(Boolean).join(" ");
}
