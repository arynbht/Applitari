// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { approve, markFilled, markSent } from "@/data/applications";
import { insert, update } from "@/data/db";
import { retireFact } from "@/data/facts";
import { jobById } from "@/data/jobs";
import { fillSample } from "@/sample/fill";
import { AppContext } from "@/ui/app-context";
import { JobPage } from "./job-page";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

let native: FakeNative;
let broughtIntoView: Element[];
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  broughtIntoView = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    broughtIntoView.push(this);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function InApp({ id }: { id: string }) {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  return (
    <AppContext value={{ native, version, changed }}>
      <JobPage id={id} />
    </AppContext>
  );
}

const show = (id = "palmetto") => {
  render(<InApp id={id} />);
  return userEvent.setup();
};

const SLOW = "Find out why something is slow";
const SLOW_QUOTE = "You can find why a page is slow";

const rows = async () => within(await screen.findByRole("list", { name: "What they ask" })).getAllByRole("listitem");
const rowOf = async (ask: string) => (await rows()).find((row) => row.textContent.includes(ask))!;
const askButton = async (ask: string) => within(await rowOf(ask)).getByRole("button", { name: ask });
const posting = () => within(screen.getByRole("region", { name: "The posting" }));
const quote = (words: string) => posting().getByRole("button", { name: words });
const pressed = (element: HTMLElement) => element.getAttribute("aria-pressed") === "true";
const fieldText = () => screen.getByRole("heading", { level: 1 }).parentElement!.textContent;

describe("what they ask, beside the posting", () => {
  test("shows each ask with how it stands and what answers it", async () => {
    show();
    expect(await rows()).toHaveLength(5);
    const slow = await rowOf(SLOW);
    expect(slow.textContent).toContain("Your word");
    expect(slow.textContent).toContain("sailing timetable");
    expect((await rowOf("GraphQL")).textContent).toContain("Nothing to show yet.");
    expect((await rowOf("GraphQL")).textContent).toContain("Not yet");
    expect((await rowOf("Fast pages")).textContent).toContain("Proven");
  });

  test("shows the whole posting with each quote marked", async () => {
    show();
    await rows();
    const job = (await jobById(native.db, "palmetto"))!;
    const region = screen.getByRole("region", { name: "The posting" });
    expect(region.textContent).toContain(job.posting);
    expect(posting().getAllByRole("button")).toHaveLength(5);
  });

  test("shows a posting's HTML as words, never as part of the page", async () => {
    const words = '<img src="x" onerror="alert(1)"> We ask for Go.';
    await native.db.batch([
      insert("jobs", { id: "odd", company: "Quillon", title: "Engineer", posting: words, found_at: "z" }),
    ]);
    show("odd");
    const region = await screen.findByRole("region", { name: "The posting" });
    expect(region.textContent).toContain(words);
    expect(region.querySelector("img")).toBeNull();
  });

  test("brings an ask's quote into view and marks it stronger when I choose the ask", async () => {
    const user = show();
    await user.click(await askButton(SLOW));
    expect(pressed(quote(SLOW_QUOTE))).toBe(true);
    expect(pressed(await askButton(SLOW))).toBe(true);
    expect(broughtIntoView).toEqual([quote(SLOW_QUOTE)]);
    expect(posting().getAllByRole("button").filter(pressed)).toHaveLength(1);
  });

  test("brings the ask into view and marks it when I choose its quote, by mouse or keyboard", async () => {
    const user = show();
    await rows();
    await user.click(quote(SLOW_QUOTE));
    expect(pressed(await askButton(SLOW))).toBe(true);
    expect(broughtIntoView).toEqual([await rowOf(SLOW)]);

    quote("Our apps talk to a GraphQL API").focus();
    await user.keyboard("{Enter}");
    expect(pressed(await askButton("GraphQL"))).toBe(true);
    expect(pressed(await askButton(SLOW))).toBe(false);
  });

  test("goes through both asks when one quote holds two", async () => {
    await native.db.batch([
      insert("asks", { id: "two", job_id: "palmetto", position: 6, text: "Read a profiler", quote: SLOW_QUOTE }),
    ]);
    const user = show();
    await rows();
    await user.click(quote(SLOW_QUOTE));
    expect(pressed(await askButton(SLOW))).toBe(true);
    await user.click(quote(SLOW_QUOTE));
    expect(pressed(await askButton("Read a profiler"))).toBe(true);
    expect(pressed(await askButton(SLOW))).toBe(false);
  });

  test("says when nobody has read the posting yet", async () => {
    await native.db.batch([
      insert("jobs", {
        id: "new",
        company: "Quillon",
        title: "Engineer",
        posting: "You run it. You know Go.",
        found_at: "z",
      }),
    ]);
    show("new");
    expect(await screen.findByText(/hasn’t been read yet/)).toBeTruthy();
    expect(fieldText()).toContain("Not read yet.");
    expect(screen.queryByRole("list", { name: "What they ask" })).toBeNull();
    const asked = (text: string, quote: string) => ({ text, quote, skill: "", must: true, factId: null });
    native.answers = [{ asks: [asked("Running it", "You run it."), asked("Go", "You know Go.")] }];
    await userEvent.click(screen.getByRole("button", { name: "Read it" }));
    expect(await screen.findByRole("list", { name: "What they ask" })).toBeTruthy();
  });
});

