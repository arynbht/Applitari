import { linkTo } from "./route";
import styles from "./top-bar.module.css";

const PLACES = [
  { screen: "today", label: "Today" },
  { screen: "jobs", label: "Jobs" },
  { screen: "learn", label: "Learn" },
  { screen: "proof", label: "My proof" },
] as const;

export type Place = (typeof PLACES)[number]["screen"] | "settings";

export function TopBar({ here }: { here: Place }) {
  return (
    <header className={styles.bar}>
      <b className={styles.brand}>Vocatari</b>
      <nav aria-label="Main" className={styles.nav}>
        {PLACES.map(({ screen, label }) => (
          <a key={screen} href={linkTo(screen)} aria-current={screen === here ? "page" : undefined}>
            {label}
          </a>
        ))}
        <a
          href={linkTo("settings")}
          className={styles.settings}
          aria-current={here === "settings" ? "page" : undefined}
        >
          Settings
        </a>
      </nav>
    </header>
  );
}
