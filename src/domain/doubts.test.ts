import { describe, expect, test } from "vitest";
import { doubtsOf, isAboutTheCompany, reason } from "./doubts";

const NOW = new Date("2026-12-09T15:00:00Z");
const job = (posting: string, more = {}) => ({
  company: "Larkspur",
  posting,
  firstPostedAt: null as string | null,
  returns: [] as string[],
  ...more,
});
const reasons = (posting: string, more = {}) => {
  const it = job(posting, more);
  return doubtsOf(it, NOW).map((doubt) => reason(doubt, it, NOW));
};

describe("a posting that asks me to pay", () => {
  test.each([
    ["You will need to pay $85 for a background check.", "Asks you to pay $85 for a background check"],
    ["Applicants must pay a $50 registration fee.", "Asks you to pay $50 for registration"],
    ["Please send $120 for your starter kit before your first day", "Asks you to pay $120 for a starter kit"],
    ["A training fee of $200 is required before you start.", "Asks you to pay $200 for training"],
    ["The background check fee is due before your interview.", "Asks you to pay for a background check"],
    ["Candidates must purchase their equipment.\nYou must buy your own equipment.", "Asks you to pay for equipment"],
    ["To secure your place, please pay $40 by bank card.", "Asks you to pay $40"],
    ["Then buy two $100 gift cards and send us the codes.", "Asks you to buy gift cards"],
    ["You must pay £44 for a DBS check before you start.", "Asks you to pay £44 for a DBS check"],
    ["Applicants must pay ₹2,500 for training.", "Asks you to pay ₹2,500 for training"],
    ["There is a small refundable deposit.", "Asks you to pay money"],
  ])("%s", (posting, said) => {
    expect(reasons(posting)).toEqual([said]);
  });

  test.each([
    "We will never ask you to pay for a background check.",
    "Larkspur doesn’t charge applicants. You will not have to pay $85 or any other fee.",
    "If anyone asks you to pay $85 for a background check, report it to us.",
    "Beware of scams. A fake recruiter may write to you. Pay $85 for a background check, they say.",
    "Watch for fraud. Then buy gift cards, they will tell you.",
    "We pay for your background check and your training.",
    "Offers depend on a background check.",
    "There is no application fee and no deposit. You must pass a background check.",
    "Pay $45 an hour, training included.",
    "Pay $120,000 to $150,000 for this training role.",
    "Pay: $25 to $30, paid training provided.",
    "You will pay attention to detail.",
    "You will pay suppliers and send invoices on time.",
    "You will build the page where an application fee is due.",
    "You will help customers pay a $50 deposit.",
    "Our product lets tenants pay a registration fee of $20 online.",
    "You will send training materials to new teams.",
    "Buy your own equipment and we reimburse you up to $1,000.",
    "You will pay out over $5M in training grants each year with your team.",
  ])("is not one that says: %s", (posting) => {
    expect(reasons(posting)).toEqual([]);
  });
});

describe("a posting that wants a private chat", () => {
  test.each([
    "Message our hiring manager on Telegram to continue.",
    "To apply, contact us via WhatsApp.",
    "Interviews are held over Google Hangouts.",
    "We will text you on Signal to arrange the next step.",
  ])("%s", (posting) => {
    expect(reasons(posting)).toEqual(["Wants to move to a private chat"]);
  });

  test.each([
    "We never contact people on WhatsApp.",
    "You will build integrations with WhatsApp and Telegram.",
    "Contact our customers via WhatsApp and keep them happy.",
    "Message us on Discord, where the project lives.",
    "Interviews are held by video.",
    "Our app has a messenger that shop staff use every day.",
    "A signal processing background helps. We talk through signal design with you.",
  ])("is not one that says: %s", (posting) => {
    expect(reasons(posting)).toEqual([]);
  });

  test("is not the maker of that chat", () => {
    expect(reasons("Message us on Telegram.", { company: "Telegram" })).toEqual([]);
  });
});

describe("a posting that asks for numbers before an interview", () => {
  test.each([
    ["Send your bank details with your application.", "Asks for bank details before an interview"],
    ["You must provide your social security number before the interview.", "Asks for ID numbers before an interview"],
    ["Send your sort code with your application.", "Asks for bank details before an interview"],
    ["Send your PAN card with your application.", "Asks for ID numbers before an interview"],
    ["Please email a copy of your driver's license to get started.", "Asks for ID numbers before an interview"],
  ])("%s", (posting, said) => {
    expect(reasons(posting)).toEqual([said]);
  });

  test.each([
    "After an offer, you will provide your social security number for payroll.",
    "Once hired, send your bank details to the finance team.",
    "You will need to provide your passport for the right to work check.",
    "You will help customers share your company's bank account details safely.",
    "Never send your bank details before an interview.",
    "Send your résumé and a short note with your application.",
    "You have worked with bank account data and passport scans.",
  ])("is not one that says: %s", (posting) => {
    expect(reasons(posting)).toEqual([]);
  });
});

describe("dates that don't add up", () => {
  test("say how long ago it was first posted, from sixty days", () => {
    expect(reasons("Run it.", { firstPostedAt: "2026-09-26T15:00:00Z" })).toEqual(["First posted 74 days ago"]);
    expect(reasons("Run it.", { firstPostedAt: "2026-10-11T15:00:00Z" })).toEqual([]);
    expect(reasons("Run it.")).toEqual([]);
  });

  test("say each day it was put up again", () => {
    const returns = ["2026-10-27T15:00:00Z", "2026-11-24T15:00:00Z"];
    expect(reasons("Run it.", { returns })).toEqual(["Put up again on October 27 and November 24"]);
  });
});

test("each reason keeps the posting's own words, and only money, chat and numbers are about the company", () => {
  const posting = "Join us!\n  Pay $85 for a background check.  \nMessage us on Telegram.";
  const found = doubtsOf(job(posting, { firstPostedAt: "2026-01-01T00:00:00Z" }), NOW);
  expect(found).toEqual([
    { kind: "pay", quote: "Pay $85 for a background check." },
    { kind: "chat", quote: "Message us on Telegram." },
    { kind: "old", quote: "" },
  ]);
  for (const { quote } of found) expect(posting).toContain(quote);
  expect(found.map(isAboutTheCompany)).toEqual([true, true, false]);
});

test("a huge posting written to slow it down is still read quickly", () => {
  const from = performance.now();
  doubtsOf(job("you must pay ".repeat(5000)), NOW);
  doubtsOf(job("please send your ".repeat(4000)), NOW);
  doubtsOf(job("to a ".repeat(12_000)), NOW);
  doubtsOf(job("pay $1. ".repeat(7000)), NOW);
  expect(performance.now() - from).toBeLessThan(1500);
});
