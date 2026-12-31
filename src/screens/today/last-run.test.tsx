// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { insert } from "@/data/db";
import { AppContext } from "@/ui/app-context";
import { LastRun } from "./last-run";

afterEach(cleanup);

function Host({ native }: { native: FakeNative }) {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  return (
    <AppContext value={{ native, version, changed }}>
      <LastRun />
    </AppContext>
  );
}

const day = (date: number, hour: number) => new Date(2026, 11, date, hour).toISOString();

const THIS_MORNING = { when: day(9, 7), found: 14, closed: 0, read: 6, prepared: 3, problems: [] as string[] };

async function shown(run: Partial<typeof THIS_MORNING> = {}, sample = false) {
  const native = await fakeNative({ now: () => new Date(2026, 11, 9, 15), sample });
  const value = JSON.stringify({ ...THIS_MORNING, ...run });
  await native.db.batch([insert("settings", { key: "last_morning", value })]);
  return render(<Host native={native} />);
}

describe("the line about the last look", () => {
  test("says what this morning did", async () => {
    await shown();
    expect(await screen.findByText("This morning: 14 new jobs, 6 read, 3 prepared.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Look again now" })).toBeTruthy();
  });

  test("puts the problems after it", async () => {
    await shown({ found: 1, read: 0, prepared: 0, problems: ["Broken: There is no job board by that name."] });
    const line = "This morning: 1 new job, none read, none prepared. Broken: There is no job board by that name.";
    expect(await screen.findByText(line)).toBeTruthy();
  });

  test.each([
    ["Today", day(9, 13)],
    ["Last time", day(8, 7)],
  ])("starts with %s when it wasn't this morning", async (start, when) => {
    await shown({ when, found: 0 });
    expect(await screen.findByText(`${start}: no new jobs, 6 read, 3 prepared.`)).toBeTruthy();
  });

  test("looks again when I ask and shows what it did", async () => {
    await shown();
    await userEvent.click(await screen.findByRole("button", { name: "Look again now" }));
    expect(await screen.findByText("Today: no new jobs, none read, none prepared.")).toBeTruthy();
  });

  test("isn't there in the sample", async () => {
    const { container } = await shown({}, true);
    await new Promise((done) => setTimeout(done, 20));
    expect(container.textContent).toBe("");
  });
});
