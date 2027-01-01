import type { Native } from "@/native/native";
import { prepareAnswers } from "./answers";
import { makeResume } from "./resumes";
import { hasProof } from "./today";

/** Makes a job's résumé, from a version when one is chosen, then brings the saved answers into its application. */
export async function prepareApplication(native: Native, jobId: string, from?: string | null): Promise<void> {
  if (!(await hasProof(native.db))) throw new Error("Add a fact in My proof first.");
  await makeResume(native, jobId, from);
  await prepareAnswers(native, jobId);
}
