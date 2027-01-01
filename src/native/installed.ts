import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Native } from "./native";

/** Rust sends its errors as sentences. Make them errors, so every caller handles one kind. */
async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
}

function hear<T>(event: string, work: (payload: T) => void): () => void {
  const stop = listen<T>(event, (e) => work(e.payload));
  return () => void stop.then((off) => off());
}

/** The installed app. */
export const installed: Native = {
  sample: false,
  db: {
    all: (sql, params = []) => call("db_all", { statement: { sql, params } }),
    batch: (statements) => call("db_batch", { statements }),
  },
  now: () => new Date(),
  claudeVersion: async () => (await call<{ version: string }>("claude_find")).version,
  claudeSignedIn: () => call("claude_signed_in"),
  askClaude: (question) => call("claude_ask", { question }),
  readBoard: (board, token, from) => call("board_read", { board, token, from }),
  readBoardJob: (board, token, job) => call("board_job_read", { board, token, job }),
  readList: (list, question) => call("list_read", { list, question }),
  look: (url) => call("link_look", { url }),
  saveFile: (name, bytes) => call("file_save", { name, bytes: [...bytes] }),
  saveExtension: () => call("extension_save"),
  openUrl: (url) => openUrl(url),
  afterErase: () => call("data_erased"),
  onTick: (work) => hear("tick", work),
  onBridge: (answer) =>
    hear<{ id: string; question: unknown }>("bridge", ({ id, question }) => {
      void answer(question)
        .catch((error: unknown) => ({ problem: error instanceof Error ? error.message : "Applitari couldn't answer." }))
        .then((reply) => call("bridge_answer", { id, answer: reply }));
    }),
};
