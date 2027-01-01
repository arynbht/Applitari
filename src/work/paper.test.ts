// @vitest-environment happy-dom
import { crc32 } from "node:zlib";
import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative } from "@test/native";
import { resumeFor } from "@/data/resumes";
import { writeFor } from "@/domain/country";
import { letterAround, type Paper } from "@/domain/letter";
import type { Resume } from "@/domain/resume";
import { fillSample } from "@/sample/fill";
import { makeFile } from "./paper";

const noPdf = async () => Promise.reject(new Error("This one is for Word."));

/** What a zip holds, read from the list at its end as any program would. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const files = new Map<string, string>();
  let at = view.getUint32(end + 16, true);
  for (let n = 0; n < view.getUint16(end + 10, true); n++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const [sum, size] = [view.getUint32(at + 16, true), view.getUint32(at + 24, true)];
    const [nameSize, start] = [view.getUint16(at + 28, true), view.getUint32(at + 42, true)];
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameSize));
    expect(view.getUint32(start, true)).toBe(0x04034b50);
    const own = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    const body = bytes.subarray(own, own + size);
    expect(crc32(body), name).toBe(sum);
    files.set(name, new TextDecoder("utf-8", { fatal: true }).decode(body));
    at += 46 + nameSize;
  }
  expect(at).toBe(end);
  return files;
}

function readXml(text: string): Document {
  const read = new DOMParser().parseFromString(text, "application/xml");
  expect(read.getElementsByTagName("parsererror"), text).toHaveLength(0);
  return read;
}

async function open(paper: Paper) {
  const files = unzip(await makeFile(paper, "docx", noPdf));
  const parts = new Map([...files].map(([name, text]) => [name, readXml(text)]));
  const paragraphs = [...parts.get("word/document.xml")!.getElementsByTagName("w:p")].map((p) => ({
    look: p.getElementsByTagName("w:pStyle")[0]!.getAttribute("w:val"),
    text: [...p.getElementsByTagName("*")]
      .map((e) => (e.tagName === "w:br" ? "\n" : e.tagName === "w:t" ? e.textContent : ""))
      .join(""),
  }));
  const links = [...parts.get("word/_rels/document.xml.rels")!.getElementsByTagName("Relationship")]
    .filter((r) => r.getAttribute("TargetMode") === "External")
    .map((r) => r.getAttribute("Target"));
  return { files, parts, paragraphs, links };
}

let resume: Resume;
beforeEach(async () => {
  const app = await fakeNative();
  await fillSample(app.db);
  resume = (await resumeFor(app.db, "tidewell"))!;
});

describe("the résumé for Word", () => {
  test("says exactly what the résumé says, in the order it is read, with real headings and lists", async () => {
    const { paragraphs } = await open({ ...resume, places: [resume.places[0]!, resume.places.at(-1)!] });
    const lines = (place: Resume["places"][number]) => place.lines.map((l) => ({ look: "ListBullet", text: l.text }));
    expect(paragraphs).toEqual([
      { look: "Title", text: "Ines Calder" },
      { look: "Subtitle", text: "Software engineer" },
      {
        look: "Normal",
        text: "ines.calder@example.com, 555 0142, Portland, Maine, code.example/ines, ines-calder.example",
      },
      { look: "Heading1", text: "Work" },
      { look: "Heading2", text: "Halden Ferries" },
      { look: "Normal", text: "Software engineer. Portland, Maine. Jun 2023 to now" },
      ...lines(resume.places[0]!),
      { look: "Heading1", text: "Study" },
      { look: "Heading2", text: resume.places.at(-1)!.name },
      expect.objectContaining({ look: "Normal" }),
      ...lines(resume.places.at(-1)!),
      { look: "Heading1", text: "Skills" },
      { look: "Normal", text: resume.skills.join(", ") },
    ]);
  });

  test("is on the paper people print on where the person is", async () => {
    const size = async () =>
      (await open({ ...resume, person: { ...resume.person, place: "" } })).files
        .get("word/document.xml")!
        .match(/<w:pgSz [^>]+>/)![0];
    writeFor("US");
    expect(await size()).toContain('w:w="12240" w:h="15840"');
    writeFor("GB");
    expect(await size()).toContain('w:w="11906" w:h="16838"');
    writeFor("");
  });

  test("has one column and no table, text box or picture", async () => {
    const { files } = await open(resume);
    expect(files.get("word/document.xml")).not.toMatch(/<w:(?:tbl|cols|drawing|pict|txbxContent)\b/);
  });

  test("names every part, look, list and link it uses", async () => {
    const { files, parts, paragraphs, links } = await open(resume);
    const types = [...parts.get("[Content_Types].xml")!.getElementsByTagName("Override")];
    for (const part of types) expect(files.has(part.getAttribute("PartName")!.slice(1))).toBe(true);
    const looks = [...parts.get("word/styles.xml")!.getElementsByTagName("w:style")];
    expect(looks.map((s) => s.getAttribute("w:styleId"))).toEqual(
      expect.arrayContaining(paragraphs.map((p) => p.look)),
    );
    expect(links).toEqual(["https://code.example/ines", "https://ines-calder.example/"]);
  });

  test("keeps signs that mean something in a file, and drops what a file can't hold", async () => {
    const text = `Cut <w:p> & "waits" by 'half'\u0000\u0007 for 李 and Łucja 🚢\ud800, soft\u00adly.`;
    const [place] = resume.places;
    const odd = {
      ...resume,
      person: { ...resume.person, name: "A & <B>", links: [{ label: "", url: 'https://x.example/?a=1&b="2"' }] },
      places: [{ ...place!, lines: [{ ...place!.lines[0]!, text }] }],
    };
    const { paragraphs, links } = await open(odd);
    expect(paragraphs[0]!.text).toBe("A & <B>");
    expect(paragraphs.find((p) => p.look === "ListBullet")!.text).toBe(
      `Cut <w:p> & "waits" by 'half' for 李 and Łucja 🚢, softly.`,
    );
    expect(links).toEqual(["https://x.example/?a=1&b=%222%22"]);
  });

  test("leaves out what I have nothing for", async () => {
    const person = { ...resume.person, headline: "", phone: "", links: [] };
    const { paragraphs } = await open({ person, places: [], skills: [] });
    expect(paragraphs.map((p) => p.text)).toEqual(["Ines Calder", "ines.calder@example.com, Portland, Maine"]);
  });
});

test("the letter for Word has my details on top, then each paragraph, and my name on its own line", async () => {
  const text = letterAround({ title: "Engineer", company: "Kestrel & Co" }, "Ines Calder", ["I did it."]);
  const { paragraphs } = await open({ person: resume.person, text });
  expect(paragraphs.slice(3)).toEqual(
    [
      "Hello,",
      "I’m applying for the Engineer job at Kestrel & Co. I did it.",
      "I’d be glad to talk it through.",
      "Best regards,\nInes Calder",
    ].map((text) => ({ look: "BodyText", text })),
  );
});
