import { describe, expect, test } from "vitest";
import { markQuotes } from "./marks";

const POSTING = "You run what you write. You know Terraform and AWS.";

const rebuilt = (pieces: { text: string }[]) => pieces.map((p) => p.text).join("");

describe("marking a posting's quotes", () => {
  test("splits the posting into plain words and quoted words, naming the ask", () => {
    expect(markQuotes(POSTING, [{ id: "aws", quote: "Terraform and AWS" }])).toEqual([
      { text: "You run what you write. You know ", asks: [] },
      { text: "Terraform and AWS", asks: ["aws"] },
      { text: ".", asks: [] },
    ]);
  });

  test("gives back the whole posting when nothing is quoted", () => {
    expect(markQuotes(POSTING, [])).toEqual([{ text: POSTING, asks: [] }]);
  });

  test("names every ask that shares one quote, and writes the words once", () => {
    const pieces = markQuotes(POSTING, [
      { id: "terraform", quote: "Terraform and AWS" },
      { id: "aws", quote: "Terraform and AWS" },
    ]);
    expect(pieces[1]).toEqual({ text: "Terraform and AWS", asks: ["terraform", "aws"] });
    expect(rebuilt(pieces)).toBe(POSTING);
  });

  test("splits where quotes overlap, without losing or doubling a word", () => {
    const pieces = markQuotes(POSTING, [
      { id: "tools", quote: "know Terraform and" },
      { id: "cloud", quote: "Terraform and AWS" },
    ]);
    expect(pieces.filter((p) => p.asks.length > 0)).toEqual([
      { text: "know ", asks: ["tools"] },
      { text: "Terraform and", asks: ["tools", "cloud"] },
      { text: " AWS", asks: ["cloud"] },
    ]);
    expect(rebuilt(pieces)).toBe(POSTING);
  });

  test("handles a quote inside another one", () => {
    const pieces = markQuotes(POSTING, [
      { id: "all", quote: "You know Terraform and AWS." },
      { id: "one", quote: "Terraform" },
    ]);
    expect(pieces.slice(1)).toEqual([
      { text: "You know ", asks: ["all"] },
      { text: "Terraform", asks: ["all", "one"] },
      { text: " and AWS.", asks: ["all"] },
    ]);
  });

  test("marks the first place only when the posting says a quote twice", () => {
    expect(markQuotes("Ship it. Ship it.", [{ id: "ship", quote: "Ship it" }])).toEqual([
      { text: "Ship it", asks: ["ship"] },
      { text: ". Ship it.", asks: [] },
    ]);
  });

  test("leaves out a quote the posting doesn't have", () => {
    expect(markQuotes(POSTING, [{ id: "x", quote: "Kubernetes" }])).toEqual([{ text: POSTING, asks: [] }]);
  });
});
