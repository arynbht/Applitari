import type { Db } from "@/data/db";
import { memoryDb } from "@/data/memory";
import type { Native, Question } from "@/native/native";

export interface FakeNative extends Native {
  /** What Claude was asked, in order. */
  asked: Question[];
  /** What Claude will answer, in order. An Error is thrown. */
  answers: unknown[];
  opened: string[];
  saved: { name: string; bytes: Uint8Array }[];
}

/** The app with nothing outside it: a real, empty database and answers a test wrote. */
export async function fakeNative(more: Partial<Native> = {}): Promise<FakeNative> {
  const db: Db = await memoryDb();
  const fake: FakeNative = {
    sample: false,
    db,
    now: () => new Date("2026-12-09T15:00:00Z"),
    asked: [],
    answers: [],
    opened: [],
    saved: [],
    claudeVersion: async () => "test",
    claudeSignedIn: async () => true,
    saveExtension: async () => "Documents/Applitari extension",
    extensionProblem: async () => null,
    afterErase: async () => undefined,
    async askClaude(question) {
      fake.asked.push(question);
      const answer = fake.answers.shift();
      if (answer instanceof Error) throw answer;
      if (answer === undefined) throw new Error("The test gave Claude no answer for this.");
      return answer;
    },
    readBoard: async () => "",
    readBoardJob: async () => ({ status: 404, body: "" }),
    readList: async () => ({ status: 200, body: '{"jobs":[]}' }),
    look: async () => ({ opens: true, title: "" }),
    async saveFile(name, bytes) {
      fake.saved.push({ name, bytes });
      return name;
    },
    async openUrl(url) {
      fake.opened.push(url);
    },
    onTick: () => () => undefined,
    onBridge: () => () => undefined,
    ...more,
  };
  return fake;
}
