// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { answersFor } from "@/data/applications";
import { insert } from "@/data/db";
import { resumeFor } from "@/data/resumes";
import type { Job } from "@/data/today";
import { fillSample } from "@/sample/fill";
import { AppContext } from "@/ui/app-context";
import { Application } from "./application";

const larkfield: Job = {
  id: "new",
  company: "Larkfield",
  title: "Engineer",
  place: "",
  url: "",
  payMin: null,
  payMax: null,
  paySaid: "",
  publicList: null,
  state: null,
  asks: [],
};

const tidewell: Job = { ...larkfield, id: "tidewell", company: "Tidewell Energy", state: "ready" };

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  await native.db.batch([
    insert("jobs", { id: "new", company: "Larkfield", title: "Engineer", posting: "Run AWS.", found_at: "now" }),
  ]);
  window.location.hash = "";
});
afterEach(cleanup);

test("makes the résumé and brings in my saved answers, then shows me the résumé", async () => {
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application job={larkfield} next={() => {}} />
    </AppContext>,
  );
  await userEvent.setup().click(screen.getByRole("button", { name: "Make the résumé" }));
  await waitFor(() => expect(window.location.hash).toBe("#/resume/new"));
  expect((await resumeFor(native.db, "new"))!.places.length).toBeGreaterThan(0);
  const saved = await native.db.all("select key from saved_answers");
  expect(saved.length).toBeGreaterThan(0);
  expect(await answersFor(native, "new")).toHaveLength(saved.length);
});

test("a job from a public list says it opens their page, and promises no filled-in form", async () => {
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application
        job={{ ...larkfield, state: "approved", publicList: "himalayas", url: "https://x.example" }}
        next={() => {}}
      />
    </AppContext>,
  );
  await userEvent.setup().click(screen.getByRole("button", { name: "Open their page" }));
  expect(native.opened).toEqual(["https://x.example"]);
  expect(screen.getByText(/The extension doesn’t fill anything in on Himalayas/)).toBeTruthy();
});

test("an application with an empty résumé says so, leads to the résumé and can't be approved", async () => {
  await native.db.batch([{ sql: "delete from resume_lines where resume_id = 'tidewell-resume'" }]);
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application job={tidewell} next={() => {}} />
    </AppContext>,
  );
  expect(await screen.findByText(/Every line is left out/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open the résumé" }).getAttribute("href")).toBe("#/resume/tidewell");
  expect(screen.queryByRole("button", { name: "Approve and apply" })).toBeNull();
});
