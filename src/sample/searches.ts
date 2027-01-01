import { insert, update, type Db, type Statement } from "@/data/db";
import { noteDoubts } from "@/data/doubts";
import { localDay } from "@/domain/dates";
import type { Search } from "@/domain/posting";
import { SAMPLE_NOW } from "./fill";

/** The sample's searches and what they found on its Wednesday morning. All of it is made up. */

const at = "2026-12-09T11:00:00Z";
const now = new Date(SAMPLE_NOW);
const TODAY = localDay(now);
const YESTERDAY = localDay(new Date(now.getTime() - 86_400_000));

const SEARCHES: Omit<Search, "id">[] = [
  {
    name: "Web and accessibility",
    titles: ["web", "frontend", "accessibility"],
    places: [],
    remote: true,
    minPay: 120_000,
    payCurrency: "USD",
  },
  {
    name: "Backend and data",
    titles: ["backend", "data", "platform"],
    places: ["Boston"],
    remote: true,
    minPay: 125_000,
    payCurrency: "USD",
  },
  {
    name: "Near Portland",
    titles: [],
    places: ["Portland", "Portsmouth"],
    remote: false,
    minPay: null,
    payCurrency: "USD",
  },
];

type Ask = [text: string, fact: string | null, skill: string];
const ALOUD: Ask = ["Pages a screen reader can use", "aloud", "Accessibility"];
const PHONES: Ask = ["Web apps people use on their phones", "stock", "React"];
const TESTS: Ask = ["Automated tests", "releases", "CI/CD"];
const LANGUAGE: Ask = ["Python or TypeScript", "tides", "Python"];
const TERRAFORM: Ask = ["Terraform", null, "Terraform"];

interface Found {
  id: string;
  company: string;
  title: string;
  place: string;
  pay?: [number, number];
  list?: "himalayas";
  /** What the posting says before its asks. */
  says: string;
  /** None for one nobody has read yet. */
  asks?: Ask[];
  firstPosted?: string;
  returned?: string[];
  foundAt?: string;
}

const NEW: Found[] = [
  {
    id: "tansley",
    company: "Tansley Clinics",
    title: "Web engineer",
    place: "Remote in the US",
    pay: [125_000, 150_000],
    says: "Tansley books visits for small clinics. Many of the people who use it can’t see the screen, or are on an old phone.",
    asks: [ALOUD, PHONES, ["Fast pages on slow connections", "tides", "TypeScript"], TESTS],
    firstPosted: "2026-12-08",
  },
  {
    id: "pellam",
    company: "Pellam Instruments",
    title: "Embedded engineer",
    place: "Portsmouth, two days in",
    says: "Pellam makes the box that tells a survey boat where it is.",
    asks: [
      ["C or C++", "rocket", "C++"],
      ["Work out position from sensors", "rocket", "State estimation"],
      ["Mapping with a camera", "robot", "Computer vision"],
      TESTS,
    ],
    firstPosted: "2026-12-07",
  },
  {
    id: "alder",
    company: "Alder and Finch",
    title: "Full-stack developer",
    place: "Portland, Maine",
    pay: [115_000, 130_000],
    says: "Alder and Finch runs the ordering app for forty bakeries.",
    asks: [PHONES, LANGUAGE, ["GraphQL", null, "GraphQL"]],
    firstPosted: "2026-12-08",
  },
  {
    id: "kestrel",
    company: "Kestrel Grid",
    title: "Backend engineer",
    place: "Remote in the United States",
    pay: [135_000, 155_000],
    list: "himalayas",
    says: "Kestrel tells power companies where a line is about to fail.",
    asks: [
      LANGUAGE,
      ["Make slow queries fast", "timetable", "PostgreSQL"],
      ["APIs on a major cloud", "booking", "AWS"],
      ["Keep two systems in step", "tickets", "PostgreSQL"],
      TERRAFORM,
    ],
  },
  {
    id: "ferrowby",
    company: "Ferrowby Staffing",
    title: "Backend engineer",
    place: "Remote, from any country",
    pay: [210_000, 210_000],
    list: "himalayas",
    says: [
      "Work from home on your own hours. No interview needed.",
      "You will need to pay $85 for a background check before your first day.",
      "Message our hiring manager on Telegram to get started today.",
    ].join("\n"),
  },
  {
    id: "cawdor",
    company: "Cawdor Systems",
    title: "Platform engineer",
    place: "Remote in the US",
    says: "Cawdor is always looking for strong platform engineers.\nYou have run services that many people depend on.",
    firstPosted: "2026-09-26",
    returned: ["2026-10-27", "2026-11-24"],
  },
];

