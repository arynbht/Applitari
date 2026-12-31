import { PageTop } from "@/ui/page-top";

export function LearnScreen({ id }: { id: string | null }) {
  return <PageTop here="learn" title="Learn" more={id ?? undefined} />;
}
