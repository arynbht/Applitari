import type { ProofKind } from "./fill";

/** A made-up person, made-up employers and made-up jobs. Any likeness is chance. */

export const PERSON = {
  name: "Ines Calder",
  headline: "Software engineer",
  email: "ines.calder@example.com",
  phone: "555 0142",
  place: "Portland, Maine",
  links: [
    { label: "Code", url: "https://code.example/ines" },
    { label: "Website", url: "https://ines-calder.example" },
  ],
};

interface SampleFact {
  id: string;
  text: string;
  skills: string[];
  proof?: [ProofKind, label: string, url?: string];
  source?: [number: string, said: string];
}

interface SamplePlace {
  id: string;
  kind: "work" | "project" | "study";
  name: string;
  role: string;
  town: string;
  started: string;
  ended: string | null;
  facts: SampleFact[];
}

export const PLACES: SamplePlace[] = [
  {
    id: "halden",
    kind: "work",
    name: "Halden Ferries",
    role: "Software engineer",
    town: "Portland, Maine",
    started: "2023-06",
    ended: null,
    facts: [
      {
        id: "tickets",
        text: "Moved ticket sales off an old system and kept both in step until every boat had switched over, with no lost sales.",
        skills: ["PostgreSQL", "SQL Server"],
      },
      {
        id: "timetable",
        text: "Cut the time a sailing timetable takes to load by 60% by rewriting its slowest queries and caching the rest.",
        skills: ["PostgreSQL", "Redis"],
      },
      {
        id: "booking",
        text: "Runs the booking APIs on AWS, with alerts that reach whoever is on call.",
        skills: ["AWS", "TypeScript"],
      },
    ],
  },
  {
    id: "tallis",
    kind: "work",
    name: "Tallis & Rowe",
    role: "Junior developer",
    town: "Portsmouth, New Hampshire",
    started: "2021-07",
    ended: "2023-05",
    facts: [
      {
        id: "stock",
        text: "Built the stock app that shop staff use on their phones, which keeps working with no signal.",
        skills: ["React", "TypeScript"],
        proof: ["link", "The shop’s own write-up", "https://tallis-rowe.example/stock-app"],
      },
      {
        id: "releases",
        text: "Set up automated tests and releases, so three teams ship on any day instead of once a month.",
        skills: ["CI/CD", "Docker"],
      },
      {
        id: "helper",
        text: "Added a writing helper built on a language model, and checked its answers against 200 real examples before release.",
        skills: ["Language models", "Python"],
      },
    ],
  },
  {
    id: "tidebook",
    kind: "project",
    name: "Tidebook",
    role: "",
    town: "",
    started: "2024-02",
    ended: null,
    facts: [
      {
        id: "tides",
        text: "Made a free tide and weather page for small boats: a Python service, and a TypeScript page that loads on a slow connection.",
        skills: ["Python", "TypeScript"],
        proof: ["link", "Public code", "https://code.example/ines/tidebook"],
      },
    ],
  },
  {
    id: "plotter",
    kind: "project",
    name: "Plotter",
    role: "",
    town: "",
    started: "2023-01",
    ended: "2023-08",
    facts: [
      {
        id: "robot",
        text: "Built a small robot that drives around a room and draws its floor plan from what its camera sees.",
        skills: ["C++", "Computer vision", "Robotics"],
      },
    ],
  },
  {
    id: "signpost",
    kind: "project",
    name: "Signpost",
    role: "",
    town: "",
    started: "2022-03",
    ended: "2022-11",
    facts: [
      {
        id: "aloud",
        text: "Wrote a browser add-on that reads a page aloud in the order that makes sense, tested with people who can’t see the screen.",
        skills: ["Accessibility", "JavaScript"],
        proof: ["link", "Article about how it works", "https://ines-calder.example/signpost"],
      },
    ],
  },
  {
    id: "wexford",
    kind: "study",
    name: "Wexford State University",
    role: "BSc Computer Science",
    town: "",
    started: "2017-09",
    ended: "2021-05",
    facts: [
      {
        id: "rocket",
        text: "Wrote the software that works out height and speed on the rocket club’s flight computer, in C.",
        skills: ["C", "State estimation"],
        proof: ["link", "Article with the flight data", "https://ines-calder.example/flight-computer"],
      },
    ],
  },
];

