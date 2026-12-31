import { linkTo } from "@/ui/route";
import styles from "./top.module.css";

const VIEWS = [
  ["applied", "Replies"],
  ["sheet", "Sheet"],
] as const;

/** The two ways to see what was sent. */
export function Views({ on }: { on: (typeof VIEWS)[number][0] }) {
  return (
    <nav className={styles.views} aria-label="Show as">
      {VIEWS.map(([screen, label]) => (
        <a key={screen} href={linkTo(screen)} aria-current={screen === on ? "page" : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}

interface FiltersProps<T extends string> {
  /** Each with how many it would show. */
  options: [T, number][];
  chosen: T;
  choose: (option: T) => void;
}

export function Filters<T extends string>({ options, chosen, choose }: FiltersProps<T>) {
  return (
    <div className={styles.filters} role="group" aria-label="Show">
      {options.map(([label, n]) => (
        <button key={label} type="button" aria-pressed={label === chosen} onClick={() => choose(label)}>
          {label} {n}
        </button>
      ))}
    </div>
  );
}
