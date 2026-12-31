import type { SyntheticEvent } from "react";

/** Stops the page from reloading, and reads what was typed into a form's named boxes. */
export function formText(event: SyntheticEvent<HTMLFormElement>): (name: string) => string {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  return (name) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
}
