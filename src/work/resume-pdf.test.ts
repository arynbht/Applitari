import { readFileSync } from "node:fs";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, test } from "vitest";
import { plainLetters, signNotInFont } from "@/domain/font";
import type { Resume, ResumePlace } from "@/domain/resume";
import { letterPdf, resumePdf } from "./resume-pdf";

const font = readFileSync("src/ui/fonts/HankenGrotesk-Regular.ttf");
const bold = readFileSync("src/ui/fonts/HankenGrotesk-Bold.ttf");

const MARGIN = 0.7 * 72;

const person: Resume["person"] = {
  name: "Ines Calder",
  headline: "Software engineer",
  email: "ines.calder@example.com",
  phone: "555 0142",
  place: "Portland, Maine",
  links: [
    { label: "Code", url: "https://code.example/ines" },
    { label: "Website", url: "ines-calder.example" },
  ],
};

function place(kind: ResumePlace["kind"], name: string, texts: string[]): ResumePlace {
  return {
    id: name,
    kind,
    name,
    role: `Role at ${name}`,
    town: "",
    started: "2021-07",
    ended: "2023-05",
    lines: texts.map((text, i) => ({ id: `${name}-${i}`, text, factId: "f", fact: text, standing: "word" })),
  };
}

const resume: Resume = {
  person,
  places: [
    place("work", "Halden Ferries", ["Runs the booking APIs on AWS.", "Moved ticket sales off an old system."]),
    place("project", "Tidebook", ["Made a free tide and weather page for small boats."]),
    place("study", "Wexford State University", ["Wrote the flight computer software in C."]),
  ],
  skills: ["AWS", "PostgreSQL", "C"],
};

/** Each page as the rows of words a reader of the file finds, in the file's own order. */
const read = async (made: Resume) => rowsOf(await resumePdf(made, font, bold));

async function rowsOf(file: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(file) });
  const pdf = await task.promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const items = (await page.getTextContent()).items.flatMap((item) =>
      "str" in item && item.str.trim()
        ? [{ text: item.str, x: item.transform[4] as number, y: item.transform[5] as number, width: item.width }]
        : [],
    );
    const rows: { y: number; text: string }[] = [];
    for (const item of items) {
      const row = rows.at(-1);
      if (row && Math.abs(row.y - item.y) < 1) row.text += ` ${item.text}`;
      else rows.push({ y: item.y, text: item.text });
    }
    const links = (await page.getAnnotations()).map((a: { url?: string }) => a.url);
    pages.push({ size: page.view, items, rows: rows.map((r) => r.text.replace(/\s+/g, " ")), links });
  }
  await task.destroy();
  return pages;
}

const words = (pages: Awaited<ReturnType<typeof read>>) => pages.flatMap((p) => p.rows).join(" ");

function expectInOrder(text: string, parts: string[]) {
  let from = 0;
  for (const part of parts) {
    const at = text.indexOf(part, from);
    expect(at, `"${part}" is missing or out of order in: ${text}`).toBeGreaterThanOrEqual(0);
    from = at + part.length;
  }
}

