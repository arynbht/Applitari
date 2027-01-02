import { daysSince } from "@/domain/dates";
import type { ListKind } from "@/domain/lists";
import { sameJobKey } from "@/domain/same-job";
import type { Db } from "./db";

/** A role that opens again this long after an application is a new chance, not the same job. */
const SAME_FOR_DAYS = 180;

export interface SavedJob {
  id: string;
  sourceId: string | null;
  publicList: ListKind | null;
  boardId: string | null;
  boardFollowed: number;
  company: string;
  title: string;
  place: string;
  state: string | null;
  read: number;
  sentAt: string | null;
  skipped: number;
  remote: number;
  closedAt: string | null;
  leftAt: string | null;
  firstPostedAt: string | null;
  updatedAt: string | null;
  closesAt: string | null;
}

export const savedJobs = (db: Db): Promise<SavedJob[]> =>
  db.all<SavedJob>(
    `select j.id, j.source_id as sourceId, j.public_list as publicList, j.board_id as boardId, j.company, j.title, j.place,
      a.state, j.read_at is not null as read, a.sent_at as sentAt, j.skipped_at is not null as skipped,
      j.remote, j.closed_at as closedAt, j.left_at as leftAt, j.first_posted_at as firstPostedAt,
      j.updated_at as updatedAt, j.closes_at as closesAt,
      b.id is not null and b.unfollowed_at is null as boardFollowed
    from jobs j left join applications a on a.job_id = j.id left join boards b on b.id = j.board_id`,
  );

/** A closed job doesn't come back while the same one is open or was applied to lately. */
export const openOrApplied = (job: SavedJob, at: Date): boolean =>
  job.sentAt ? daysSince(job.sentAt, at) < SAME_FOR_DAYS : !job.closedAt;

/**
 * Whether a job already here stands for the same one found elsewhere. A closed one does only while
 * the company whose page it was on is followed.
 */
export const standsFor = (job: SavedJob, at: Date): boolean =>
  openOrApplied(job, at) || (!job.sentAt && job.boardFollowed === 1);

export const closedUnsent = (job: SavedJob): boolean => job.closedAt !== null && !job.sentAt;

export const byKey = (jobs: SavedJob[]) => new Map(jobs.map((job) => [sameJobKey(job.company, job.title), job]));
