import type { Native } from "@/native/native";
import { prepareAnswers } from "./answers";
import { makeResume } from "./resumes";
import { hasProof } from "./today";

/** Makes a job's résumé, then brings the saved answers into its application. */
export async function prepareApplication(native: Native, jobId: string): Promise<void> {
  if (!(await hasProof(native.db))) throw new Error("Add a fact in My proof first.");
  await makeResume(native, jobId);
  await prepareAnswers(native, jobId);
}
