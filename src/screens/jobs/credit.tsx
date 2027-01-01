import type { MouseEvent } from "react";
import type { ListedJob } from "@/data/jobs";
import { foundOn, isList } from "@/domain/lists";
import { useApp } from "@/ui/app-context";

type Found = Pick<ListedJob, "publicList" | "listed" | "seenAt" | "url">;

/** Where a job was found. A public list is named and linked to its page there, as it asks. */
export function Credit({ job, className }: { job: Found; className?: string }) {
  const { native } = useApp();
  const words = foundOn(job, native.now());
  if (!isList(job.publicList)) return <span className={className}>{words}</span>;
  const open = (event: MouseEvent) => {
    event.preventDefault();
    void native.openUrl(job.url);
  };
  return (
    <a className={className} href={job.url} onClick={open}>
      {words}
    </a>
  );
}
