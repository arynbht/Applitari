import wasm from "sql.js/dist/sql-wasm.wasm?url";
import { memoryDb } from "@/data/memory";
import { fillSample, fillSent, SAMPLE_NOW, writtenAlready } from "@/sample/fill";
import { fillLetters } from "@/sample/letters";
import { fillRoles } from "@/sample/roles";
import { fillSearches } from "@/sample/searches";
import { fillVersions, suggestedAlready } from "@/sample/versions";
import type { Native } from "./native";

const onlyInstalled = async (): Promise<never> => {
  throw new Error("This is the sample. The installed app does this with your own Claude Code.");
};

/** A made-up person in an ordinary web page, or nobody yet with `?first`. Nothing is saved, sent or fetched. */
export async function sampleNative(): Promise<Native> {
  const db = await memoryDb(() => wasm);
  if (!new URLSearchParams(window.location.search).has("first")) {
    await fillSample(db);
    await fillSent(db);
    await fillSearches(db);
    await fillVersions(db);
    await fillLetters(db);
    await fillRoles(db);
  }
  return {
    sample: true,
    db,
    now: () => new Date(SAMPLE_NOW),
    claudeVersion: onlyInstalled,
    claudeSignedIn: onlyInstalled,
    saveExtension: onlyInstalled,
    askClaude: async (question) => writtenAlready(question) ?? suggestedAlready(question) ?? onlyInstalled(),
    readBoard: onlyInstalled,
    readBoardJob: onlyInstalled,
    readList: onlyInstalled,
    look: async () => ({ opens: true, title: "" }),
    async saveFile(name, bytes) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      return name;
    },
    extensionProblem: async () => null,
    openUrl: async () => undefined,
    afterErase: async () => undefined,
    onTick: () => () => undefined,
    onBridge: () => () => undefined,
  };
}
