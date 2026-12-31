import type { Standing } from "./standing";

/** A résumé for one job, ready to read or print. Every line carries the fact it came from. */
export interface Resume {
  person: {
    name: string;
    headline: string;
    email: string;
    phone: string;
    place: string;
    links: { label: string; url: string }[];
  };
  /** Work first, then projects, then study. Inside each, the most recent first. */
  places: ResumePlace[];
  /** Only skills some line's fact names. */
  skills: string[];
}

export interface ResumePlace {
  id: string;
  kind: "work" | "project" | "study";
  name: string;
  role: string;
  town: string;
  started: string | null;
  ended: string | null;
  lines: ResumeLine[];
}

export interface ResumeLine {
  id: string;
  text: string;
  factId: string;
  /** The fact in the person's own words. The line may be worded differently, never claim more. */
  fact: string;
  standing: Exclude<Standing, "gap">;
}
