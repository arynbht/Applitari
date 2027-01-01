// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { savePlace } from "@/data/facts";
import { fillSample } from "@/sample/fill";
import { AppContext } from "@/ui/app-context";
import { ImportResume } from "./import-resume";

// The PDF reader is real. In Node it needs its own build for older engines, and a worker address
// Node can open, where the app gets one from Vite.
vi.mock("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url", () => ({
  default: "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
}));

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
});
afterEach(cleanup);

function InApp() {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  return (
    <AppContext value={{ native, version, changed }}>
      <div className="field">
        <ImportResume />
      </div>
    </AppContext>
  );
}

const RESUME = [
  "Ines Calder",
  "Larkspur Bakery, Baker, March 2021 to now",
  "Baked sourdough and rye bread for local cafes.",
  "Trained new starters on the deck oven.",
  "Saturday Market, Stallholder",
  "Corner Cafe",
].join("\n");

const fact = (text: string) => ({ text, skills: [] });
const place = (name: string, ...facts: ReturnType<typeof fact>[]) => ({
  kind: "work",
  name,
  role: "",
  town: "",
  started: "2021-03",
  ended: "now" as string | null,
  facts,
});

const BREAD = "Baked sourdough and rye bread for local cafes.";
const STARTERS = "Trained new starters on the deck oven.";

const answer = (places: object[], name = "Ines Calder") => ({
  person: { name, email: "", phone: "", links: [] },
  places,
});

const dialog = () => within(screen.getByRole("dialog"));
const box = (name: RegExp) => dialog().getByRole<HTMLInputElement>("checkbox", { name });
const count = async (table: "places" | "facts") =>
  (await native.db.all<{ n: number }>(`select count(*) as n from ${table}`))[0]!.n;

async function open() {
  render(<InApp />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Read my résumé" }));
  return user;
}

async function read(places: object[], name?: string) {
  native.answers = [answer(places, name)];
  const user = await open();
  await user.type(dialog().getByRole("textbox", { name: "Your résumé" }), RESUME);
  await user.click(dialog().getByRole("button", { name: "Read it" }));
  await dialog().findByRole("heading", { name: "What was found" });
  return user;
}

const addToProof = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(dialog().getByRole("button", { name: "Add to my proof" }));
};

