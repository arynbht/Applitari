import { describe, expect, test } from "vitest";
import { isOver, lengthOf, nextStep, statusOf } from "./applied";
import { csv } from "./csv";
import { addDays, clockTime, dayOf, daysBetween, middleOf, nearDay, onDay } from "./days";
import { aboutAnswers, howLongTheyTook, saidAboutPay, whatGotInterviews, type Sent } from "./going";
import { gapAnswer, plainQuestion, plainToAsk, points, type Backing } from "./interview";
import { readPay } from "./pay";

describe("days", () => {
  test("are counted on the calendar, across a change of clocks and a year", () => {
    expect(daysBetween("2026-10-30", "2026-11-09")).toBe(10);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(addDays("2027-02-26", 10)).toBe("2027-03-08");
  });

  test("a picked day stays that day", () => {
    expect(dayOf(middleOf("2026-12-09"))).toBe("2026-12-09");
  });

  test.each([
    ["2026-12-09", "today"],
    ["2026-12-10", "tomorrow"],
    ["2026-12-08", "yesterday"],
    ["2026-12-14", "on Monday"],
    ["2026-12-16", "on December 16"],
    ["2026-12-03", "on December 3"],
  ])("%s is said as “%s”", (day, said) => expect(onDay(day, "2026-12-09")).toBe(said));

  test("times are said as people say them", () => {
    expect(["10:00", "13:30", "00:05", "12:00"].map(clockTime)).toEqual(["10 am", "1:30 pm", "12:05 am", "12 pm"]);
    expect(nearDay("2026-12-14")).toBe("Mon, Dec 14");
  });
});

test("no answer starts at ten days, and only while nothing was heard", () => {
  expect(statusOf({ state: "sent", days: 9 })).toBe("Sent");
  expect(statusOf({ state: "sent", days: 10 })).toBe("No answer");
  expect(statusOf({ state: "heard", days: 40 })).toBe("Heard back");
});

describe("what's next", () => {
  const job = {
    state: "sent" as const,
    sentOn: "2026-12-07",
    followedUpOn: null,
    letGoOn: null,
    nextWritten: "",
    interviews: [],
  };
  const time = { day: "2026-12-14", at: "10:00", minutes: 45, how: "video" as const };
  const clock = "2026-12-09T09:00";
  test.each([
    ["a new one", job, "Follow up", "Thu, Dec 17"],
    ["one on its tenth day", { ...job, sentOn: "2026-11-29" }, "Follow up", "Today"],
    ["an old one", { ...job, sentOn: "2026-11-26" }, "Follow up", "Was due Dec 6"],
    ["one followed up", { ...job, sentOn: "2026-11-23", followedUpOn: "2026-12-04" }, "Let it go on Dec 14", ""],
    ["an interview", { ...job, state: "interview" as const, interviews: [time] }, "Interview", "Mon, Dec 14 at 10 am"],
    ["an interview with no day yet", { ...job, state: "interview" as const }, "Add the day", ""],
    ["my own words", { ...job, nextWritten: "Ask Dana", state: "offer" as const }, "Ask Dana", ""],
  ])("%s", (_which, it, what, when) => expect(nextStep(it, clock)).toMatchObject({ what, when }));

  test("nothing, once they said no or I let it go", () => {
    expect(nextStep({ ...job, state: "rejected", interviews: [time] }, clock)).toBeNull();
    expect(nextStep({ ...job, letGoOn: "2026-12-08" }, clock)).toBeNull();
  });

  test("an interview is over once its time has passed, or its day when it has no time", () => {
    expect(isOver(time, "2026-12-14T09:59")).toBe(false);
    expect(isOver(time, "2026-12-14T10:01")).toBe(true);
    expect(isOver({ ...time, at: null }, "2026-12-14T18:00")).toBe(false);
    expect(isOver({ ...time, at: null }, "2026-12-15T00:00")).toBe(true);
    expect(lengthOf(time)).toBe("45 minutes by video");
    expect(lengthOf({ ...time, minutes: null, how: "" })).toBe("");
  });
});

describe("how it's going says only what the numbers support", () => {
  const one = (state: Sent["state"], proven: number, asks = 4): Sent => ({
    state,
    proven,
    asks,
    waited: 5,
    answeredOn: state === "sent" ? null : "2026-12-01",
    interviews: [],
  });
  const rest = [one("sent", 1), one("rejected", 1), one("sent", 0), one("sent", 1)];

  test("nothing about fewer than five", () => {
    expect(whatGotInterviews([one("interview", 3), ...rest.slice(0, 3)])).toBeNull();
  });

  test("nothing when one without an interview has as much proven", () => {
    expect(whatGotInterviews([one("interview", 3), one("sent", 3), ...rest])).toBeNull();
    expect(whatGotInterviews([one("interview", 3), one("offer", 1), ...rest])).toBeNull();
  });

  test("one that said no after an interview wanted to talk too", () => {
    const saidNo = { ...one("rejected", 1), interviews: ["one"] };
    expect(whatGotInterviews([one("interview", 4), one("interview", 4), saidNo, ...rest])).toBeNull();
  });

  test("nothing when nobody wants to talk, or everybody does", () => {
    expect(whatGotInterviews([...rest, one("sent", 2)])).toBeNull();
    expect(whatGotInterviews(Array.from({ length: 5 }, () => one("interview", 3)))).toBeNull();
  });

  test("the clear case, and that it is still few", () => {
    const finding = whatGotInterviews([one("interview", 3), one("interview", 4), ...rest])!;
    expect(finding.main).toBe(
      "Both interviews came from jobs where you can prove three or more things they asked for.",
    );
    expect(finding.rest).toMatch(/^None of the other four has more than one\. Six is too few to be sure/);
  });

  test("a posting nobody read is not counted as one with nothing proven", () => {
    const unread = one("sent", 0, 0);
    expect(whatGotInterviews([one("interview", 3), unread, unread, unread, unread])).toBeNull();
  });

  test("how long answers took", () => {
    expect(howLongTheyTook([one("sent", 1)])).toBeNull();
    expect(howLongTheyTook([one("offer", 1)])).toBe("The one that answered took five days.");
    expect(howLongTheyTook([one("offer", 1), { ...one("rejected", 1), waited: 13 }])).toBe(
      "The two that answered took five to 13 days.",
    );
  });
});

