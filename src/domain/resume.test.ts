import { describe, expect, test } from "vitest";
import { RESUME_SECTIONS, resumeFileName, shortLink } from "./resume";

describe("a résumé's sections", () => {
  test("come as work, then projects, then study", () => {
    expect(RESUME_SECTIONS).toEqual([
      ["work", "Work"],
      ["project", "Projects"],
      ["study", "Study"],
    ]);
  });
});

describe("a link on the résumé", () => {
  test("reads without https:// or a closing slash", () => {
    expect(shortLink("https://example.com/ines/")).toBe("example.com/ines");
    expect(shortLink("HTTP://example.com")).toBe("example.com");
    expect(shortLink("example.com/ines")).toBe("example.com/ines");
  });
});

describe("the résumé's file name", () => {
  test("names the person and the company", () => {
    expect(resumeFileName("Ines Calder", "Tidewell Energy")).toBe("Ines Calder, Tidewell Energy.pdf");
    expect(resumeFileName("Łucja Muñoz-Šimić", "Corbin Medical")).toBe("Łucja Muñoz-Šimić, Corbin Medical.pdf");
  });

  test("has nothing a computer refuses in a file name", () => {
    expect(resumeFileName(" Ines  Calder ", 'A/B\\C: "Labs"? <new>|*\n Inc.')).toBe(
      "Ines Calder, A B C Labs new Inc.pdf",
    );
    expect(resumeFileName("../..", "")).toBe("Résumé.pdf");
    expect(resumeFileName("Ines Calder", "")).toBe("Ines Calder.pdf");
    expect(resumeFileName("Ines Calder", "x".repeat(300)).length).toBeLessThanOrEqual(84);
  });
});
