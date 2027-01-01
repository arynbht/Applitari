/** Windows hands a program an address of about two thousand characters at most. */
const LONGEST = 1900;
const ADDRESS = /[^\s@,;:<>()"?&]+@[^\s@,;:<>()"?&]+\.[^\s@,;:<>()"?&]+/;

/** The first mail address in some words, or nothing. */
export const addressIn = (words: string): string => (ADDRESS.exec(words)?.[0] ?? "").replace(/\.$/, "");

/** A link that opens a letter, ready to send, in the person's own mail program. */
export function mailLink({ to, subject, text }: { to: string; subject: string; text: string }): string {
  const address = to.trim();
  if (address && addressIn(address) !== address)
    throw new Error("That isn’t a mail address. Check it, or leave it out.");
  const lines = encodeURIComponent(text.replace(/\r?\n/g, "\r\n"));
  const link = `mailto:${encodeURIComponent(address).replace("%40", "@")}?subject=${encodeURIComponent(subject)}&body=${lines}`;
  if (link.length > LONGEST)
    throw new Error("That is too long to hand to your mail program. Copy it and paste it there.");
  return link;
}
