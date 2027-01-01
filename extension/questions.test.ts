import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { extensionRules, markOf, versionFiles } from "../scripts/extension-rules";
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

test("the extension and the app hold the mark of the extension's files as they are now", async () => {
  for (const [path, text] of Object.entries(await versionFiles()))
    expect(await readFile(path, "utf8"), 'Run "pnpm extension"').toBe(text);
});

test("the mark changes with a file, and not with the line endings of the checkout", () => {
  const mark = (text: string) => markOf([["panel.js", Buffer.from(text)]]);
  expect(mark("one\r\ntwo\r\n")).toBe(mark("one\ntwo\n"));
  expect(mark("one\nTwo\n")).not.toBe(mark("one\ntwo\n"));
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
  const elsewhere = ["Given name", "Forename", "Surname", "Family name", "Telephone", "Mobile number", "Town or city"];
  expect(elsewhere.map(detail)).toEqual(["first", "first", "last", "last", "phone", "phone", "place"]);
  expect(detail("Name of the person who referred you")).toBeUndefined();
});

test("a question Applitari can't read is not taken for one of my details by a word inside it", () => {
  const unread = [
    "Website de votre référent",
    "Portfolio de clientes",
    "LinkedIn des Vorgesetzten",
    "GitHub del equipo",
  ];
  expect(unread.map(detail)).toEqual([undefined, undefined, undefined, undefined]);
});

test("a label that is only a detail's name is still filled from my details", () => {
  expect(["Name *", "E-mail", "Location", "LinkedIn", "GitHub", "Website", "Portfolio"].map(detail)).toEqual([
    "name",
    "email",
    "place",
    "linkedin",
    "github",
    "website",
    "website",
  ]);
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
