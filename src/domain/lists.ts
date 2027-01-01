import { dayInWords, localDay } from "./dates";

/** The public lists the app looks at. `native.readList` reaches each by this name. */
export type ListKind = "himalayas" | "usajobs" | "platsbanken";

interface PublicList {
  name: string;
  /** Where the credit leads when there is no one job to link to. */
  home: string;
  what: string;
  /** It answers only to a key the person asked it for. */
  needsKey?: boolean;
  /** The one country it has jobs in, by its two-letter code. People elsewhere aren't asked for. */
  onlyIn?: string;
  /** It asks to have the day its answer came said beside its name. */
  dated?: boolean;
}

export const LISTS: Record<ListKind, PublicList> = {
  himalayas: { name: "Himalayas", home: "https://himalayas.app", what: "A public list of remote jobs" },
  usajobs: {
    name: "USAJOBS",
    home: "https://www.usajobs.gov",
    what: "The US government’s list of its own jobs",
    needsKey: true,
    dated: true,
  },
  platsbanken: {
    name: "Platsbanken",
    home: "https://arbetsformedlingen.se/platsbanken",
    what: "Sweden’s public employment service, with its ads as they are written",
    onlyIn: "SE",
  },
};

export const isList = (name: string | null): name is ListKind => name !== null && Object.hasOwn(LISTS, name);

/** What a list was asked, for a title with remote jobs alone. */
export const remoteOnly = (title: string): string => `remote ${title}`;

interface Found {
  publicList: string | null;
  listed: number;
  /** When a list last named it. */
  seenAt: string | null;
}

/** Where a job was found, in words: a list by its name, which is also the credit it asks for. */
export function foundOn({ publicList, listed, seenAt }: Found, now: Date): string {
  if (isList(publicList)) {
    const { name, dated } = LISTS[publicList];
    return dated && seenAt ? `On ${name}, as of ${dayInWords(localDay(new Date(seenAt)), now)}` : `On ${name}`;
  }
  return listed ? "On their own page" : "You pasted it";
}
