// The side panel. It asks Applitari what to do on this page, and does only that.
const DOOR = "http://127.0.0.1:47615/ask";
const $ = (id) => document.getElementById(id);

/** Answers given here, by job and question. They last as long as the panel is open. */
const justThisTime = {};
/** The job that was filled in and not yet marked as sent. */
let open;
/** What is typed in the new questions and not yet saved, by job and question. */
const typed = {};
/** The last filling that left new questions, until that page is loaded again. */
let unsaved;

function make(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

function show({ job = "Applitari", title, note = "", button, main = [] }) {
  $("job").textContent = job;
  $("title").textContent = title;
  $("note").textContent = note;
  $("go").hidden = !button;
  $("go").disabled = false;
  $("go").textContent = button?.[0] ?? "";
  $("go").onclick = button?.[1] ?? null;
  $("main").replaceChildren(...main);
}

async function ask(question) {
  const { key } = await chrome.storage.local.get("key");
  if (!key) throw new NoKey();
  let answer;
  try {
    answer = await fetch(DOOR, {
      method: "POST",
      headers: { "x-applitari-key": key },
      body: JSON.stringify({ ...question, version: globalThis.applitariVersion }),
    });
  } catch {
    throw new Error("Applitari isn't open on this computer. Start it, then look again.");
  }
  if (answer.status === 403) throw new NoKey("That isn't the key Applitari has now. Copy it again from its Settings.");
  if (!answer.ok) throw new Error("Applitari took too long to answer. Look again.");
  const reply = await answer.json();
  if (reply.problem) throw new Error(reply.problem);
  return reply;
}

class NoKey extends Error {}

const tab = async () =>
  Number(new URLSearchParams(location.search).get("tab")) ||
  (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;

async function onPage(message) {
  try {
    return await chrome.tabs.sendMessage(await tab(), message);
  } catch {
    return undefined;
  }
}

function askForKey(why) {
  const input = make("input", { name: "key", autocomplete: "off", required: true });
  const form = make(
    "form",
    {},
    make("label", {}, "The key from Applitari's Settings", input),
    make("button", { textContent: "Connect" }),
  );
  form.onsubmit = async (event) => {
    event.preventDefault();
    await chrome.storage.local.set({ key: input.value.trim() });
    await look();
  };
  show({
    title: "Connect to Applitari",
    note: why || "Open Applitari, go to Settings, and copy the key for this browser.",
    main: [form],
  });
}

const again = ["Look again", () => look()];

/** What to say about a job that can't be filled in yet, or any more. */
const NOT_NOW = {
  waiting: {
    title: "Waiting for your yes",
    note: "Read the résumé and the answers in Applitari and approve them. Then I can fill this in.",
  },
  unprepared: {
    title: "No résumé for this job yet",
    note: "Make the résumé for it in Applitari and approve it. Then I can fill this in.",
  },
  skipped: {
    title: "You skipped this job",
    note: "If you want it after all, open it under Jobs in Applitari and press Bring it back.",
  },
  sent: {
    title: "You already sent this one",
    note: "There's no need to send it again. Look under Applied in Applitari for where it stands.",
  },
};

/** A closed job is left out of Jobs, so this doesn't send the person there. */
const CLOSED = {
  title: "This posting has closed",
  note: "It's marked closed in Applitari. If the form still works, paste the posting into Applitari again and get your résumé ready there.",
};

/** Runs one thing, and says in plain words when it can't. */
async function safely(work) {
  $("go").disabled = true;
  try {
    await work();
  } catch (problem) {
    if (problem instanceof NoKey) askForKey(problem.message);
    else show({ title: "That didn't work", note: problem.message, button: again });
  }
}

const look = () =>
  safely(async () => {
    const page = await onPage({ type: "where" });
    if (!page && open) return askIfSent(open);
    if (!page)
      return show({
        title: "No form here that I know",
        note: "I can fill in forms on Greenhouse, Lever and Ashby. If this is one, reload the page.",
        button: again,
      });
    const job = await ask({ type: "page", url: page.url });
    if (job.state === "none")
      return show({
        title: "This job isn't in Applitari yet",
        note: "Paste its posting into Applitari, and get your résumé ready there first.",
        button: again,
      });
    if (job.state !== "approved") {
      const why = job.closed && job.state !== "sent" ? CLOSED : NOT_NOW[job.state];
      return show({ job: job.company, ...why, button: again });
    }
    if (unsaved?.jobId === job.jobId && unsaved.tabId === (await tab())) return showResult(job, unsaved.result);
    show({
      job: `${job.title}, ${job.company}`,
      title: "Ready to fill this in",
      note: `With the résumé${job.letter ? ", cover letter" : ""} and answers you approved. I never press Submit.`,
      button: ["Fill it in", () => fill(job)],
    });
  });

const fill = (job) =>
  safely(async () => {
    const { person, company, file, letter } = job;
    const answers = { ...job.answers, ...justThisTime[job.jobId] };
    const result = await onPage({ type: "fill", person, company, file, letter, answers });
    if (!result) throw new Error("The form went away while I was filling it in. Reload the page and look again.");
    if (result.problem) throw new Error(result.problem);
    if (open?.jobId !== job.jobId) await ask({ type: "filled", jobId: job.jobId });
    open = job;
    unsaved = result.asked.length ? { jobId: job.jobId, tabId: await tab(), result } : undefined;
    showResult(job, result);
  });

const UNREADABLE =
  "Applitari doesn’t know every word here. Answer only if it asks nothing private, or leave it for the page.";

function newQuestion(job, { question, options, unsure }) {
  const input = options ? make("select") : make("input", { autocomplete: "off" });
  if (options) input.append(make("option", { value: "", textContent: "Choose" }), ...options.map((o) => new Option(o)));
  input.required = true;
  const draft = ((typed[job.jobId] ??= {})[question] ??= { value: "", keep: !unsure });
  input.value = draft.value;
  input.oninput = () => (draft.value = input.value);
  const keep = make("input", { type: "checkbox", checked: draft.keep });
  keep.onchange = () => (draft.keep = keep.checked);
  if (unsure) input.ariaDescription = UNREADABLE;
  const form = make(
    "form",
    {},
    ...(unsure ? [make("p", { className: "unreadable", textContent: UNREADABLE })] : []),
    make("label", {}, question, input),
    make("label", { className: "keep" }, keep, "Remember it for other forms"),
    make("button", { textContent: "Fill it in" }),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    void safely(async () => {
      (justThisTime[job.jobId] ??= {})[globalThis.applitariQuestions.key(question)] = input.value;
      // Ticking the box for a question Applitari can't read says that it asks nothing private.
      const learned = {
        type: "learned",
        jobId: job.jobId,
        question,
        answer: input.value,
        ...(unsure && { sure: true }),
      };
      if (keep.checked) await ask(learned);
      await fill(job);
    });
  };
  return form;
}

const count = (n) => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][n] ?? String(n);

const sent = (job) => [
  "I sent it",
  () =>
    safely(async () => {
      await ask({ type: "sent", jobId: job.jobId });
      open = undefined;
      show({
        job: job.company,
        title: "Written down as sent",
        note: "Applitari will tell you if it goes quiet for ten days.",
        button: ["Look at another page", () => look()],
      });
    }),
];

function sentButton(job) {
  const [textContent, onclick] = sent(job);
  const button = make("button", { type: "button", textContent });
  // A second press would be refused, and would hide that the first one worked.
  button.onclick = () => {
    button.disabled = true;
    void onclick();
  };
  return button;
}

/** The form is gone from the page, most likely because the person pressed Submit. */
const askIfSent = (job) =>
  show({
    job: `${job.title}, ${job.company}`,
    title: "Did it go through?",
    note: "The form is gone from this page. Tell me when their site says they have it.",
    button: sent(job),
  });

function showResult(job, { filled, asked, left }) {
  show({
    job: `${job.title}, ${job.company}`,
    title: asked.length ? `${count(asked.length)} new ${asked.length === 1 ? "question" : "questions"}` : "Over to you",
    note: asked.length
      ? "I don't guess. Answer here and I'll fill it in, or answer on the page."
      : "Read the page through, then press Submit on it yourself.",
    button: asked.length ? undefined : sent(job),
    main: [
      ...asked.map((question) => newQuestion(job, question)),
      ...(asked.length ? [sentButton(job)] : []),
      ...(left.length
        ? [
            make("h2", { textContent: "Yours to answer on the page" }),
            make("ul", { className: "left" }, ...left.map((l) => make("li", {}, l))),
          ]
        : []),
      make("h2", { textContent: `Filled in, ${filled.length}` }),
      make(
        "dl",
        {},
        ...filled.map((f) =>
          make("div", {}, make("dt", { textContent: f.question }), make("dd", { textContent: f.answer })),
        ),
      ),
    ],
  });
}

chrome.tabs.onActivated.addListener(() => void look());
chrome.tabs.onUpdated.addListener((id, change, changed) => {
  // A page that loads again holds nothing that was filled in.
  if (change.status === "loading" && id === unsaved?.tabId) unsaved = undefined;
  if (change.status === "complete" && changed.active) void look();
});
void look();
