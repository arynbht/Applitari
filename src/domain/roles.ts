import { says } from "./rules";
import type { Search } from "./posting";

/** The same for one role written two ways, such as "Support Engineers" and "Engineer, support". */
export const roleKey = (name: string): string =>
  name
    .toLowerCase()
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter(Boolean)
    .map((word) => word.replace(/(?<=\p{L}{3})s$/u, ""))
    .sort()
    .join(" ");

/** Whether one of the searches already looks for jobs called this. One for any title names none. */
export const isSearchedFor = (name: string, searches: Pick<Search, "titles">[]): boolean =>
  searches.some(({ titles }) => titles.some((title) => title.trim() && says(name, title)));
