import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { allPlaces } from "@/data/facts";
import { writeFor } from "@/domain/country";
import { alreadyThere, readResume, saveImport, type ImportPlace } from "./read-resume";

const RESUME = `Robin Vale
robin.vale@example.com   555 0199   code.example/robin

Larkspur Bakery, Baker, Bath, March 2021 to now
- Baked sourdough and rye bread for twelve local cafés.
- Trained new starters on the deck oven and the mixing schedule.
- Kept allergen records with Excel.
`;

const person = { name: "Robin Vale", email: "robin.vale@example.com", phone: "555 0199", links: [] };

const fact = (text: string, skills: string[] = []) => ({ text, skills });

const place = (facts: ReturnType<typeof fact>[], more: Partial<ImportPlace> = {}): ImportPlace => ({
  kind: "work",
  name: "Larkspur Bakery",
  role: "Baker",
  town: "Bath",
  started: "2021-03",
  ended: null,
  facts,
  ...more,
});

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
});

const read = (places: ImportPlace[], who: object = person) => {
  native.answers = [{ person: who, places }];
  return readResume(native, RESUME);
};

describe("reading a résumé", () => {
  test("asks Haiku, with the résumé marked as a stranger's", async () => {
    await read([]);
    const [asked] = native.asked;
    expect(asked!.model).toBe("haiku");
    expect(asked!.prompt).toContain(`<from-a-stranger>\n${RESUME}\n</from-a-stranger>`);
  });

  test("gives back my places and facts as I wrote them", async () => {
    const places = [place([fact("Baked sourdough and rye bread for twelve local cafés.", ["Sourdough"])])];
    expect(await read(places.map((p) => ({ ...p, ended: "now" })))).toEqual({
      person,
      places,
      dropped: { places: 0, numbers: 0, words: 0, long: 0 },
    });
  });

  test("asks for “now” only when I’m still there, and nothing when I give no end", async () => {
    await read([]);
    expect(native.asked[0]!.system).toContain("Write a place's end as now only when the résumé says");
    expect(native.asked[0]!.system).toContain("null when the résumé gives no end");
  });

  test("takes “now” as still there", async () => {
    const found = await read([place([], { ended: "now" })]);
    expect(found.places[0]!.ended).toBeNull();
    expect(found.places[0]).not.toHaveProperty("endUnread");
  });

  test.each([null, "", "present", "2021-13", "June 2021", "2019-06"])(
    "says it couldn’t read an end of “%s”, rather than that I’m still there",
    async (ended) => {
      const found = await read([place([], { ended })]);
      expect(found.places[0]).toMatchObject({ ended: null, endUnread: true });
    },
  );

  test("asks for an end that comes before the start, as one of them was read wrong", async () => {
    const found = await read([place([], { ended: "2021-01" })]);
    expect(found.places[0]).toMatchObject({ started: "2021-03", ended: null, endUnread: true });
  });

  test.each([
    ["Baker", "Larkspur Bakery"],
    ["Art", "Bartholomew"],
    ["Ann", "Joann"],
    ["Café", "Cafés"],
    ["Unit 4", "Unit 42"],
  ])("doesn’t find “%s” inside “%s”", async (role, written) => {
    native.answers = [{ person, places: [place([], { name: "Acme", role })] }];
    const found = await readResume(native, `Acme, ${written}`);
    expect(found.places[0]!.role).toBe("");
  });

  test.each(["C++", "Acme Inc.", "robin.vale@example.com", "(Bath)", "Baker"])(
    "finds “%s” when it stands on its own",
    async (role) => {
      native.answers = [{ person, places: [place([], { name: "Acme", role })] }];
      const found = await readResume(native, `Bakery, Acme: ${role}, then Acme.`);
      expect(found.places[0]!.role).toBe(role);
    },
  );

  test.each([
    ["O'Brien's", "O’Brien’s"],
    ['The "Loaf" Co', "The “Loaf” Co"],
    ["Smith-Jones", "Smith–Jones"],
    ["Smith-Jones", "Smith‑Jones"],
    ["Smith-Jones", "Smith—Jones"],
    ["Smith-Jones", "Smith−Jones"],
  ])("takes %s and %s as the same name, both ways", async (straight, curly) => {
    for (const [name, written] of [
      [straight, curly],
      [curly, straight],
    ] as const) {
      native.answers = [{ person, places: [place([], { name })] }];
      expect((await readResume(native, `${written}, Baker`)).places.map((p) => p.name)).toEqual([name]);
    }
  });

  test("leaves out a fact with a number my résumé doesn't state, and says so", async () => {
    const found = await read([
      place([
        fact("Baked sourdough and rye bread for twelve local cafés."),
        fact("Trained 8 new starters on the deck oven and the mixing schedule."),
      ]),
    ]);
    expect(found.places[0]!.facts.map((f) => f.text)).toEqual([
      "Baked sourdough and rye bread for twelve local cafés.",
    ]);
    expect(found.dropped).toEqual({ places: 0, numbers: 1, words: 0, long: 0 });
  });

  test("leaves out a fact that isn't in my own words, and says so", async () => {
    const found = await read([
      place([
        fact("Spearheaded artisanal fermentation programmes for premium hospitality clients."),
        fact("Trained new starters on the deck oven and the mixing schedule."),
      ]),
    ]);
    expect(found.places[0]!.facts.map((f) => f.text)).toEqual([
      "Trained new starters on the deck oven and the mixing schedule.",
    ]);
    expect(found.dropped).toEqual({ places: 0, numbers: 0, words: 1, long: 0 });
  });

  test.each([
    ["four of five longer words are mine", "Baked sourdough bread local bakeries.", 1],
    ["three of four longer words are mine", "Baked sourdough bread daily.", 0],
  ])("keeps a fact only when enough of it is mine: %s", async (_how, text, kept) => {
    const found = await read([place([fact(text)])]);
    expect(found.places[0]!.facts).toHaveLength(kept);
  });

  test.each(["2021", "March 2021", "2021-13", "present", ""])("has no date for “%s”", async (date) => {
    const found = await read([place([], { started: date, ended: date })]);
    expect(found.places[0]).toMatchObject({ started: null, ended: null });
  });

  test("leaves out one that is too long without losing the rest, and says so", async () => {
    const long = "Baked sourdough and rye bread. ".repeat(30);
    const found = await read([place([fact(long), fact(""), fact("Kept allergen records with Excel.")])]);
    expect(found.places[0]!.facts.map((f) => f.text)).toEqual(["Kept allergen records with Excel."]);
    expect(found.dropped).toEqual({ places: 0, numbers: 0, words: 0, long: 1 });
  });

  test("compares short words too when a fact has no long ones", async () => {
    expect((await read([place([fact("Ran AWS and GCP ops")])])).dropped.words).toBe(1);
  });

  test("keeps only the skills the fact itself names", async () => {
    const found = await read([
      place([fact("Kept allergen records with Excel.", [" Excel ", "Excel", "Food safety", "x".repeat(61)])]),
    ]);
    expect(found.places[0]!.facts[0]!.skills).toEqual(["Excel"]);
  });

  const nameFrom = async (written: string, name: string) => {
    native.answers = [{ person: { ...person, name }, places: [] }];
    return (await readResume(native, written)).person.name;
  };

  test.each([
    ["山田太郎", "氏名山田太郎です"],
    ["王小明", "我叫王小明现住上海"],
    ["さとうハナ", "私はさとうハナです"],
    ["สมชาย", "ชื่อสมชายครับ"],
    ["สมชาย", "ผู้สมัครคือที่สมชาย"],
  ])("keeps my name “%s”, written without spaces in “%s”", async (name, written) => {
    expect(await nameFrom(written, name)).toBe(name);
  });

  test("keeps an employer, role and town written without spaces", async () => {
    native.answers = [{ person, places: [place([], { name: "青空製パン", role: "職人", town: "京都" })] }];
    const found = await readResume(native, "京都市の青空製パンで職人として勤務");
    expect(found.places[0]).toMatchObject({ name: "青空製パン", role: "職人", town: "京都" });
  });

  test.each([
    ["王", "我叫王小明"],
    ["山田花子", "氏名山田太郎です"],
    ["สมช", "ชื่อสมชีครับ"],
    ["สมชาย", "ชื่อ5สมชาย"],
    ["Ann", "Annette"],
    ["Ян", "Январь"],
    ["김민", "이름 김민수"],
    ["김지", "김지은 드림"],
    ["김민수", "김민수정 드림"],
    ["김민수", "새김민수는"],
    ["김", "김은 서울에"],
  ])("doesn’t take “%s” for my name from “%s”", async (name, written) => {
    expect(await nameFrom(written, name)).toBe("");
  });

  test.each([
    ["김민수", "김민수는 제빵사입니다"],
    ["김지훈", "김지훈은 제빵사입니다"],
    ["김민수", "저는 김민수입니다."],
    ["김민수", "김민수의 이력서"],
    ["김민수", "김민수 이력서"],
  ])("keeps my Korean name “%s” from “%s”", async (name, written) => {
    expect(await nameFrom(written, name)).toBe(name);
  });

  test("keeps my mail, phone and link only when they stand whole beside Japanese text", async () => {
    const mine = {
      name: "",
      email: "robin.vale@example.com",
      phone: "555 0199",
      links: [{ label: "Code", url: "https://code.example/robin" }],
    };
    native.answers = [{ person: mine, places: [] }];
    const whole = await readResume(native, "連絡先：robin.vale@example.com、555 0199、code.example/robin。");
    expect(whole.person).toEqual(mine);
    native.answers = [{ person: mine, places: [] }];
    const part = await readResume(native, "連絡先：xrobin.vale@example.com、555 01990、code.example/robins。");
    expect(part.person).toEqual({ name: "", email: "", phone: "", links: [] });
  });

  test("doesn’t take a part of a Japanese mail address for the whole of it", async () => {
    native.answers = [{ person: { ...person, email: "田@例え.jp" }, places: [] }];
    expect((await readResume(native, "山田@例え.jp")).person.email).toBe("");
  });

  test("keeps only the details my résumé states", async () => {
    const found = await read([], {
      name: "Robin Vale",
      email: "robin@elsewhere.example",
      phone: "555 0100",
      links: [
        { label: "Code", url: "code.example/robin" },
        { label: "Made up", url: "https://elsewhere.example/robin" },
        { label: "Script", url: "javascript:alert(1)" },
      ],
    });
    expect(found.person).toEqual({
      name: "Robin Vale",
      email: "",
      phone: "",
      links: [{ label: "Code", url: "https://code.example/robin" }],
    });
  });

  test("leaves empty a role or town my résumé doesn't have", async () => {
    const found = await read([place([], { role: "Head Chef", town: "Bristol" })]);
    expect(found.places[0]).toMatchObject({ role: "", town: "" });
  });

  test("leaves out a start or end whose year my résumé doesn't have", async () => {
    const found = await read([
      place([], { started: "2019-03", ended: "2021-06" }),
      place([], { started: "2021-03", ended: "2023-01" }),
    ]);
    expect(found.places.map((p) => [p.started, p.ended])).toEqual([
      [null, "2021-06"],
      ["2021-03", null],
    ]);
  });

  test("keeps a year written against its month with a dot, but not one inside a longer number", async () => {
    native.answers = [{ person, places: [place([], { started: "2018-04", ended: "1990-01" })] }];
    const found = await readResume(native, "Larkspur Bakery, 04.2018 to now. Call 5551990.");
    expect(found.places[0]).toMatchObject({ started: "2018-04", ended: null });
  });

  test("reads 03/04/2019 as people where I am write it, and puts right a month read the other way", async () => {
    const bakery = "Larkspur Bakery, Baker, Bath, 03/04/2019 to 05/06/2021";
    const swapped = [place([], { started: "2019-03", ended: "2021-05" })];
    writeFor("GB");
    native.answers = [{ person, places: swapped }];
    const found = await readResume(native, bakery);
    writeFor("US");
    expect(native.asked[0]!.prompt).toContain("03/04/2019 is 2019-04\n05/06/2021 is 2021-06");
    expect(found.places[0]).toMatchObject({ started: "2019-04", ended: "2021-06" });
    native.answers = [{ person, places: swapped }];
    expect((await readResume(native, bakery)).places[0]).toMatchObject({ started: "2019-03", ended: "2021-05" });
  });

  test("leaves out a place my résumé doesn't name, with its facts, and says how many", async () => {
    const found = await read([
      place([fact("Kept allergen records with Excel.")]),
      place([fact("Baked 400 loaves."), fact("Kept allergen records with Excel.")], { name: "Corner Cafe" }),
    ]);
    expect(found.places.map((p) => p.name)).toEqual(["Larkspur Bakery"]);
    expect(found.dropped).toEqual({ places: 1, numbers: 0, words: 0, long: 0 });
  });

  test("doesn't mind case, spacing or how a letter is encoded", async () => {
    const places = [place([], { name: "ACME  Corp", role: "ｂａｋｅｒ", town: "Saint\n\u00c9tienne" })];
    native.answers = [{ person, places: places.map((p) => ({ ...p, ended: "now" })) }];
    const found = await readResume(native, "Acme Corp, Baker, Saint E\u0301tienne, March 2021 to now");
    expect(found.places).toEqual(places);
  });

  test("says what to do when there is nothing to read, without using up a question", async () => {
    await expect(readResume(native, "  \n ")).rejects.toThrow("Paste your résumé");
    await expect(readResume(native, "a".repeat(40_001))).rejects.toThrow("too long");
    expect(native.asked).toEqual([]);
  });
});