export interface SampleJob {
  id: string;
  company: string;
  title: string;
  place: string;
  /** Null when the posting gives none. */
  pay: [number, number] | null;
  intro: string;
  /** The words in the posting, the short form, the matching fact, and the skill it names. */
  asks: [quote: string, text: string, fact: string | null, skill: string][];
  /** The question their form asks beyond the usual, and a draft from the facts named. */
  extra?: [question: string, answer: string, facts: string[]];
}

const terraform: SampleJob["asks"][number] = ["You describe servers in Terraform", "Terraform", null, "Terraform"];
const kubernetes: SampleJob["asks"][number] = ["You have run services on Kubernetes", "Kubernetes", null, "Kubernetes"];
const graphql: SampleJob["asks"][number] = ["Our apps talk to a GraphQL API", "GraphQL", null, "GraphQL"];
const tests: SampleJob["asks"][number] = [
  "You care about automated tests",
  "Automated tests and releases",
  "releases",
  "CI/CD",
];
const services: SampleJob["asks"][number] = [
  "You write services in Python or TypeScript",
  "Services in Python or TypeScript",
  "tides",
  "Python",
];

export const JOBS: SampleJob[] = [
  {
    id: "tidewell",
    company: "Tidewell Energy",
    title: "Backend engineer",
    place: "Boston, two days in the office",
    pay: [135_000, 160_000],
    intro: "Tidewell runs the software behind small wind farms. We are replacing the system that bills our customers.",
    asks: [
      [
        "Keep the old and new billing systems in step while we switch",
        "Keep two systems in step while one is replaced",
        "tickets",
        "PostgreSQL",
      ],
      services,
      ["You know how to make a slow query fast", "Make slow queries fast", "timetable", "PostgreSQL"],
      ["Experience running APIs on a major cloud", "APIs on a major cloud", "booking", "AWS"],
      terraform,
    ],
    extra: [
      "Why do you want to work here?",
      "Your billing move is the job I have just done. At Halden Ferries I moved ticket sales off an old system and kept both in step until every boat had switched over, and I’d like to do that work again somewhere the power comes from wind.",
      ["tickets"],
    ],
  },
  {
    id: "ashgrove",
    company: "Ashgrove Robotics",
    title: "Perception engineer",
    place: "Remote in the US",
    pay: [140_000, 170_000],
    intro: "Ashgrove builds machines that check greenhouse crops overnight.",
    asks: [
      [
        "Background in sensor fusion or state estimation",
        "Sensor fusion and state estimation",
        "rocket",
        "State estimation",
      ],
      ["You have mapped a space with a moving camera", "Mapping a space with a robot", "robot", "Robotics"],
      ["Comfortable in C or C++", "C or C++", "rocket", "C++"],
      ["You ship tested code every week", "Automated tests and releases", "releases", "CI/CD"],
      ["Speed up vision code with CUDA", "CUDA", null, "CUDA"],
    ],
  },
  {
    id: "corbin",
    company: "Corbin Medical",
    title: "AI engineer",
    place: "Hybrid in Providence",
    pay: [145_000, 175_000],
    intro: "Corbin helps clinics find the right note at the right time.",
    asks: [
      [
        "Shipped a feature built on a language model",
        "Ship features built on language models",
        "helper",
        "Language models",
      ],
      [
        "You know how to tell a good answer from a bad one",
        "Judge whether a model’s answers are good",
        "helper",
        "Language models",
      ],
      services,
      [
        "Your work holds up for people using screen readers",
        "Design that works for blind users",
        "aloud",
        "Accessibility",
      ],
      ["You have read or written FHIR records", "FHIR health records", null, "FHIR"],
    ],
    extra: [
      "Tell us about something you built with a language model.",
      "A writing helper for shop staff at Tallis & Rowe. Before release I checked its answers against 200 real examples, and that check stayed in place for every change after.",
      ["helper"],
    ],
  },
  {
    id: "palmetto",
    company: "Palmetto Transit",
    title: "Full-stack developer",
    place: "Remote in the US",
    pay: [120_000, 145_000],
    intro: "Palmetto makes the app that tells riders when their bus is really coming.",
    asks: [
      ["Web apps people use on their phones", "Web apps people use on their phones", "stock", "React"],
      [
        "Our riders include people who use screen readers",
        "Design that works for blind users",
        "aloud",
        "Accessibility",
      ],
      ["Pages must load on a slow connection", "Fast pages on slow connections", "tides", "TypeScript"],
      ["You can find why a page is slow", "Find out why something is slow", "timetable", "PostgreSQL"],
      graphql,
    ],
  },
  {
    id: "linden",
    company: "Linden Court",
    title: "Platform engineer",
    place: "Remote in the US",
    pay: [150_000, 175_000],
    intro: "Linden Court books hearing rooms for county courts.",
    asks: [
      ["Build the tools other engineers rely on", "Build tools other engineers rely on", "releases", "CI/CD"],
      ["Look after services on AWS", "Services on AWS", "booking", "AWS"],
      ["Write Python or TypeScript every day", "Services in Python or TypeScript", "tides", "Python"],
      kubernetes,
      terraform,
    ],
  },
  ...(
    [
      [
        "fennimore",
        "Fennimore Books",
        "Backend developer",
        "Remote in the US",
        [118_000, 138_000],
        [services, terraform, kubernetes],
      ],
      [
        "osprey",
        "Osprey Weather",
        "Data engineer",
        "Remote in the US",
        [130_000, 150_000],
        [services, terraform, kubernetes],
      ],
      [
        "marlow",
        "Marlow Clinics",
        "Integration engineer",
        "Hartford, three days in the office",
        [115_000, 135_000],
        [["You have worked with FHIR", "FHIR health records", null, "FHIR"], tests, graphql],
      ],
      [
        "quayside",
        "Quayside Foods",
        "Site reliability engineer",
        "Portland, Maine",
        [125_000, 148_000],
        [terraform, kubernetes, tests],
      ],
      [
        "brisco",
        "Brisco Learning",
        "Full-stack developer",
        "Remote in the US",
        [110_000, 132_000],
        [graphql, tests, terraform],
      ],
      [
        "northgate",
        "Northgate Rail",
        "Platform engineer",
        "Boston, two days in the office",
        [138_000, 162_000],
        [kubernetes, terraform, tests],
      ],
    ] as [string, string, string, string, [number, number], SampleJob["asks"]][]
  ).map(([id, company, title, place, pay, asks]) => ({
    id,
    company,
    title,
    place,
    pay,
    asks,
    intro: `${company} is hiring.`,
  })),
];

