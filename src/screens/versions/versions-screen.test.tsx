// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { App } from "@/app";
import { rewordLine, resumeFor } from "@/data/resumes";
import { addVersion, allVersions, factsIn, putInVersion } from "@/data/versions";
import { fillSample } from "@/sample/fill";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const at = (hash: string) => {
  window.location.hash = hash;
  render(<App native={native} />);
  return userEvent.setup();
};
const headline = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const dialog = () => within(screen.getByRole("dialog"));

async function versionWith(name: string, ...facts: string[]) {
  const id = await addVersion(native, name, "none");
  for (const fact of facts) await putInVersion(native, id, fact);
  return id;
}

describe("my résumé versions", () => {
  test("start empty, and adding one opens it with its facts", async () => {
    const user = at("#/versions");
    await headline("You have no résumé versions.");
    await user.click(button("Add a version"));
    await user.type(dialog().getByRole("textbox", { name: "Name" }), "Support");
    await user.click(dialog().getByRole("button", { name: "Add it" }));
    await headline("Support.");
    expect(screen.getByText(/It is your usual one/)).toBeTruthy();
    expect(screen.getAllByRole("checkbox", { checked: true }).length).toBeGreaterThan(0);
  });

  test("take a fact in and out, and keep the order I give them", async () => {
    const id = await versionWith("Data", "booking", "timetable");
    const user = at(`#/versions/${id}`);
    await headline("Data.");
    await user.click(screen.getByRole("checkbox", { name: /stock app/ }));
    await waitFor(async () => expect(await factsIn(native.db, id)).toEqual(["booking", "timetable", "stock"]));
    await user.click(button(/^Move up: Cut the time/));
    await waitFor(async () => expect(await factsIn(native.db, id)).toEqual(["timetable", "booking", "stock"]));
    await user.click(screen.getByRole("checkbox", { name: /stock app/ }));
    await waitFor(async () => expect(await factsIn(native.db, id)).toEqual(["timetable", "booking"]));
  });

  test("can be renamed and deleted", async () => {
    const id = await versionWith("Data", "booking");
    const user = at(`#/versions/${id}`);
    await headline("Data.");
    await user.click(button("Rename"));
    await user.clear(dialog().getByRole("textbox", { name: "Name" }));
    await user.type(dialog().getByRole("textbox", { name: "Name" }), "Numbers");
    await user.click(dialog().getByRole("button", { name: "Save the name" }));
    await headline("Numbers.");
    await user.click(button("Delete"));
    await user.click(dialog().getByRole("button", { name: "Delete it" }));
    await headline("You have no résumé versions.");
    expect(await allVersions(native.db)).toEqual([]);
  });

  test("download as a page of my facts, unless there are none on it", async () => {
    const id = await versionWith("Data", "booking");
    const bare = await versionWith("Bare");
    const user = at(`#/versions/${id}`);
    await headline("Data.");
    await user.click(button("Download the PDF"));
    expect(await screen.findByText("Saved as Ines Calder, Data.pdf.")).toBeTruthy();
    window.location.hash = `#/versions/${bare}`;
    await headline("Bare.");
    expect(button("Download the PDF").disabled).toBe(true);
  });
});

describe("a job's résumé", () => {
  const lines = async () => (await resumeFor(native.db, "tidewell"))!.places.flatMap((p) => p.lines);

  test("starts from the version I choose, and says which", async () => {
    await versionWith("Front end", "stock");
    await versionWith("Data", "timetable");
    await rewordLine(native.db, "tidewell-resume-timetable", "Made timetables faster.");
    const user = at("#/resume/tidewell");
    await headline(/Tidewell/);
    await user.click(button("Choose a version"));
    expect(dialog().getByText(/They replace every line you changed/)).toBeTruthy();
    await user.click(dialog().getByRole("button", { name: "Start from Data" }));
    expect(await screen.findByText(/Started from “Data”/)).toBeTruthy();
    expect((await lines()).map((l) => l.factId)).toEqual(["timetable"]);
    expect(screen.getByRole("heading", { name: "Left out" })).toBeTruthy();
  });

  test("gets Claude's suggestion with its reason, and nothing changes until I choose", async () => {
    await versionWith("Front end", "stock");
    const data = await versionWith("Data", "timetable");
    const before = await lines();
    const user = at("#/resume/tidewell");
    await headline(/Tidewell/);
    await user.click(button("Choose a version"));
    native.answers.push({ id: data, reason: "It shows your work on the sailing timetable." });
    await user.click(dialog().getByRole("button", { name: "Ask Claude which fits best" }));
    expect(
      await dialog().findByText("Claude suggests this one. It shows your work on the sailing timetable."),
    ).toBeTruthy();
    expect(await lines()).toEqual(before);
  });

  test("with no lines can't be downloaded", async () => {
    await native.db.batch([{ sql: "delete from resume_lines where resume_id = 'tidewell-resume'" }]);
    at("#/resume/tidewell");
    await screen.findByText(/Every line is left out/);
    expect(button("Download the PDF").disabled).toBe(true);
  });
});
