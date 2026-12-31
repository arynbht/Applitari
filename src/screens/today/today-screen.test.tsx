// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { fakeNative } from "@test/native";
import { savePlace, allPlaces, saveFact } from "@/data/facts";
import { AppContext } from "@/ui/app-context";
import { TodayScreen } from "./today-screen";

afterEach(cleanup);

test("sends me to my proof first, and to the jobs once I have some", async () => {
  const native = await fakeNative();
  const show = () =>
    render(
      <AppContext value={{ native, version: 0, changed: () => undefined }}>
        <TodayScreen />
      </AppContext>,
    );
  show();
  expect((await screen.findByRole("link", { name: "Go to My proof" })).getAttribute("href")).toBe("#/proof");
  cleanup();

  await savePlace(native, { kind: "work", name: "Harbor", role: "", town: "", started: null, ended: null });
  const [place] = await allPlaces(native.db);
  await saveFact(native, { placeId: place!.id, text: "Tied the ropes", skills: [] });
  show();
  expect(await screen.findByRole("link", { name: "Go to Jobs" })).toBeTruthy();
});