describe("the résumé as a file", () => {
  test("is a US Letter page with the person on top, then each part with its dates and bulleted lines", async () => {
    const pages = await read(resume);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.size).toEqual([0, 0, 612, 792]);
    expect(pages[0]!.rows[0]).toBe("Ines Calder");
    expectInOrder(words(pages), [
      "Ines Calder",
      "Software engineer",
      "ines.calder@example.com, 555 0142, Portland, Maine, code.example/ines, ines-calder.example",
      "Work",
      "Halden Ferries",
      "Role at Halden Ferries. Jul 2021 to May 2023",
      "• Runs the booking APIs on AWS.",
      "• Moved ticket sales off an old system.",
      "Projects",
      "Tidebook",
      "• Made a free tide and weather page for small boats.",
      "Study",
      "Wexford State University",
      "• Wrote the flight computer software in C.",
      "Skills",
      "AWS, PostgreSQL, C",
    ]);
  });

  test("is on A4 when the person is in a country that prints on it, with the same margins", async () => {
    const [page] = await read({ ...resume, person: { ...person, place: "Leeds, United Kingdom" } });
    expect(page!.size.map(Math.round)).toEqual([0, 0, 595, 842]);
    expect(Math.max(...page!.items.map((item) => item.x + item.width))).toBeLessThanOrEqual(595.28 - MARGIN + 0.5);
  });

  test("has links a reader can click", async () => {
    const [page] = await read(resume);
    expect(page!.links).toEqual(["https://code.example/ines", "https://ines-calder.example/"]);
  });

  test("leaves out the parts the person has nothing for", async () => {
    const pages = await read({
      person: { ...person, headline: "", phone: "", links: [] },
      places: [place("project", "Tidebook", ["Made a tide page."])],
      skills: [],
    });
    expect(pages[0]!.rows.slice(0, 3)).toEqual(["Ines Calder", "ines.calder@example.com, Portland, Maine", "Projects"]);
    expect(words(pages)).not.toMatch(/Work|Study|Skills/);
  });

  test("wraps long lines, and an unbroken address, inside the margins", async () => {
    const long = "Kept both ticket systems in step until every boat had switched over. ".repeat(6).trim();
    const address = `https://code.example/${"a".repeat(200)}`;
    const pages = await read({
      person: { ...person, links: [{ label: "Code", url: address }] },
      places: [place("work", "Halden Ferries", [long])],
      skills: Array.from({ length: 60 }, (_, i) => `Skill${i}`),
    });
    for (const { x, y, width } of pages.flatMap((p) => p.items)) {
      expect(x).toBeGreaterThanOrEqual(MARGIN - 0.01);
      expect(x + width).toBeLessThanOrEqual(612 - MARGIN + 0.01);
      expect(y).toBeGreaterThanOrEqual(MARGIN);
    }
    expect(words(pages)).toContain(long);
    expect(words(pages).replace(/ /g, "")).toContain("a".repeat(200));
    expect(pages[0]!.links.every((url) => url === address)).toBe(true);
  });

  test.each([0, 1, 2, 3, 4, 5, 6, 7])(
    "goes on to a second page without splitting a line or stranding a name (%i extra lines first)",
    async (extra) => {
      const text = (name: string, i: number) =>
        `${name} line ${i} ${"kept the sailing timetable quick to load for everyone ".repeat(2)}done ${name} ${i}.`;
      const places = Array.from({ length: 14 }, (_, p) => {
        const name = `Employer${p}`;
        return place(
          "work",
          name,
          Array.from({ length: p === 0 ? 1 + extra : 3 }, (_, i) => text(name, i)),
        );
      });
      const pages = await read({ person, places, skills: ["AWS"] });

      expect(pages.length).toBeGreaterThan(1);
      for (const line of places.flatMap((p) => p.lines)) {
        expect(pages.filter((page) => words([page]).includes(line.text))).toHaveLength(1);
      }
      for (const page of pages) {
        expect(page.rows.at(-1)).not.toMatch(/^(Work|Skills|Employer\d+|Role at .*)$/);
      }
    },
  );

  test("keeps every letter of a name from anywhere", async () => {
    const name = "Łucja Muñoz-Šimić";
    const pages = await read({ ...resume, person: { ...person, name: name.normalize("NFD") } });
    expect(pages[0]!.rows[0]).toBe(name);
  });

  test("keeps letters that are often drawn joined", async () => {
    const line = "Fixed the office’s offline traffic filter fifty times.";
    const pages = await read({ ...resume, places: [place("work", "Halden Ferries", [line])] });
    expect(words(pages)).toContain(line);
  });

  test("drops what can't be seen in pasted text, and writes one kind of hyphen", async () => {
    const pages = await read({ ...resume, person: { ...person, name: "Ines\u200b Cal\u00adder\u2011Moss" } });
    expect(words(pages)).toContain("Ines Calder-Moss");
  });

  test("is not made with an accent that stands alone", async () => {
    const made = resumePdf({ ...resume, person: { ...person, name: "Ines Q\u0338" } }, font, bold);
    await expect(made).rejects.toThrow("can’t write");
  });

  test("links only to a web page", async () => {
    const links = ["code.example:8080/ines", "javascript:alert(1)"].map((url) => ({ label: "", url }));
    const [page] = await read({ ...resume, person: { ...person, links } });
    expect(page!.links).toEqual(["https://code.example:8080/ines"]);
  });

  test("is not made with a letter the font cannot draw, and says which", async () => {
    const made = resumePdf({ ...resume, person: { ...person, name: "Ines 李" } }, font, bold);
    await expect(made).rejects.toThrow("The résumé font can’t write “李”. Take it out and try again.");
  });
});

describe("the cover letter as a file", () => {
  const text = "Hello,\n\nI moved ticket sales off an old system.\n\nBest regards,\nInes Calder";

  test("has the résumé's top, then the letter, with my name on its own line", async () => {
    const [page] = await rowsOf(await letterPdf({ person, text }, font, bold));
    expect(page!.rows).toEqual([
      "Ines Calder",
      "Software engineer",
      "ines.calder@example.com, 555 0142, Portland, Maine, code.example/ines, ines-calder.example",
      "Hello,",
      "I moved ticket sales off an old system.",
      "Best regards,",
      "Ines Calder",
    ]);
  });

  test("never leaves my sign-off alone on a second page", async () => {
    for (const lines of [30, 34, 38, 42, 46]) {
      const long = Array.from({ length: lines }, (_, i) => `Paragraph ${i}.`).join("\n\n");
      const pages = await rowsOf(
        await letterPdf({ person, text: `${long}\n\nBest regards,\nInes Calder` }, font, bold),
      );
      const last = pages.at(-1)!.rows;
      expect(last.indexOf("Best regards,")).toBeGreaterThan(0);
    }
  });
});

test("the list of what the font can write is the font's own", async () => {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  for (const bytes of [font, bold]) {
    const has = new Set((await pdf.embedFont(bytes)).getCharacterSet());
    const wrong = Array.from({ length: 0x11000 }, (_, code) => String.fromCodePoint(code)).filter(
      (sign) =>
        !/[\s\p{M}\p{C}]/u.test(sign) &&
        plainLetters(sign) === sign &&
        has.has(sign.codePointAt(0)!) === (signNotInFont(sign) !== undefined),
    );
    expect(wrong).toEqual([]);
  }
});