/** One from last week that nobody has read. */
const OLDER: Found = {
  id: "wrenfield",
  company: "Wrenfield Tidal",
  title: "Platform engineer",
  place: "Remote in the US",
  pay: [130_000, 150_000],
  says: "Wrenfield runs the control rooms of three tidal power stations.\nYou write services in Python and look after them.",
  firstPosted: "2026-12-02",
  foundAt: "2026-12-03T11:00:00Z",
};

/** Followed, and looked at this morning. The companies of earlier jobs come after. */
const FOLLOWED = [
  "Tansley Clinics",
  "Pellam Instruments",
  "Alder and Finch",
  "Osprey Weather",
  "Cawdor Systems",
  "Tidewell Energy",
  "Palmetto Transit",
  "Linden Court",
  "Fennimore Books",
  "Northgate Rail",
  "Quayside Foods",
];

/** Saved on an earlier morning and still open. */
const SEEN = ["tidewell", "palmetto", "linden", "fennimore", "northgate", "quayside"];
/** Already here from the company's own page, or sent, when the public list named them too. */
const TWICE = ["tansley", "osprey", "cawdor", "palmetto", "linden", "fennimore", "brisco", "ashgrove", "fennick"];

type Other = [company: string, title: string, place: string];
const NO_FIT_ON_PAGES: Other[] = [
  ["Tansley Clinics", "Clinic trainer", "Remote in the US"],
  ["Tansley Clinics", "Billing specialist", "Remote in the US"],
  ["Pellam Instruments", "Boat technician", "Newport"],
  ["Pellam Instruments", "Sales engineer", "Remote in the US"],
  ["Alder and Finch", "Bakery support", "Burlington"],
  ["Osprey Weather", "Forecaster", "Remote in the US"],
  ["Osprey Weather", "Field technician", "Duluth"],
  ["Tidewell Energy", "Wind farm planner", "Boston"],
  ["Tidewell Energy", "Accountant", "Boston"],
  ["Palmetto Transit", "Android developer", "Remote in the US"],
  ["Palmetto Transit", "Rider support lead", "Charleston"],
  ["Linden Court", "Product designer", "Remote in the US"],
  ["Linden Court", "Account manager", "Remote in the US"],
  ["Fennimore Books", "Buyer", "Chicago"],
  ["Northgate Rail", "Timetable planner", "Boston"],
  ["Northgate Rail", "Platform manager, Back Bay", "New Haven"],
  ["Quayside Foods", "Warehouse lead", "Bangor"],
  ["Quayside Foods", "Driver", "Bangor"],
];
const NO_FIT_ON_LIST: Other[] = [
  ["Brisco Learning", "Curriculum writer", "Remote in the United States"],
  ["Brisco Learning", "Customer support lead", "Remote in the United States"],
  ["Ashgrove Robotics", "Machine learning researcher", "Remote in Canada"],
  ["Linden Court", "Account manager", "Remote in the United States"],
  ["Tansley Clinics", "Billing specialist", "Remote in the United States"],
  ["Osprey Weather", "Forecaster", "Remote in the United States"],
];

const pageOf = (id: string) => `https://jobs.example/${id}`;

