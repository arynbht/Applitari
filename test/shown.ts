import { answersFor, type Seen } from "@/data/applications";
import { letterToSend } from "@/data/letters";
import { resumeFor } from "@/data/resumes";
import type { Native } from "@/native/native";

/** What a page that is open now has on it, to say yes to. */
export const shown = async (native: Native, jobId: string): Promise<Seen> => ({
  letter: await letterToSend(native.db, jobId),
  answers: await answersFor(native, jobId),
  resume: await resumeFor(native.db, jobId),
});
