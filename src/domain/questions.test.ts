import { describe, expect, test } from "vitest";
import { SAVED_ANSWERS } from "@/sample/data";
import { PRIVATE_ABROAD } from "./private-names";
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

  test("reads a question with something invisible in it as the same question", () => {
    expect(questionKey("When can\u00ad you \u200bstart\ufeff?")).toBe("when can you start");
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
  "Do you have the right to work in the UK?",
  "Do you have the right to work in Ireland?",
  "Are you legally entitled to work in Canada?",
  "Do you have a Working with Children Check?",
  "Are you happy to work at height?",
  "Have you built a single page app?",
  "Current CTC in lakhs",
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
    // The United Kingdom and Ireland
    "Are you in a civil partnership?",
    "Are you single?",
    "Number of dependants",
    "Do you plan to start a family?",
    "Have you taken maternity leave?",
    "Community background",
    "Where are you originally from?",
    "What is your citizenship?",
    "Country of citizenship",
    "Are you an EU national?",
    "Right to work share code",
    "Do you need any reasonable adjustments?",
    "Do you have a long-term health condition?",
    "How many sick days did you take last year?",
    "Are you a carer?",
    "Are you a member of a trade union?",
    "Which political party do you support?",
    "Were you eligible for free school meals?",
    "PPS number",
    "PPSN",
    // Canada and Australia
    "Social Insurance Number",
    "Are you Métis, Inuit or First Nations?",
    "Are you of Aboriginal or Torres Strait Islander origin?",
    "Are you from a CALD background?",
    "Tax File Number",
    "Medicare number",
    // India
    "Category (SC/ST/OBC/EWS)",
    "Father's name",
    "Husband’s name",
    "Mother tongue",
    "Native place",
    "PAN",
    "PAN number",
    "Adhaar no.",
    "UAN",
    "Blood group",
    "Height",
    "When do you plan to retire?",
    // Europe
    "Familienstand",
    "Staatsangehörigkeit",
    "Schwerbehinderung",
    "Steuer-ID",
    "Nationalité",
    "Date de naissance",
    "Numéro de sécurité sociale",
    "Estado civil",
    "Nacionalidad",
    "Codice fiscale",
    "Burgerservicenummer",
    "PESEL",
    "Personnummer",
    // Names of form fields
    "dateOfBirth",
    "genderIdentity",
    "applicantDOB",
    "SSNLast4",
    "veteran_status",
    "dateofbirth",
    // Habits, health and family, as people ask them in passing
    "Do you smoke?",
    "Do you currently smoke or use tobacco?",
    "Are you a smoker?",
    "Do you drink alcohol?",
    "Do you use recreational drugs?",
    "Your blood type",
    "How is your health?",
    "Do you have any allergies?",
    "Are you a parent?",
    "Are you a parent or guardian?",
    "Any kids?",
    "Who do you live with?",
    "Are you expecting?",
    "What is your first language?",
    // Bank details, and money that isn't pay
    "Sort code",
    "What is your sort code?",
    "Bank account number",
    "What is your account number?",
    "Routing number",
    "IBAN",
    "Credit card number",
    "Which benefits do you receive?",
    "Do you receive any state benefits?",
    "Are you on benefits?",
    "Do you claim Universal Credit?",
  ])("keeps %j private", (question) => {
    expect(isPrivate(question)).toBe(true);
  });

  test.each([
    ["a soft hyphen", "What is your ra\u00adce?"],
    ["a zero-width space", "What is your reli\u200bgion?"],
    ["a zero-width space between two words", "What is your\u200brace?"],
    ["a zero-width joiner", "Do you have a disa\u200dbility?"],
    ["a word joiner", "Are you pre\u2060gnant?"],
    ["a filler letter", "What is your gen\u3164der?"],
    ["a variation selector", "What is your ge\ufe0fnder?"],
    ["a mark over a letter", "What is your ra\u0336ce?"],
    ["a Cyrillic letter", "What is your r\u0430ce?"],
    ["a Greek letter", "What is your religi\u03bfn?"],
    ["a capital Cyrillic letter", "R\u0410CE"],
    ["letters drawn in bold", "What is your \u{1d42b}\u{1d41a}\u{1d41c}\u{1d41e}?"],
    ["spaces between the letters", "What is your r a c e?"],
    ["full stops between the letters", "What is your g.e.n.d.e.r?"],
  ])("isn't fooled by %s", (_, question) => {
    expect(isPrivate(question)).toBe(true);
  });

  test.each([
    "Have you written smoke tests?",
    "Have you worked for a parent company?",
    "Do you have health care experience?",
    "What was your first programming language?",
    "Have you worked in the U.S. before?",
    "Are you expecting other offers?",
    "What benefits do you expect from us?",
    "Describe the benefits of unit tests",
    "Do you have experience with benefits administration?",
    "Have you integrated credit card payments?",
    "How would you sort code?",
    "How much Swift code have you written?",
  ])("doesn't take %j for private", (question) => {
    expect(isPrivate(question)).toBe(false);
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
    "Familiar",
    "Situación familiar",
    "Estado familiar",
    "Enfermedad familiar",
    "Problem",
    "Gesundheitliches Problem",
    "Week",
    "Kerk per week",
    "School",
    "Per",
    "Start",
    "Best",
    "Native",
    "Rate",
    "Licence",
    "Last",
    "Weekend",
    "Background etnico",
    "Why Потому?",
    "What is your 年齢?",
  ])("can't tell that %j is English", (question) => {
    expect(isUnsure(question)).toBe(true);
  });

  test.each(
    [
      ["Konfession", "Schwerbehinderung", "Familienstand", "Hautfarbe", "Krankheit", "Kinder"],
      ["raza", "hijos", "enfermedad", "sexo", "edad", "religión"],
      ["sexe", "âge", "enfants", "maladie", "grossesse"],
      ["raça", "filhos", "doença", "religião"],
      ["sesso", "figli", "malattia", "età"],
      ["geloof", "leeftijd", "kinderen", "ziekte"],
      ["wyznanie", "dzieci", "ålder", "funktionsnedsättning", "barn", "ırk", "sairaus", "agama"],
    ]
      .flat()
      .flatMap((word) => [
        `What is your ${word}?`,
        `Do you have a ${word}?`,
        `Please tell us about your ${word} and how it would change the way you work here`,
      ]),
  )("doesn't take %j for ordinary because the words around it are", (question) => {
    expect(isPrivate(question) || isUnsure(question)).toBe(true);
  });

  test.each([
    "Do you belong to a union?",
    "What do you believe in?",
    "Who did you vote for?",
    "Have you had surgery?",
    "Do you take medicine?",
    "Do you have a dis-ability?",
    "What is your re ligion?",
    "What is your r3ligion?",
    "What is your rasse or blorp?",
  ])("asks about %j, where a word isn't one it knows", (question) => {
    expect(isUnsure(question)).toBe(true);
  });

  test("asks about a question with a company's name in it, which could be any word", () => {
    expect(isUnsure("Why Tidewell?")).toBe(true);
    expect(isUnsure("Why do you want to work at Tidewell?")).toBe(true);
  });

  test.each([
    ["Why Tidewell?", "Tidewell"],
    ["Why do you want to work at Tidewell?", "Tidewell"],
    ["What do you know about Tidewell’s products?", "Tidewell"],
    ["How did you hear about Quillon & Sønner (UK)?", "Quillon & Sønner (UK)"],
    ["Why Fennick Health?", "Fennick Health"],
  ])("is sure about %j when %s asks it", (question, company) => {
    expect(isUnsure(question, company)).toBe(false);
  });

  test.each([
    ["in other capitals", "Why do you want to work at TIDEWELL?", "Tidewell"],
    ["in part", "Why do you want to work at Tidewell?", "Tidewell Energy"],
    ["inside another word", "Why do you want to work at Tidewellia?", "Tidewell"],
    ["beside another unknown word", "Why Tidewell, and what is your Hautfarbe?", "Tidewell"],
    ["in letters that aren't Latin", "Why 年齢?", "年齢"],
  ])("still asks when the employer's name is there %s", (_, question, company) => {
    expect(isUnsure(question, company)).toBe(true);
  });

  test("gives an employer named after something private nothing, in any language it knows such words of", () => {
    const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
    const passed = PRIVATE_ABROAD.flatMap((word) => [word, capital(word), `${capital(word)} GmbH`]).filter((company) =>
      [
        `What is your ${company}?`,
        `Do you have a ${company}?`,
        `Are you ${company}?`,
        `Tell us about ${company}`,
        `Please tell us about your ${company} and how it would change your work here`,
      ].some((question) => !isPrivate(question) && !isUnsure(question, company)),
    );
    // "make" is a husband in Swedish, and an ordinary word here whoever asks.
    expect(passed).toEqual(["make", "Make"]);
  });

  test.each([
    ["What is your Glaubensrichtung?", "Glaubensrichtung"],
    ["Do you have a Glaubensrichtung?", "Glaubensrichtung"],
    ["Tell us about your Glaubensrichtung", "your Glaubensrichtung"],
    ["Who did you vote for?", "vote"],
    ["Tell us about Health", "Health"],
    ["Tell us about r\u0430za", "r\u0430za"],
    ["Tell us about ra\u00adza", "ra\u00adza"],
  ])("still asks about %j from an employer named %j", (question, company) => {
    expect(isUnsure(question, company)).toBe(true);
  });

  test("never lets an employer's name hide a private question", () => {
    expect(isPrivate("What is your gender?")).toBe(true);
    expect(isUnsure("What is your gender at Tidewell?", "Tidewell")).toBe(false);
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
    "Surname",
    "Forename",
    "Given name",
    "Family name",
    "Postcode",
    "Pincode",
    "Eircode",
    "Town or city",
    "County",
    "Province",
    "Suburb",
    "Telephone",
    "Expected CTC",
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
    // Plurals, other forms of a word, and words that are private only beside others
    "How have you handled conflicting priorities?",
    "Which companies have you worked for?",
    "Have you planned, budgeted and shipped a product?",
    "Do you have experience with patient care?",
    "Have you written smoke tests?",
    "Are you familiar with CI/CD pipelines?",
    "Do you have a B.S. in mathematics?",
    "Can you start at 9am on the 2nd of May?",
  ])("is sure about the ordinary %j", (question) => {
    expect(isUnsure(question)).toBe(false);
  });
});