const FAST: SampleJob["asks"][number] = ["Make slow pages fast", "Make slow pages fast", "timetable", "PostgreSQL"];
const OFFLINE: SampleJob["asks"][number] = [
  "Apps that work with no signal",
  "Apps that work with no signal",
  "stock",
  "React",
];
const ALOUD: SampleJob["asks"][number] = [
  "Pages a screen reader can use",
  "Pages a screen reader can use",
  "aloud",
  "Accessibility",
];
const PYTHON: SampleJob["asks"][number] = ["Python services", "Python services", "tides", "Python"];
const FHIR: SampleJob["asks"][number] = ["FHIR health records", "FHIR health records", null, "FHIR"];

/** What Claude would write for an interview, by the ask it is about, in the shape it answers in. */
export const WORDED: Record<
  string,
  { question: string; fact: string; start: string; then: string; missing: string } | undefined
> = {
  "Apps that work with no signal": {
    question: "How does an app keep working with no signal?",
    fact: "stock",
    start: "You built the stock app that shop staff use on their phones.",
    then: "Keep working with no signal.",
    missing: "What happened to changes made with no signal once it came back.",
  },
  "Pages a screen reader can use": {
    question: "How do you test a page for blind users?",
    fact: "aloud",
    start: "You wrote a browser add-on that reads a page aloud in the order that makes sense.",
    then: "Make sense to people who can’t see the screen. They tested it.",
    missing: "How many people tested it. Look it up, or say you don’t know.",
  },
  "Python services": {
    question: "Tell us about a service you wrote in Python.",
    fact: "tides",
    start: "You made a free tide and weather page for small boats, with a Python service behind it.",
    then: "Load on a slow connection.",
    missing: "How many people use Tidebook. Look it up, or say you don’t know.",
  },
  "Make slow pages fast": {
    question: "Tell us about something slow that you made fast.",
    fact: "timetable",
    start: "You cut the time a sailing timetable takes to load by 60%.",
    then: "Show the same sailings, from queries you rewrote and a cache for the rest.",
    missing: "",
  },
  "FHIR health records": {
    question: "Have you worked with FHIR health records?",
    fact: "tickets",
    start: "you kept an old and a new ticket system in step until every boat had switched over.",
    then: "",
    missing: "",
  },
};

