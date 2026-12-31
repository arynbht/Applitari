/** The public lists the app looks at. `native.readList` reaches each by this name. */
export type ListKind = "himalayas";

interface PublicList {
  name: string;
  /** Where the credit leads when there is no one job to link to. */
  home: string;
  what: string;
}

export const LISTS: Record<ListKind, PublicList> = {
  himalayas: { name: "Himalayas", home: "https://himalayas.app", what: "A public list of remote jobs" },
};

export const isList = (name: string | null): name is ListKind => name !== null && Object.hasOwn(LISTS, name);

/** Where a job was found, in words: a list by its name, which is also the credit it asks for. */
export function foundOn({ publicList, listed }: { publicList: string | null; listed: number }): string {
  if (isList(publicList)) return `On ${LISTS[publicList].name}`;
  return listed ? "On their own page" : "You pasted it";
}