describe("using another fact", () => {
  async function openFor(ask: string) {
    const user = show();
    await user.click(within(await rowOf(ask)).getByRole("button", { name: "Use another fact" }));
    const dialog = within(screen.getByRole("dialog"));
    await dialog.findByRole("button", { name: /sailing timetable/ });
    return { user, dialog };
  }

  const factFor = async (ask: string) =>
    (await jobById(native.db, "palmetto"))!.asks.find((a) => a.text === ask)!.factId;

  test("lists my facts and none of them", async () => {
    const { dialog } = await openFor("GraphQL");
    const [{ facts }] = (await native.db.all<{ facts: number }>(
      "select count(*) as facts from facts where retired_at is null",
    )) as [{ facts: number }];
    expect(dialog.getAllByRole("button", { name: /.{20}/ })).toHaveLength(facts);
    expect(dialog.getByRole("button", { name: "None of these" })).toBeTruthy();
  });

  test("saves the fact I choose, and closes", async () => {
    const { user, dialog } = await openFor("GraphQL");
    await user.click(dialog.getByRole("button", { name: /sailing timetable/ }));
    await waitFor(async () => expect((await rowOf("GraphQL")).textContent).toContain("sailing timetable"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await factFor("GraphQL")).toBe("timetable");
  });

  test("leaves the ask unanswered when I choose none of them", async () => {
    const { user, dialog } = await openFor(SLOW);
    expect(dialog.getByRole("button", { name: /sailing timetable/ }).getAttribute("aria-current")).toBe("true");
    await user.click(dialog.getByRole("button", { name: "None of these" }));
    await waitFor(async () => expect((await rowOf(SLOW)).textContent).toContain("Nothing to show yet."));
    expect(await factFor(SLOW)).toBeNull();
  });

  test("says why a fact can't be used, and stays open", async () => {
    const { user, dialog } = await openFor("GraphQL");
    await retireFact(native, "timetable");
    await user.click(dialog.getByRole("button", { name: /sailing timetable/ }));
    expect((await screen.findByRole("alert")).textContent).toBe("That fact isn’t in your proof any more.");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(await factFor("GraphQL")).toBeNull();
  });
});

describe("the job itself", () => {
  test("links to the résumé, says the job's state and opens the posting", async () => {
    const user = show();
    await rows();
    expect(screen.getByRole("link", { name: "See the résumé" }).getAttribute("href")).toBe("#/resume/palmetto");
    expect(fieldText()).toContain("Ready for you.");
    await user.click(screen.getByRole("button", { name: "Open the posting" }));
    expect(native.opened).toEqual(["https://jobs.example/palmetto"]);
  });

  test("offers no posting to open when there is no link", async () => {
    await native.db.batch([update("jobs", { url: "" }, { id: "palmetto" })]);
    show();
    await rows();
    expect(screen.queryByRole("button", { name: "Open the posting" })).toBeNull();
  });

  test("skips the job, and brings it back", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Skip this job" }));
    const back = await screen.findByRole("button", { name: "Bring it back" });
    expect(fieldText()).toContain("You skipped this job.");
    expect((await jobById(native.db, "palmetto"))!.skipped).toBeTruthy();

    await user.click(back);
    expect(await screen.findByRole("button", { name: "Skip this job" })).toBeTruthy();
    expect(fieldText()).toContain("Ready for you.");
    expect((await jobById(native.db, "palmetto"))!.skipped).toBeFalsy();
  });

  test("says plainly when its pay can't be compared with my least pay", async () => {
    await native.db.batch([
      update("searches", { min_pay: 90000 }, { id: "first" }),
      update("jobs", { pay_currency: "EUR", pay_min: 50000, pay_max: 60000 }, { id: "palmetto" }),
    ]);
    show();
    await rows();
    expect(fieldText()).toContain("€50k to €60k");
    expect(fieldText()).toContain("Your least pay is in USD and theirs is in EUR, so they weren’t compared.");
  });

  test("says when the posting has closed", async () => {
    await native.db.batch([update("jobs", { closed_at: "now" }, { id: "palmetto" })]);
    show();
    await rows();
    expect(fieldText()).toContain("This posting has closed.");
  });
});

