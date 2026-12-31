import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Native } from "@/native/native";

export interface App {
  native: Native;
  /** Goes up with every change, so each screen reads again. */
  version: number;
  changed: () => void;
}

export const AppContext = createContext<App | null>(null);

export function useApp(): App {
  const app = useContext(AppContext);
  if (!app) throw new Error("This part needs to sit inside <AppContext>.");
  return app;
}

export const sentence = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Nothing was changed.";

/**
 * What a screen shows, read again after every change. Keep `load` outside the component, or wrap
 * it in useCallback, so it only runs again when what it reads is different.
 */
export function useLoad<T>(load: (native: Native) => Promise<T>): { data: T | undefined; problem: string | null } {
  const { native, version } = useApp();
  const [state, setState] = useState<{ data: T | undefined; problem: string | null }>({
    data: undefined,
    problem: null,
  });
  useEffect(() => {
    let current = true;
    load(native).then(
      (data) => current && setState({ data, problem: null }),
      (error: unknown) => current && setState((old) => ({ data: old.data, problem: sentence(error) })),
    );
    return () => {
      current = false;
    };
  }, [native, version, load]);
  return state;
}

/** Runs a change, one at a time, then shows the new facts. `run` says whether it worked. */
export function useAct() {
  const { native, changed } = useApp();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = useCallback(
    async (work: (native: Native) => Promise<unknown>): Promise<boolean> => {
      setBusy(true);
      setProblem(null);
      try {
        await work(native);
        return true;
      } catch (error) {
        setProblem(sentence(error));
        return false;
      } finally {
        setBusy(false);
        changed();
      }
    },
    [native, changed],
  );
  const forget = useCallback(() => setProblem(null), []);
  return { run, busy, problem, forget };
}
