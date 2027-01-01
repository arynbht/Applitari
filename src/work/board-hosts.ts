import type { BoardKind } from "@/native/native";

/** Greenhouse keeps its European boards apart, so one name there is another company here. */
export const EUROPE = "greenhouse in Europe";
export type Site = BoardKind | typeof EUROPE;

/** Where the job boards this knows keep their pages. */
export const BOARD_HOSTS: Partial<Record<string, Site>> = {
  "boards.greenhouse.io": "greenhouse",
  "job-boards.greenhouse.io": "greenhouse",
  "jobs.lever.co": "lever",
  "jobs.ashbyhq.com": "ashby",
  "jobs.smartrecruiters.com": "smartrecruiters",
  "careers.smartrecruiters.com": "smartrecruiters",
  "boards.eu.greenhouse.io": EUROPE,
  "job-boards.eu.greenhouse.io": EUROPE,
};

/** Those a company can be followed at. The European boards have no public list this can read. */
export const FOLLOWED_HOSTS = Object.keys(BOARD_HOSTS).filter((host) => BOARD_HOSTS[host] !== EUROPE);