describe("a job I said yes to", () => {
  const application = async () =>
    (
      await native.db.all<{ state: string; approvedAt: string | null; sentAt: string | null }>(
        "select state, approved_at as approvedAt, sent_at as sentAt from applications where job_id = 'palmetto'",
      )
    )[0]!;
  const button = (name: string) => screen.queryByRole("button", { name });

  describe.each([
    ["approved", "open", "You approved it."],
    ["approved", "closed", "This posting has closed. You approved it."],
    ["filled", "open", "Their form is filled in."],
    ["filled", "closed", "This posting has closed. Their form is filled in."],
  ])("%s, with the posting %s", (state, posting, said) => {
    beforeEach(async () => {
      await approve(native, "palmetto");
      if (state === "filled") await markFilled(native, "palmetto");
      if (posting === "closed") await native.db.batch([update("jobs", { closed_at: "now" }, { id: "palmetto" })]);
    });

    test("lets me take the yes back", async () => {
      const user = show();
      await rows();
      expect(fieldText()).toContain(said);
      await user.click(screen.getByRole("button", { name: "Take it back" }));
      await waitFor(() => expect(button("Take it back")).toBeNull());
      expect(button("I sent it")).toBeNull();
      expect(await application()).toMatchObject({ state: "ready", approvedAt: null });
    });

    test("lets me say I sent it", async () => {
      const user = show();
      await user.click(await screen.findByRole("button", { name: "I sent it" }));
      await waitFor(() => expect(button("I sent it")).toBeNull());
      expect(button("Take it back")).toBeNull();
      expect(await application()).toMatchObject({ state: "sent", sentAt: native.now().toISOString() });
    });
  });

  test.each([
    ["sent", "You sent it."],
    ["heard", "They wrote back."],
    ["interview", "You have an interview."],
    ["offer", "They made an offer."],
    ["rejected", "They turned it down."],
  ])("once %s, still says so after the posting closes", async (state, said) => {
    await approve(native, "palmetto");
    await markSent(native, "palmetto");
    await native.db.batch([
      update("applications", { state }, { job_id: "palmetto" }),
      update("jobs", { closed_at: "now" }, { id: "palmetto" }),
    ]);
    show();
    await rows();
    expect(fieldText()).toContain(`This posting has closed. ${said}`);
  });

  test("has neither button before my yes", async () => {
    show();
    await rows();
    expect(button("Take it back")).toBeNull();
    expect(button("I sent it")).toBeNull();
  });
});

test("says the morning gave up on a posting, and lets me try again", async () => {
  await native.db.batch([
    insert("jobs", { id: "new", company: "Quillon", title: "Rigger", posting: "Ropes and knots.", found_at: "now" }),
    insert("settings", { key: "failed_reads", value: '{"new":["2026-12-07","2026-12-08"]}' }),
  ]);
  native.answers = [
    { asks: ["Ropes", "knots"].map((word) => ({ text: word, quote: word, skill: "", must: true, factId: null })) },
  ];
  const user = show("new");
  expect(await screen.findByText(/couldn’t read this posting on two mornings/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await rows()).toHaveLength(2);
});
