import type { Db } from "@/data/db";

export type BoardKind = "greenhouse" | "lever" | "ashby";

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
  askClaude: (question: Question) => Promise<unknown>;
  readBoard: (kind: BoardKind, token: string) => Promise<string>;
  /** Whether a link opens, and the page's title. */
  look: (url: string) => Promise<{ opens: boolean; title: string }>;
  /** Saves into Downloads and says where. */
  saveFile: (name: string, bytes: Uint8Array) => Promise<string>;
  /** Saves the browser extension into Documents, shows the folder, and says where it is. */
  saveExtension: () => Promise<string>;
  openUrl: (url: string) => Promise<void>;
  /** Called at the start and every five minutes. Returns a way to stop. */
  onTick: (work: () => void) => () => void;
  /** Answers the browser extension. Returns a way to stop. */
  onBridge: (answer: (question: unknown) => Promise<unknown>) => () => void;
}
