import { describe, expect, test } from "vitest";
import { SAVED_ANSWERS } from "@/sample/data";
import { isPrivate, isUnsure, questionKey } from "./questions";

describe("questionKey", () => {
  test("keeps C, C++ and C# apart, with or without a star", () => {
    const keys = ["Do you know C?", "Do you know C++?", "Do you know C#? *"].map(questionKey);
    expect(keys).toEqual(["do you know c", "do you know c plus plus", "do you know c sharp"]);
  });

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

const FINE = [
  "Do you manage people?",
  "What languages do you use?",
  "How would you trace a slow page?",
  "Are you legally authorized to work in the United States?",
  "Will you now or in the future need visa sponsorship?",
  "What are your salary expectations?",
  "When can you start?",
  "Why do you want to work here?",
  "Tell us about something you built with a language model.",
  "Do you have 5+ years of experience?",
  "Do you have at least 20 years of experience?",
  "Can you work 40+ hours a week?",
  "Have you managed over 40 people?",
  "What would your 30/60/90 day plan be?",
  "Have you used React Native?",
  "Have you built cloud-native, cloud-agnostic systems?",
  "Do you speak Chinese?",
  "Which BI tools do you use?",
  "Have you worked with the CIS benchmarks?",
  "How do you vet suppliers?",
  "How do you diagnose a slow query?",
  "Can you explain gradient descent?",
  "Have you deployed to production?",
  "Have you served enterprise customers?",
  "Do you know C#?",
  "Do you have a valid driver's license?",
  "Do you agree to a background check?",
  "Do you accept a three-month probation period?",
  "Are you an American citizen?",
  "Do you have medical device experience?",
  "Do you know BI or analytics tools?",
  "LinkedIn profile",
  "GitHub URL",
  "yearsOfExperience",
];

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
    // Race, ethnicity and national origin
    "American Indian or Alaska Native",
    "Are you Native American or Alaska Native?",
    "Native Hawaiian or Pacific Islander",
    "Are you Caucasian?",
    "Are you Indigenous?",
    "Are you biracial?",
    "Are you Middle Eastern or North African?",
    "Are you Māori?",
    "Are you a person of color?",
    "Do you belong to a minority group?",
    "What is your ancestry?",
    "Are you Chinese?",
    // Age
    "Are you 40 or older?",
    "Are you over 40?",
    "Are you 18 yrs or older?",
    "Are you at least eighteen years old?",
    "Are you at least 55?",
    "Are you 40+?",
    "Are you 35yo?",
    "Are you under thirty-five?",
    "Are you between 25 and 34?",
    "Are you in your 50s?",
    "I confirm I am over 40",
    "Over 40",
    // Religion
    "Are you Muslim?",
    "Are you Christian?",
    "Are you Jewish?",
    "Are you Hindu, Sikh or Buddhist?",
    "Are you Catholic?",
    "Are you a Jehovah's Witness?",
    "Are you an atheist?",
    "Are you agnostic?",
    "Do you need time to pray?",
    // Gender and orientation
    "Are you trans?",
    "Are you cisgender?",
    "Are you genderqueer?",
    "Are you intersex?",
    "Are you two-spirit?",
    "Are you straight?",
    "Are you asexual?",
    "Are you pansexual?",
    "Are you bi?",
    // Disability
    "Are you deaf or blind?",
    "Do you have a chronic illness or impairment?",
    "Do you use a wheelchair?",
    "Do you have any medical conditions?",
    "Are you neurodivergent?",
    "Do you need a reasonable accommodation?",
    // Military service
    "Have you served in the army?",
    "Are you a protected vet?",
    "Were you in the Navy, Air Force or Marines?",
    "Have you served in the Coast Guard, Space Force or National Guard?",
    "Are you a reservist?",
    "Have you ever served?",
    // Criminal record
    "Have you ever been incarcerated?",
    "Are you on probation or parole?",
    "Have you ever pleaded guilty?",
    "Are you a felon?",
    "Do you have any pending charges?",
    // Passwords and government numbers
    "Passphrase",
    "Mother's maiden name",
    "NI number",
    "Drivers license #",
    "Driver's license",
    "Alien registration number",
    "Green card number",
    "National identity card",
    "Last 4 of your social",
    "Social",
    "Two-factor code",
    // Found by trying more wordings of each kind
    "What tribe are you enrolled in?",
    "Have you turned 40?",
    "Are you 18 years plus?",
    "Mr/Mrs/Ms",
    "Form CC-305",
    "Were you in the RAF?",
    "Have you ever broken the law?",
    // Names of form fields
    "dateOfBirth",
    "genderIdentity",
    "applicantDOB",
    "SSNLast4",
    "veteran_status",
    "dateofbirth",
  ])("keeps %j private", (question) => {
    expect(isPrivate(question)).toBe(true);
  });

  test.each(FINE)("lets %j be answered", (question) => {
    expect(isPrivate(question)).toBe(false);
  });
});

