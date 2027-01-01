import { describe, expect, test, vi } from "vitest";
import { fakeNative } from "@test/native";
import { startBackground } from "./background";
import { followBoard } from "./boards";
import { EXTENSION_VERSION as version } from "./extension-version";
import { lastMorning } from "./morning";

const makePdf = async () => new Uint8Array();
const moment = () => new Promise((done) => setTimeout(done, 20));

async function started() {
  const heard: { tick?: () => void; bridge?: (question: unknown) => Promise<unknown> } = {};
  const stopped: string[] = [];
  let looks = 0;
  const native = await fakeNative({
    now: () => new Date(2026, 11, 9, 7),
    readBoard: async () => (looks++, '{"jobs":[]}'),
    onTick(work) {
      heard.tick = work;
      return () => stopped.push("tick");
    },
    onBridge(answer) {
      heard.bridge = answer;
      return () => stopped.push("bridge");
    },
  });
  await followBoard(native, "boards.greenhouse.io/tidewell");
  const changed = vi.fn();
  const failed = vi.fn();
  const stop = startBackground(native, makePdf, changed, failed);
  return { native, heard, stopped, changed, failed, stop, looks: () => looks };
}

describe("what runs by itself", () => {
  test("does the morning at a tick, once however many ticks come, and says when it changed things", async () => {
    const { native, heard, changed, looks } = await started();
    heard.tick!();
    heard.tick!();
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    await moment();
    heard.tick!();
    await moment();
    expect(looks()).toBe(1);
    expect(await lastMorning(native.db)).not.toBeNull();
  });

  test("says nothing changed at a tick with nothing due", async () => {
    const { heard, changed } = await started();
    heard.tick!();
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    await moment();
    changed.mockClear();
    heard.tick!();
    await moment();
    expect(changed).not.toHaveBeenCalled();
  });

  test("says so when the morning can't keep what it did", async () => {
    const { native, heard, failed } = await started();
    await native.db.batch([{ sql: "drop table settings", params: [] }]);
    heard.tick!();
    await vi.waitFor(() => expect(failed).toHaveBeenCalledTimes(1));
  });

  test("answers the extension and then says things changed", async () => {
    const { heard, changed } = await started();
    expect(await heard.bridge!({ version, type: "page", url: "https://jobs.lever.co/a/b" })).toEqual({ state: "none" });
    expect(changed).toHaveBeenCalledTimes(1);
  });

  test("passes on a refusal to the extension and still says things changed", async () => {
    const { heard, changed } = await started();
    await expect(heard.bridge!({ version, type: "sent", jobId: "none" })).rejects.toThrow("isn’t approved");
    expect(changed).toHaveBeenCalledTimes(1);
  });

  test("can be stopped", async () => {
    const { stop, stopped } = await started();
    stop();
    expect(stopped).toEqual(["tick", "bridge"]);
  });
});
