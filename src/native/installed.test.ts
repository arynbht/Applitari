// @vitest-environment happy-dom
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, expect, test } from "vitest";
import { installed } from "./installed";

afterEach(clearMocks);

/** The program refuses with plain words, and not with an error. */
const refuseWith = (words: string) =>
  mockIPC(() => {
    throw words as unknown as Error;
  });

test("says what to do when nothing opens a link", async () => {
  refuseWith("No application knows how to open it");
  await expect(installed.openUrl("https://tidewell.example/jobs/1")).rejects.toThrow(
    "Your browser didn’t open. The address is https://tidewell.example/jobs/1",
  );
  await expect(installed.openUrl("mailto:ines@tidewell.example?body=Hello")).rejects.toThrow("No mail program opened.");
});

test("passes on what the program says as an error", async () => {
  refuseWith("The file didn’t save.");
  await expect(installed.saveFile("a.pdf", new Uint8Array())).rejects.toThrow(new Error("The file didn’t save."));
});

test("looks for what is due as soon as the screens are open, and doesn't wait for the next tick", () => {
  mockIPC(() => 1);
  let looks = 0;
  installed.onTick(() => looks++);
  expect(looks).toBe(1);
});
