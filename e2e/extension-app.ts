// A stand-in for the app, as the extension meets it: its door, and what it says about an approved job.
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { expect } from "@playwright/test";

export const KEY = "a-key-for-testing";
export const PDF = Buffer.from("%PDF-1.4\nA made-up résumé for a test.\n%%EOF");

export type Question = {
  type: string;
  url?: string;
  jobId?: string;
  question?: string;
  answer?: string;
  sure?: boolean;
};
export type Reply = Record<string, unknown>;

const PERSON = {
  name: "Ines Calder",
  email: "ines.calder@example.com",
  phone: "555 0142",
  place: "Portland, Maine",
  links: [{ label: "Website", url: "https://ines-calder.example" }],
};

export const approvedJob = (answers: Record<string, string>): Reply => ({
  state: "approved",
  jobId: "tidewell",
  company: "Tidewell Energy",
  title: "Backend engineer",
  person: PERSON,
  answers,
  file: { name: "Ines Calder, Tidewell Energy.pdf", data: PDF.toString("base64") },
  letter: { text: "Hello, this is my letter.", file: { name: "Letter.pdf", data: PDF.toString("base64") } },
});

export async function openDoor(respond: (question: Question) => Reply | Promise<Reply>): Promise<Server> {
  const door = createServer((request, response) => {
    let body = "";
    request.on("data", (piece) => (body += piece));
    const answer = async () => {
      const from = request.headers.origin ?? "";
      if (request.headers["x-applitari-key"] !== KEY || !from.startsWith("chrome-extension://"))
        return response.writeHead(403).end();
      response.end(JSON.stringify(await respond(JSON.parse(body) as Question)));
    };
    request.on("end", () => void answer());
  });
  // The extension knows one port, which the app or another checkout's tests may hold for a while.
  await expect(async () => {
    door.listen(47_615, "127.0.0.1");
    await once(door, "listening");
  }).toPass({ timeout: 60_000 });
  return door;
}