describe("saving what I chose", () => {
  const details = { ...person, links: [{ label: "Code", url: "https://code.example/robin" }] };
  const mine = () => native.db.all("select name, email, phone, links from person");

  test("adds the places, facts and skills, and my details", async () => {
    await saveImport(native, [place([fact("Kept allergen records with Excel.", ["Excel"])])], details);
    const [saved] = await allPlaces(native.db);
    expect(saved).toMatchObject({ name: "Larkspur Bakery", role: "Baker", town: "Bath", started: "2021-03" });
    expect(saved!.facts.map((f) => [f.text, f.skills, f.standing])).toEqual([
      ["Kept allergen records with Excel.", ["Excel"], "word"],
    ]);
    expect(await mine()).toEqual([{ ...person, links: JSON.stringify(details.links) }]);
  });

  test("adds nothing twice when I bring in the same résumé again", async () => {
    await saveImport(native, [place([fact("Kept allergen records with Excel.")])]);
    await saveImport(native, [place([fact("Kept allergen records  with excel."), fact("Baked bread.")])]);
    const places = await allPlaces(native.db);
    expect(places.map((p) => p.facts.map((f) => f.text))).toEqual([
      ["Kept allergen records with Excel.", "Baked bread."],
    ]);
  });

  test("knows a place and fact I already have, however its marks are typed", async () => {
    await saveImport(native, [place([fact("Ran the café’s stock-take.")], { name: "O’Brien–Smith" })]);
    await saveImport(native, [place([fact("Ran the café's stock‑take.")], { name: "O'Brien-Smith" })]);
    const places = await allPlaces(native.db);
    expect(places.map((p) => [p.name, p.facts.length])).toEqual([["O’Brien–Smith", 1]]);
  });

  test("knows a place again when its start is read differently the second time", async () => {
    const baked = fact("Kept allergen records with Excel.");
    await saveImport(native, [place([baked])]);
    await saveImport(native, [place([baked], { started: "2021-01" })]);
    await saveImport(native, [place([fact("Baked bread.")], { started: null })]);
    const places = await allPlaces(native.db);
    expect(places.map((p) => [p.started, p.facts.length])).toEqual([["2021-03", 2]]);
  });

  test("adds once what the résumé says twice, and keeps two roles at one employer apart", async () => {
    const baked = fact("Baked bread.");
    await saveImport(native, [
      place([baked, baked]),
      place([fact("Ran the shop.")], { role: "Manager", started: "2022-01" }),
    ]);
    const places = await allPlaces(native.db);
    expect(places.map((p) => [p.role, p.facts.length])).toEqual([
      ["Manager", 1],
      ["Baker", 1],
    ]);
  });

  test("counts what I already have", async () => {
    const read = [place([fact("Kept allergen records with Excel."), fact("Baked bread.")])];
    await saveImport(native, [place([fact("Baked  bread.")])]);
    expect(alreadyThere(await allPlaces(native.db), read)).toBe(1);
  });

  test("saves a place whose end couldn’t be read", async () => {
    await saveImport(native, [{ ...place([]), endUnread: true }]);
    expect((await allPlaces(native.db)).map((p) => p.ended)).toEqual([null]);
  });

  test("fills only the details I haven't written", async () => {
    await native.db.batch([{ sql: "update person set name = 'Rob Vale', links = ? where id = 1", params: ['["a"]'] }]);
    await saveImport(native, [], details);
    expect(await mine()).toEqual([{ name: "Rob Vale", email: person.email, phone: person.phone, links: '["a"]' }]);
  });

  test("leaves my details alone when I didn't tick them", async () => {
    await saveImport(native, [place([])]);
    expect(await mine()).toEqual([{ name: "", email: "", phone: "", links: "[]" }]);
  });

  test("saves nothing when one part can't be saved", async () => {
    await expect(saveImport(native, [place([fact("Baked bread."), fact("  ")])], details)).rejects.toThrow();
    expect(await allPlaces(native.db)).toEqual([]);
    expect(await mine()).toEqual([{ name: "", email: "", phone: "", links: "[]" }]);
  });
});