/** Follow-ups Claude would draft, by the company they are for. */
export const FOLLOW_UPS: Record<string, { answer: string; facts: string[] }> = {
  "Osier Library Trust": {
    answer:
      "Hello, I applied for the full-stack developer job and I’m still keen. Pages that everyone can use matter to me: I wrote a browser add-on that reads a page aloud in the order that makes sense, tested with people who can’t see the screen. Is there anything else you’d like to see from me?",
    facts: ["aloud"],
  },
  "Merrowdale Schools": {
    answer:
      "Hello, I applied for the backend engineer job and I’m still interested. I made a free tide and weather page for small boats, with a Python service behind it, and I’d enjoy doing that kind of work for schools. Is there anything else I can send you?",
    facts: ["tides"],
  },
};

interface SampleInterview {
  day: string;
  at: string;
  minutes: number;
  how: "video" | "phone" | "in person";
  with_whom?: string;
  link?: string;
  /** What they really asked, for one that is over. */
  asked?: string[];
}

export interface SentSample {
  job: SampleJob;
  sentOn: string;
  reply?: { is: "interview" | "rejected"; first: string; last: string };
  followedOn?: string;
  /** Taken down since. */
  closed?: boolean;
  /** The sign-in page, and the name used there. */
  site?: [url: string, as: string];
  statusUrl?: string;
  contact?: string;
  notes?: string;
  interviews?: SampleInterview[];
  /** The asks whose answer was said aloud, and when. */
  said?: { asks: string[]; on: string };
  toAsk?: string[];
}

const sent = (
  sentOn: string,
  [id, company, title, place]: [string, string, string, string],
  pay: SampleJob["pay"],
  asks: SampleJob["asks"],
  more: Omit<SentSample, "job" | "sentOn"> = {},
): SentSample => ({
  job: { id, company, title, place, pay, intro: `${company} is hiring in ${place}.`, asks },
  sentOn,
  ...more,
});

