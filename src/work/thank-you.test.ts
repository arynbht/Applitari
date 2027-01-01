import { expect, test } from "vitest";
import { fakeNative } from "@test/native";
import { fillSample, fillSent } from "@/sample/fill";
import { draftThankYou } from "./thank-you";

test("leans on one fact, and is asked not to say what was talked about", async () => {
  const app = await fakeNative();
  await fillSample(app.db);
  await fillSent(app.db);
  const good = { answer: "Thank you for your time. I built the stock app that shop staff use.", facts: ["stock"] };
  app.answers = [{ answer: "We talked for 45 minutes.", facts: ["stock"] }, good];
  expect((await draftThankYou(app, "fennick")).text).toBe(good.answer);
  expect(app.asked).toHaveLength(2);
  expect(app.asked[0]!.system).toContain("You weren't there");
  expect(app.opened).toEqual([]);
});