function saved(job: Found): Statement[] {
  const asks = job.asks ?? [];
  return [
    insert("jobs", {
      id: job.id,
      source_id: job.id,
      public_list: job.list,
      url: pageOf(job.id),
      company: job.company,
      title: job.title,
      place: job.place,
      pay_min: job.pay?.[0],
      pay_max: job.pay?.[1],
      posting: [`${job.title} at ${job.company}`, job.says, ...asks.map(([text]) => `${text}.`)].join("\n"),
      first_posted_at: job.firstPosted && `${job.firstPosted}T12:00:00Z`,
      updated_at: job.list && "2026-12-08T12:00:00Z",
      closes_at: job.list && "2027-02-06T12:00:00Z",
      found_at: job.foundAt ?? at,
      read_at: job.asks && at,
    }),
    ...asks.flatMap(([text, fact, skill], i) => [
      insert("asks", { id: `${job.id}-${i}`, job_id: job.id, position: i + 1, text, quote: text, skill }),
      ...(fact ? [insert("matches", { ask_id: `${job.id}-${i}`, fact_id: fact, chosen_by: "claude" })] : []),
    ]),
    ...(job.returned ?? []).map((day) => insert("job_returns", { job_id: job.id, at: `${day}T12:00:00Z` })),
  ];
}

const HERE = "insert into looked_at (day, source, key, company, title, place, url, outcome, job_id)";
/** A posting looked at this morning that is, or already was, one of the saved jobs. */
const known = (source: string, outcome: "new" | "seen" | "same") => (id: string) => ({
  sql: `${HERE} select ?, ?, id, company, title, place, url, ?, id from jobs where id = ?`,
  params: [TODAY, source, outcome, id],
});
const other =
  (source: string) =>
  ([company, title, place]: Other, i: number) =>
    insert("looked_at", {
      day: TODAY,
      source,
      key: `other-${i}`,
      company,
      title,
      place,
      url: pageOf(`other-${source}-${i}`),
      outcome: "no_fit",
    });

function looked(): Statement[] {
  const look = (day: string, source: string, asked: string[]) =>
    insert("looks", { day, source, at: `${day}T11:00:00Z`, asked: JSON.stringify(asked) });
  const words = ["web", "backend", "frontend", "data", "accessibility", "platform"];
  const onPages = NEW.filter((job) => !job.list).map((job) => job.id);
  return [
    look(YESTERDAY, "boards", FOLLOWED),
    look(YESTERDAY, "himalayas", words),
    look(TODAY, "boards", FOLLOWED),
    look(TODAY, "himalayas", words),
    ...[...onPages, "osprey"].map(known("boards", "new")),
    ...SEEN.map(known("boards", "seen")),
    ...NO_FIT_ON_PAGES.map(other("boards")),
    ...NEW.filter((job) => job.list).map((job) => known("himalayas", "new")(job.id)),
    ...TWICE.map(known("himalayas", "same")),
    ...NO_FIT_ON_LIST.map(other("himalayas")),
  ];
}

/** Three searches, the companies followed, and one morning's look. Goes on top of the sample's jobs. */
export async function fillSearches(db: Db): Promise<void> {
  await db.batch([
    { sql: "delete from searches" },
    ...SEARCHES.map((search, i) =>
      insert("searches", {
        id: `search-${i + 1}`,
        name: search.name,
        titles: JSON.stringify(search.titles),
        places: JSON.stringify(search.places),
        remote: search.remote,
        min_pay: search.minPay,
        position: i + 1,
      }),
    ),
    insert("settings", { key: "country", value: '"US"' }),
    ...FOLLOWED.map((company, i) =>
      insert("boards", {
        id: `board-${i}`,
        kind: "lever",
        token: company.toLowerCase().replaceAll(" ", "-"),
        company,
        created_at: at,
        checked_at: at,
      }),
    ),
    ...[...NEW, OLDER].flatMap(saved),
    update("jobs", { first_posted_at: "2026-12-08T12:00:00Z" }, { id: "osprey" }),
    { sql: "update jobs set remote = 1 where instr(lower(place), 'remote') > 0" },
    ...looked(),
  ]);
  await noteDoubts({ db, now: () => now });
}