describe("bringing in my résumé", () => {
  test("opens outside the blue field, so its buttons keep the colours of a window", async () => {
    await open();
    expect(screen.getByRole("dialog").closest(".field")).toBeNull();
  });

  test("shows what was found, all ticked", async () => {
    await read([place("Larkspur Bakery", fact(BREAD), fact(STARTERS))]);
    expect(dialog().getByRole("heading", { name: "Larkspur Bakery" })).toBeTruthy();
    expect(dialog().getByText("Mar 2021 to now")).toBeTruthy();
    expect([box(/sourdough/), box(/starters/), box(/Ines Calder/)].map((b) => b.checked)).toEqual([true, true, true]);
    expect(await count("facts")).toBe(10);
  });

  test("saves only what I ticked", async () => {
    const user = await read([
      place("Larkspur Bakery", fact(BREAD), fact(STARTERS)),
      place("Saturday Market"),
      place("Corner Cafe", fact(BREAD)),
    ]);
    const places = await count("places");
    await user.click(box(/starters/));
    await user.click(within(dialog().getByRole("region", { name: "Corner Cafe" })).getByRole("checkbox"));
    await addToProof(user);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await count("places")).toBe(places + 2);
    expect(await count("facts")).toBe(11);
    expect(await native.db.all("select name from places where name = 'Corner Cafe'")).toEqual([]);
  });

  test("leaves my empty details empty when I untick them", async () => {
    await native.db.batch([{ sql: "update person set name = '' where id = 1" }]);
    const user = await read([place("Larkspur Bakery", fact(BREAD))]);
    await user.click(box(/Ines Calder/));
    await addToProof(user);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await native.db.all("select name from person")).toEqual([{ name: "" }]);
  });

  test("asks me to tick something before it saves", async () => {
    const user = await read([place("Larkspur Bakery", fact(BREAD))]);
    await user.click(box(/sourdough/));
    await user.click(box(/Ines Calder/));
    await addToProof(user);
    expect((await dialog().findByRole("alert")).textContent).toBe("Tick what you want to add first.");
  });

  test("says what was left out and why", async () => {
    await read([
      place(
        "Larkspur Bakery",
        fact("Baked 400 loaves of sourdough and rye bread."),
        fact("Trained 30 new starters on the deck oven."),
        fact("Spearheaded artisanal fermentation programmes."),
      ),
    ]);
    expect(dialog().getByText("Two lines were left out because their numbers aren’t in your résumé.")).toBeTruthy();
    expect(dialog().getByText("One line was left out because it isn’t in your résumé’s own words.")).toBeTruthy();
  });

  test.each([
    [["Harbour Deli"], "One place was left out because its name isn’t in your résumé."],
    [["Harbour Deli", "Mill Kitchen"], "Two places were left out because their names aren’t in your résumé."],
  ])("says how many places were left out: %j", async (madeUp, sentence) => {
    await read([place("Larkspur Bakery", fact(BREAD)), ...madeUp.map((name) => place(name, fact(STARTERS)))]);
    expect(dialog().getByText(sentence)).toBeTruthy();
    expect(dialog().queryByRole("heading", { name: "Harbour Deli" })).toBeNull();
  });

  test("asks when a job ended rather than saying I’m still there", async () => {
    const user = await read([{ ...place("Larkspur Bakery", fact(BREAD)), ended: null }]);
    const region = within(dialog().getByRole("region", { name: "Larkspur Bakery" }));
    expect(region.queryByText(/to now/)).toBeNull();
    expect(region.getByText("Started Mar 2021")).toBeTruthy();
    const ended = region.getByLabelText<HTMLInputElement>("When it ended");
    expect(ended.type).toBe("month");
    expect(ended.value).toBe("");
    expect(region.getByText("Leave empty if you’re still there.")).toBeTruthy();
    await user.type(ended, "2023-05");
    await addToProof(user);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await native.db.all("select ended from places where name = 'Larkspur Bakery'")).toEqual([
      { ended: "2023-05" },
    ]);
  });

  test("saves a place as still going when I leave its end empty", async () => {
    const user = await read([{ ...place("Larkspur Bakery", fact(BREAD)), ended: null }]);
    await addToProof(user);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await native.db.all("select ended from places where name = 'Larkspur Bakery'")).toEqual([{ ended: null }]);
  });

  test("doesn’t ask when a place ended that is in my proof already", async () => {
    const there = {
      kind: "work",
      name: "Larkspur Bakery",
      role: "",
      town: "",
      started: "2021-03",
      ended: null,
    } as const;
    await savePlace(native, there);
    await read([{ ...place("Larkspur Bakery", fact(BREAD)), ended: null }]);
    await waitFor(() => expect(dialog().queryByLabelText("When it ended")).toBeNull());
  });

  test("won’t save an end I typed that is before the start", async () => {
    const places = await count("places");
    const user = await read([{ ...place("Larkspur Bakery", fact(BREAD)), ended: null }]);
    await user.type(dialog().getByLabelText("When it ended"), "2020-01");
    await addToProof(user);
    expect((await dialog().findByRole("alert")).textContent).toBe("Larkspur Bakery ends before it starts.");
    expect(await count("places")).toBe(places);
  });

  test("doesn’t ask when it ended if I’m still there", async () => {
    await read([place("Larkspur Bakery", fact(BREAD))]);
    expect(dialog().queryByLabelText("When it ended")).toBeNull();
  });

  test.each([
    ["and no details of mine", ""],
    ["beside my details", "Ines Calder"],
  ])("says only that no place’s name is in my résumé, %s", async (_with, name) => {
    const user = await read([place("Harbour Deli", fact(STARTERS))], name);
    expect(dialog().getByText("One place was left out because its name isn’t in your résumé.")).toBeTruthy();
    expect(dialog().queryByText(/No places were found/)).toBeNull();
    await user.click(dialog().getByRole("button", { name: "Paste it again" }));
    expect(dialog().getByRole<HTMLTextAreaElement>("textbox", { name: "Your résumé" }).value).toBe(RESUME);
  });

  test("still offers my details when no places were found", async () => {
    await read([]);
    expect(box(/Ines Calder/).checked).toBe(true);
  });

  test("lets me paste again when nothing was found", async () => {
    const user = await read([], "");
    expect(dialog().queryByRole("button", { name: "Add to my proof" })).toBeNull();
    await user.click(dialog().getByRole("button", { name: "Paste it again" }));
    expect(dialog().getByRole<HTMLTextAreaElement>("textbox", { name: "Your résumé" }).value).toBe(RESUME);
  });

  test("says why when Claude can't be asked", async () => {
    native.answers = [new Error("This is the sample.")];
    const user = await open();
    await user.type(dialog().getByRole("textbox", { name: "Your résumé" }), "Baker");
    await user.click(dialog().getByRole("button", { name: "Read it" }));
    expect((await dialog().findByRole("alert")).textContent).toBe("This is the sample.");
  });

  test("puts the words of a PDF in the box", async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText("Larkspur Bakery", { x: 40, y: 700, font });
    page.drawText(STARTERS, { x: 40, y: 680, font });
    const file = new File([new Uint8Array(await pdf.save())], "resume.pdf", { type: "application/pdf" });
    const user = await open();
    await user.upload(dialog().getByLabelText("Or choose a PDF"), file);
    const words = dialog().getByRole<HTMLTextAreaElement>("textbox", { name: "Your résumé" });
    await waitFor(() => expect(words.value).toBe(`Larkspur Bakery\n${STARTERS}`));
    expect(native.asked).toEqual([]);
  });

  test.each([
    ["isn't a PDF", "not a pdf", "That file couldn’t be read as a PDF. Paste your résumé’s words instead."],
    ["is too big", "x".repeat(5_000_001), "That PDF is over 5 MB. Paste your résumé’s words instead."],
  ])("says what to do when the file %s", async (_why, content, sentence) => {
    const user = await open();
    const file = new File([content], "resume.pdf", { type: "application/pdf" });
    await user.upload(dialog().getByLabelText("Or choose a PDF"), file);
    expect((await dialog().findByRole("alert")).textContent).toBe(sentence);
  });

  test("refuses a PDF too long to be a résumé, rather than reading part of it", async () => {
    const pdf = await PDFDocument.create();
    for (let page = 0; page < 11; page += 1) pdf.addPage().drawText("Baker");
    const user = await open();
    const file = new File([new Uint8Array(await pdf.save())], "book.pdf", { type: "application/pdf" });
    await user.upload(dialog().getByLabelText("Or choose a PDF"), file);
    expect((await dialog().findByRole("alert")).textContent).toBe(
      "That PDF is over ten pages. Paste your résumé’s words instead.",
    );
  });

  test("says what to do when a PDF is only a picture", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const user = await open();
    const file = new File([new Uint8Array(await pdf.save())], "scan.pdf", { type: "application/pdf" });
    await user.upload(dialog().getByLabelText("Or choose a PDF"), file);
    expect((await dialog().findByRole("alert")).textContent).toBe(
      "That PDF has no words in it, only a picture. Paste your résumé’s words instead.",
    );
  });
});