/** Applications that went out before the sample's Wednesday. */
export const SENT_JOBS: SentSample[] = [
  sent(
    "2026-12-07",
    ["penrose", "Penrose Ferries", "Backend engineer", "Portland, Maine"],
    [110_000, 130_000],
    [FAST, PYTHON],
  ),
  sent(
    "2026-12-02",
    ["fennick", "Fennick Health", "Web engineer", "Remote in the US"],
    [125_000, 145_000],
    [OFFLINE, ALOUD, PYTHON, FAST, FHIR],
    {
      reply: { is: "interview", first: "2026-12-08", last: "2026-12-08" },
      site: ["https://jobs.fennick.example", PERSON.email],
      statusUrl: "https://jobs.fennick.example/applications",
      contact: "hiring@fennick.example",
      interviews: [
        {
          day: "2026-12-14",
          at: "10:00",
          minutes: 45,
          how: "video",
          with_whom: "Dara Finch",
          link: "https://meet.example/fennick",
        },
      ],
      said: { asks: ["Apps that work with no signal", "Pages a screen reader can use"], on: "2026-12-08" },
      toAsk: [
        "Where do people lose signal when they use your app today?",
        "Who tests your pages with a screen reader now, and how often?",
        "How much of the first month is FHIR, and who would I learn it from?",
      ],
    },
  ),
  sent(
    "2026-11-28",
    ["merrowdale", "Merrowdale Schools", "Backend engineer", "Remote in the US"],
    null,
    [PYTHON, FAST],
    { site: ["https://merrowdale.example", "ines.calder"], statusUrl: "https://merrowdale.example/status" },
  ),
  sent(
    "2026-11-26",
    ["osier", "Osier Library Trust", "Full-stack developer", "Providence"],
    [105_000, 120_000],
    [ALOUD, FAST],
    {
      closed: true,
      site: ["https://jobs.osier.example", PERSON.email],
      statusUrl: "https://jobs.osier.example/status",
    },
  ),
  sent(
    "2026-11-23",
    ["larkspur", "Larkspur Maps", "Frontend engineer", "Remote in the US"],
    [115_000, 135_000],
    [ALOUD, FAST, graphql],
    {
      followedOn: "2026-12-04",
      site: ["https://larkspur.example", PERSON.email],
      statusUrl: "https://larkspur.example/status",
    },
  ),
  sent(
    "2026-11-20",
    ["brae", "Brae Water", "Software engineer", "Remote in the US"],
    [120_000, 140_000],
    [OFFLINE, ALOUD, PYTHON, FAST],
    {
      closed: true,
      reply: { is: "interview", first: "2026-11-27", last: "2026-12-04" },
      notes: "The first one was with the person who leads the team. The second is with two of the engineers.",
      interviews: [
        {
          day: "2026-12-03",
          at: "11:00",
          minutes: 30,
          how: "phone",
          asked: [
            "How did you find out which part of the timetable was slow?",
            "What do you do when two people disagree about how to build something?",
          ],
        },
        { day: "2026-12-17", at: "13:00", minutes: 60, how: "video" },
      ],
      said: { asks: ["Apps that work with no signal", "Make slow pages fast"], on: "2026-12-02" },
      toAsk: ["Which of your pages are slow today, and who notices first?", "Where do your crews lose signal?"],
    },
  ),
  sent("2026-11-18", ["quill", "Quill and Harbor", "Backend engineer", "Boston"], [125_000, 140_000], [FAST], {
    closed: true,
    reply: { is: "rejected", first: "2026-11-30", last: "2026-11-30" },
    site: ["https://quill.example", PERSON.email],
    statusUrl: "https://quill.example/status",
  }),
  sent(
    "2026-11-12",
    ["copperwick", "Copperwick Savings", "Data engineer", "Boston"],
    [130_000, 150_000],
    [PYTHON, terraform],
    { closed: true, reply: { is: "rejected", first: "2026-11-16", last: "2026-11-16" } },
  ),
];

/** A form that was filled in the day before, and may or may not have been sent. */
export const FILLED = { jobId: "corbin", on: "2026-12-08" };

export const SAVED_ANSWERS: [key: string, question: string, answer: string][] = [
  [
    "are you legally authorized to work in the united states",
    "Are you legally authorized to work in the United States?",
    "Yes",
  ],
  ["will you now or in the future need visa sponsorship", "Will you now or in the future need visa sponsorship?", "No"],
  [
    "what are your salary expectations",
    "What are your salary expectations?",
    "$140,000, depending on the rest of the offer",
  ],
  ["when can you start", "When can you start?", "Four weeks after an offer"],
];

interface SampleGuide {
  skill: string;
  project: string;
  resources: [
    kind: "book" | "course" | "reference",
    title: string,
    author: string,
    url: string,
    isbn: string,
    free: boolean,
  ][];
  steps: [week: number, kind: "read" | "practise" | "make", text: string, resource: number | null, done: boolean][];
  cards: [question: string, answer: string][];
}

export const GUIDES: SampleGuide[] = [
  {
    skill: "Terraform",
    project: "Describe one Tidebook server in code",
    resources: [
      [
        "book",
        "Terraform: Up & Running",
        "Yevgeniy Brikman",
        "https://openlibrary.org/isbn/9781098116743",
        "9781098116743",
        false,
      ],
      [
        "course",
        "HashiCorp’s own tutorials",
        "HashiCorp",
        "https://developer.hashicorp.com/terraform/tutorials",
        "",
        true,
      ],
    ],
    steps: [
      [1, "read", "Terraform: Up & Running, the first two chapters", 0, true],
      [1, "practise", "HashiCorp’s tutorials: build, change and destroy a server", 1, false],
      [2, "read", "Terraform: Up & Running, how to manage state", 0, false],
      [2, "practise", "HashiCorp’s tutorials: keep state somewhere shared", 1, false],
      [3, "make", "Describe one Tidebook server in code, then rebuild it from nothing", null, false],
    ],
    cards: [
      ["What does Terraform keep in its state file?", "What it built last time, so it can tell what changed."],
      ["Which command shows changes without making them?", "terraform plan"],
      ["Why keep state somewhere shared?", "So two people don’t change the same server from different records."],
    ],
  },
];
