import { describe, expect, test } from "vitest";
import { SAVED_ANSWERS } from "@/sample/data";
import { isPrivate, questionKey } from "./questions";

describe("questionKey", () => {
  test.each(SAVED_ANSWERS)("gives the sample's key %s", (key, question) => {
    expect(questionKey(question)).toBe(key);
  });

  test.each([
    "WHEN CAN YOU START",
    "When can you start? *",
    "  When   can you start?  ",
    "When can you start? (required)",
    "When can you start (Optional):",
    "*When can you start?",
  ])("reads %j as the same question", (typed) => {
    expect(questionKey(typed)).toBe("when can you start");
  });

  test("ignores which apostrophe was typed, or none", () => {
    expect(questionKey("What’s your driver's class?")).toBe("whats your drivers class");
  });
});

describe("isPrivate", () => {
  test.each([
    "What is your race?",
    "Race/Ethnicity",
    "Are you Hispanic or Latino?",
    "What is your ethnic background?",
    "Gender",
    "Sex",
    "Are you male or female?",
    "Do you identify as transgender?",
    "What are your pronouns?",
    "Sexual orientation",
    "Do you identify as LGBTQ+?",
    "Do you have a disability?",
    "Are you disabled?",
    "Veteran status",
    "Have you served in the military?",
    "What is your age?",
    "How old are you?",
    "Are you at least 18 years of age?",
    "Are you over 18?",
    "Date of birth",
    "Birthdate (required)",
    "D.O.B.",
    "What year were you born?",
    "What is your religion?",
    "Do you have any religious commitments?",
    "Do you have a criminal record?",
    "Have you ever been convicted of a felony?",
    "Have you ever been arrested?",
    "Choose a password",
    "Social Security Number",
    "SSN",
    "Passport number",
    "National Insurance number",
    "Driver’s license number",
    "Tax ID",
    "What is your race engineering experience?",
    "Are you 18 years or older?",
    "Are you 18+?",
    "Are you 21 years old?",
    "Are you older than 18?",
    "Are you 18 or above?",
    "Are you above 18?",
    "Are you Black or African American?",
    "Are you Black?",
    "Are you white?",
    "Are you Asian?",
    "Are you African American?",
    "Nationality",
    "What is your national origin?",
    "Are you a woman?",
    "Are you a man?",
    "Are you non-binary?",
    "Are you nonbinary?",
    "Are you heterosexual?",
    "Are you homosexual?",
    "Genders",
    "Do you have a handicap?",
    "Have you served in the armed services?",
    "Do you attend a church, mosque or synagogue?",
    "Have you ever been in prison?",
    "Passwords",
    "State ID number",
    "SIN number",
    "ITIN",
  ])("keeps %j private", (question) => {
    expect(isPrivate(question)).toBe(true);
  });

  test.each([
    "Do you manage people?",
    "What languages do you use?",
    "How would you trace a slow page?",
    "Are you legally authorized to work in the United States?",
    "Will you now or in the future need visa sponsorship?",
    "What are your salary expectations?",
    "When can you start?",
    "Why do you want to work here?",
  ])("lets %j be answered", (question) => {
    expect(isPrivate(question)).toBe(false);
  });
});
