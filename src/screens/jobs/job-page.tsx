import { useCallback } from "react";
import { jobById } from "@/data/jobs";
import type { Native } from "@/native/native";
import { useLoad } from "@/ui/app-context";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import styles from "./jobs.module.css";

export function JobPage({ id }: { id: string }) {
  const load = useCallback(({ db }: Native) => jobById(db, id), [id]);
  const { data: job, problem } = useLoad(load);

  if (job === undefined) return <PageTop here="jobs" title={problem ? "The job didn’t load." : ""} more={problem} />;

  return (
    <>
      <PageTop here="jobs" title={job ? `${job.title} at ${job.company}.` : "That job isn’t here."} />
      <div className="band">
        <a className={styles.back} href={linkTo("jobs")}>
          Back to all jobs
        </a>
      </div>
    </>
  );
}
