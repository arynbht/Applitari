import { useSyncExternalStore } from "react";

/** The same width the styles call a phone. */
const PHONE = "(max-width: 760px)";

function listen(changed: () => void) {
  const width = window.matchMedia(PHONE);
  width.addEventListener("change", changed);
  return () => width.removeEventListener("change", changed);
}

/** Whether the page is as narrow as a phone, for what is laid out differently there, not just restyled. */
export const useNarrow = (): boolean => useSyncExternalStore(listen, () => window.matchMedia(PHONE).matches);
