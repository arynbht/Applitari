import { useState, type SyntheticEvent } from "react";
import { keepTyped, type Form, type Typed } from "@/data/start";
import { sentence, useApp } from "@/ui/app-context";

/** Keeps a part's form as it is typed, so that leaving halfway loses nothing. */
export function useTyped(form: Form) {
  const { native } = useApp();
  const [problem, setProblem] = useState<string | null>(null);
  const keep = (typed: Typed) => {
    keepTyped(native.db, form, typed).catch((error: unknown) => setProblem(sentence(error)));
  };
  const onChange = (event: SyntheticEvent<HTMLFormElement>) =>
    keep(Object.fromEntries(new FormData(event.currentTarget)) as Typed);
  return { keep, onChange, problem };
}
