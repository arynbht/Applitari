import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { extensionRules } from "../scripts/extension-rules";
import "./rules.js";
import "./questions.js";

declare global {
  var applitariQuestions: {
    key: (text: string) => string;
    isPrivate: (text: string) => boolean;
    details: (person: object) => Record<string, string>;
    detail: (question: string) => string | undefined;
  };
}

const { isPrivate, details, detail } = globalThis.applitariQuestions;

const person = {
  name: "Ana María Ruiz",
  email: "ana@example.com",
  phone: "",
  place: "Boston",
  links: [
    { label: "Code", url: "https://github.com/ana-example" },
    { label: "Website", url: "https://ana.example" },
  ],
};

test("the extension has the app's own rules for questions", async () => {
  expect(await readFile("extension/rules.js", "utf8"), 'Run "pnpm extension"').toBe(await extensionRules());
});

test("a form's own fields come from the person's details", () => {
  expect(details(person)).toMatchObject({
    first: "Ana",
    last: "María Ruiz",
    github: "https://github.com/ana-example",
    website: "https://ana.example",
    linkedin: "",
  });
  expect(["Legal First Name *", "E-mail address", "Current location", "LinkedIn Profile"].map(detail)).toEqual([
    "first",
    "email",
    "place",
    "linkedin",
  ]);
  expect(detail("Name of the person who referred you")).toBeUndefined();
});

test.each([
  "Gender identity",
  "What is your race?",
  "Are you Hispanic/Latino?",
  "Protected veteran status",
  "Do you have a disability?",
  "Date of birth",
  "What is your age?",
  "Driver's license number",
  "Have you ever been convicted of a felony?",
  "Create a password",
])("the person answers this by hand: %s", (question) => expect(isPrivate(question)).toBe(true));

test.each(["Do you manage people?", "What languages do you speak?", "Why us?", "What stage are you at?"])(
  "this may be answered: %s",
  (question) => expect(isPrivate(question)).toBe(false),
);

test("a question has one key however it is typed", () => {
  const { key } = globalThis.applitariQuestions;
  const same = ["Need visa sponsorship? *", "need visa  sponsorship (required)", "Need visa sponsorship ✱"];
  expect(new Set(same.map(key))).toEqual(new Set(["need visa sponsorship"]));
});
