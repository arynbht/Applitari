import { describe, expect, test } from "vitest";
import { resumeFileName } from "./resume";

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
