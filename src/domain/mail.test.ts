import { expect, test } from "vitest";
import { addressIn, mailLink } from "./mail";

test.each([
  ["hiring@fennick.example", "hiring@fennick.example"],
  ["Dara, dara@fennick.example.", "dara@fennick.example"],
  ["Dara <dara@fennick.example>", "dara@fennick.example"],
  ["555 0142", ""],
  ["", ""],
])("finds the address in “%s”", (words, address) => {
  expect(addressIn(words)).toBe(address);
});

test("makes a letter with its own line breaks, and nothing that could add another person to it", () => {
  const link = mailLink({ to: "dara@fennick.example", subject: "Thank you & more", text: "Hello,\nbcc=x&y" });
  expect(link).toBe("mailto:dara@fennick.example?subject=Thank%20you%20%26%20more&body=Hello%2C%0D%0Abcc%3Dx%26y");
  expect(mailLink({ to: "", subject: "", text: "Hello" })).toBe("mailto:?subject=&body=Hello");
  expect(() => mailLink({ to: "a@b.example?bcc=c@d.example", subject: "", text: "" })).toThrow("isn’t a mail address");
});

test("refuses one too long for the computer to hand over", () => {
  expect(() => mailLink({ to: "", subject: "", text: "word ".repeat(400) })).toThrow("Copy it and paste it there");
});
