import { PageTop } from "@/ui/page-top";

export function ResumeScreen({ jobId }: { jobId: string | null }) {
  return <PageTop here="proof" title="Résumé" more={jobId ?? undefined} />;
}
