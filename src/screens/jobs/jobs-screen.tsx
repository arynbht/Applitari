import { PageTop } from "@/ui/page-top";

export function JobsScreen({ id }: { id: string | null }) {
  return <PageTop here="jobs" title="Jobs" more={id ?? undefined} />;
}
