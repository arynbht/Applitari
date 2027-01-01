import { upNext, type KnownInterview, type UpNext, type Went } from "@/domain/coming-up";
import { addDays, clockOf } from "@/domain/days";
import type { Native } from "@/native/native";
import { update } from "./db";

/** The interviews that need the person now: coming this week, or just over. */
export async function interviewsUpNext({ db, now }: Native): Promise<UpNext[]> {
  const clock = clockOf(now());
  const interviews = await db.all<KnownInterview>(
    `select i.id, i.job_id as jobId, j.company, j.title, a.state, a.contact, i.day, i.at, i.minutes, i.how,
      i.with_whom as withWhom, i.place, i.link, i.went, i.thanked
    from interviews i join jobs j on j.id = i.job_id join applications a on a.job_id = i.job_id
    where i.day >= ?`,
    [addDays(clock.slice(0, 10), -30)],
  );
  return upNext(interviews, clock);
}

export const sayHowItWent = ({ db }: Native, id: string, went: Went): Promise<void> =>
  db.batch([update("interviews", { went }, { id })]);

/** They thanked them, or would rather not. Either way it isn't offered again. */
export const noteThanks = ({ db }: Native, id: string, thanked: "sent" | "no"): Promise<void> =>
  db.batch([update("interviews", { thanked }, { id })]);