test("answers are named by what they are about", () => {
  const asked = ["Are you authorized to work in the US?", "What salary do you expect?", "Why us?"];
  expect(aboutAnswers(asked)).toBe("Right to work, pay and one of their own");
  expect(saidAboutPay([{ question: asked[1]!, answer: "$140,000" }])).toBe("$140,000");
  expect(saidAboutPay([])).toBeNull();
});

test("pay is read the ways people write it", () => {
  for (const typed of ["$110k to $130k", "110,000 - 130,000", "110 to 130k", "130k, 110k"]) {
    expect(readPay(typed), typed).toEqual({ min: 110_000, max: 130_000, said: "" });
  }
  expect(readPay(" ")).toEqual({ min: null, max: null, said: "" });
  expect(readPay("120k")).toEqual({ min: 120_000, max: 120_000, said: "" });
  for (const typed of ["a lot", "1 2 3"]) expect(() => readPay(typed)).toThrow("Write the pay like");
});

describe("a download", () => {
  const cellOf = (text: string) => csv([[text]]).slice(2, -3);

  test("starts with the mark that makes Excel read accents, and quotes every cell", () => {
    const file = csv([
      ["Résumé", 'He said "hi", twice'],
      ["Two\nlines", ""],
    ]);
    expect([...new TextEncoder().encode(file).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(file.slice(1)).toBe('"Résumé","He said ""hi"", twice"\r\n"Two\nlines",""\r\n');
  });

  test.each(["=1+1", "+1", "-1", "@SUM(A1)", "\t=1+1", "\r=1", "\n=1", " =1+1", "\u200b=1", "＝1+1", "\tplain"])(
    "never runs %j as a formula",
    (text) => expect(cellOf(text)).toBe(`'${text}`),
  );

  test("nor one in the middle, where cells are split at semicolons or tabs", () => {
    expect(cellOf("Dev;=1+1")).toBe("Dev;'=1+1");
    expect(cellOf("Dev\t@SUM(A1)")).toBe("Dev\t'@SUM(A1)");
  });

  test("leaves ordinary words alone", () => {
    for (const text of ["$110k to $130k", "a=b", "2026-12-09", "Café"]) expect(cellOf(text)).toBe(text);
  });
});

describe("getting ready without Claude", () => {
  const fact: Backing = {
    text: "Cut load time by 60%.",
    place: "At Halden Ferries",
    standing: "word",
    openNumber: "60%",
    proofs: [],
  };
  const none = { notes: {}, plan: "" };

  test("a plain question never says I can do what I can't", () => {
    expect(plainQuestion("FHIR", "gap")).toBe("What do you know about “FHIR”?");
    expect(plainQuestion("FHIR", "proven")).toBe("What have you done that shows “FHIR”?");
    expect(
      plainToAsk([
        { text: "Python", standing: "proven" },
        { text: "FHIR", standing: "gap" },
      ]),
    ).toEqual([
      "Where does “Python” come up in this job?",
      "How soon would I need “FHIR”, and who would I learn it from?",
    ]);
  });

  test("the points are the fact's own words, and what is still open", () => {
    const shown: Backing = {
      ...fact,
      openNumber: null,
      standing: "proven",
      proofs: [{ kind: "link", label: "Code", url: "https://a.example" }],
    };
    expect(points(none, fact, shown).map((p) => p.label)).toEqual([
      "Start with",
      "If they want a second one",
      "What your proof doesn’t say",
    ]);
    expect(points(none, shown, fact)).toMatchObject([
      { text: fact.text },
      { link: { url: "https://a.example" } },
      { text: "At Halden Ferries: Cut load time by 60%. That is on your word, so be ready to say how." },
    ]);
  });

  test("my plan comes first, and is all there is to say for a gap", () => {
    expect(points({ notes: {}, plan: "Mine" }, fact, null)[0]).toEqual({ label: "Your plan", text: "Mine" });
    expect(points({ notes: { start: "you did x." }, plan: "Mine" }, null, null)).toHaveLength(1);
    expect(gapAnswer({}, "")).toMatch(/^Say no plainly/);
  });
});