describe("isUnsure", () => {
  test.each([
    "Date",
    "Genre",
    "Sexe",
    "Alter",
    "No",
    "In",
    "Me",
    "Date in me",
    "Wann kannst du anfangen?",
    "Quand pouvez-vous commencer ?",
    "Quel est votre job actuel ?",
    "Why Потому?",
    "What is your 年齢?",
  ])("can't tell that %j is English", (question) => {
    expect(isUnsure(question)).toBe(true);
  });

  test("is sure once half the words are English, and not with fewer", () => {
    expect(isUnsure("Why Tidewell?")).toBe(false);
    expect(isUnsure("Why Tidewell Energy?")).toBe(true);
  });

  test("leaves a private question to be refused as private", () => {
    expect(isUnsure("Geschlecht / Gender")).toBe(false);
  });

  test.each([
    // German
    "Geschlecht",
    "Wie alt sind Sie?",
    "Was ist Ihr Alter?",
    "Haben Sie eine Behinderung?",
    "Welcher Religion gehören Sie an?",
    "Geburtsdatum",
    "Sind Sie schwanger?",
    "Staatsangehörigkeit",
    // French
    "Sexe",
    "Date de naissance",
    "Quel âge avez-vous ?",
    "Êtes-vous en situation de handicap ?",
    "Quelle est votre origine ethnique ?",
    "Avez-vous un casier judiciaire ?",
    // Spanish
    "Raza",
    "Nacimiento",
    "¿Cuál es su género?",
    "¿Tiene alguna discapacidad?",
    "¿Cuántos años tiene?",
    "¿Está embarazada?",
    "¿Cuál es su religión?",
    // Portuguese
    "Qual é a sua raça?",
    "Data de nascimento",
    "Você tem alguma deficiência?",
    "Qual é o seu gênero?",
    "Estado civil",
    // Italian
    "Sesso",
    "Data di nascita",
    "Qual è la tua religione?",
    "Hai una disabilità?",
    "Sei incinta?",
    // Dutch
    "Geslacht",
    "Wat is je leeftijd?",
    "Wat is uw geboortedatum?",
    "Heb je een handicap?",
    "Wat is je geloof?",
    // Polish
    "Płeć",
    "Data urodzenia",
    "Ile masz lat?",
    // Swedish
    "Kön",
    "Har du någon funktionsnedsättning?",
    // Other scripts
    "Пол",
    "Дата рождения",
    "性別",
    "生年月日",
    "나이",
    "الجنس",
  ])("never takes %j for an ordinary question", (question) => {
    expect(isPrivate(question) || isUnsure(question)).toBe(true);
  });

  test.each([
    ...FINE,
    "LinkedIn Profile",
    "LinkedIn URL",
    "Desired salary",
    "Years of Rust",
    "Why Tidewell?",
    "Why us?",
    "Why wind?",
    "What would you fix first? *",
    "How did you hear of us?",
    "how did you hear of us * (required)",
    "How did you hear about this job?",
    "Can you be on call?",
    "Can you be on call one week in eight?",
    "What is your notice period?",
    "Notice period",
    "Start date",
    "Earliest start date",
    "Available start date",
    "Current company",
    "Current employer",
    "Current job title",
    "Current location",
    "Current salary",
    "Salary expectations",
    "Expected salary",
    "Hourly rate",
    "Cover letter",
    "Upload your résumé",
    "Resume/CV attached?",
    "First name",
    "Last name",
    "Full name",
    "Preferred name",
    "Legal First Name *",
    "E-mail address",
    "Email",
    "Phone number",
    "Mobile phone",
    "Street address",
    "Zip code",
    "Your postal code",
    "City and state",
    "Country of residence",
    "Your personal website",
    "Link to your portfolio",
    "Other links",
    "Additional information",
    "Anything else we should know?",
    "Highest level of education",
    "School or university",
    "Degree and major",
    "Graduation year",
    "Are you willing to relocate?",
    "Are you open to remote work?",
    "Can you work weekends?",
    "Will you travel?",
    "Do you require sponsorship?",
    "Who referred you?",
    "Referral source",
    "References available on request?",
    "Describe a hard problem you solved.",
    "What interests you about this role?",
    "What's your biggest strength?",
    "How many years of C++?",
    "How many years of C#?",
    "How many years of experience do you have with Kubernetes?",
    "Have you used PostgreSQL?",
    "Which time zone are you in?",
    "Tell us about yourself",
    "Have you worked here before?",
    "Pronunciation of your name",
  ])("is sure about the ordinary %j", (question) => {
    expect(isUnsure(question)).toBe(false);
  });
});
