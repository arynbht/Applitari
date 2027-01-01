import type { Db } from "@/data/db";
import type { UsajobsAccess } from "@/data/usajobs";
import type { ListKind } from "@/domain/lists";

export type BoardKind = "greenhouse" | "lever" | "ashby" | "smartrecruiters";

/** What a public list can be asked: jobs for some words, or whether one job is still open. */
export type ListQuestion =
  /** `country` is a two-letter code, or empty for any. */
  | {
      kind: "search";
      words: string;
      country: string;
      /** Remote jobs alone, or only the others. Without it, the list decides. */
      remote?: boolean;
      /** For a list that answers only to a key. */
      access?: UsajobsAccess;
    }
  | { kind: "job"; company: string; job: string };

export interface Question {
  model: "haiku" | "sonnet";
  system: string;
  prompt: string;
  /** A JSON Schema. Claude can only answer in this shape. */
  schema: unknown;
}

/** Everything the screens can't do themselves. The installed app does it in Rust. */
export interface Native {
  /** True for the made-up person and jobs, where nothing leaves the page. */
  sample: boolean;
  db: Db;
  now: () => Date;
  /** The version of the Claude Code on this computer. Throws, in words, when there is none. */
  claudeVersion: () => Promise<string>;
  /** Whether that Claude Code is signed in, or null when it can't say. */
  claudeSignedIn: () => Promise<boolean | null>;
  askClaude: (question: Question) => Promise<unknown>;
  /** A company's public list, from the job at `from` on where it comes in pages. */
  readBoard: (kind: BoardKind, token: string, from?: number) => Promise<string>;
  /** One job on a board whose list leaves out the words. The body is there only with a status of 200. */
  readBoardJob: (kind: BoardKind, token: string, job: string) => Promise<{ status: number; body: string }>;
  /** What a public list answers. The body is there only with a status of 200. */
  readList: (list: ListKind, question: ListQuestion) => Promise<{ status: number; body: string }>;
  /** Whether a link opens, and the page's title. */
  look: (url: string) => Promise<{ opens: boolean; title: string }>;
  /** Saves into Downloads and says where. */
  saveFile: (name: string, bytes: Uint8Array) => Promise<string>;
  /** Saves the browser extension into Documents, shows the folder, and says where it is. */
  saveExtension: () => Promise<string>;
  /** Why the browser extension can't reach the app, in words, or null when it can. */
  extensionProblem: () => Promise<string | null>;
  openUrl: (url: string) => Promise<void>;
  /** What erasing the database leaves: deletes the copies made before updates and replaces the extension's key. */
  afterErase: () => Promise<void>;
  /** Called at the start and every five minutes. Returns a way to stop. */
  onTick: (work: () => void) => () => void;
  /** Answers the browser extension. Returns a way to stop. */
  onBridge: (answer: (question: unknown) => Promise<unknown>) => () => void;
}
