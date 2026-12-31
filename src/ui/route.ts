import { useSyncExternalStore } from "react";

/** Where the person is, kept after the # so it works from a file and a web page alike. */
export interface Route {
  screen: string;
  id: string | null;
}

const read = () => window.location.hash;

function listen(changed: () => void) {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

export function parseRoute(hash: string): Route {
  const [screen = "", id] = hash.replace(/^#\/?/, "").split("/");
  return { screen: screen || "today", id: id ? decoded(id) : null };
}

/** An address typed by hand can hold a "%" that means nothing. */
function decoded(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export const linkTo = (screen: string, id?: string): string =>
  id === undefined ? `#/${screen}` : `#/${screen}/${encodeURIComponent(id)}`;

export const useRoute = (): Route => parseRoute(useSyncExternalStore(listen, read));
