import { useEffect } from "react";
import { linkTo } from "./route";
import styles from "./top-bar.module.css";

const PLACES = [
  { screen: "today", label: "Today" },
  { screen: "jobs", label: "Jobs" },
  { screen: "applied", label: "Applied" },
  { screen: "learn", label: "Learn" },
  { screen: "proof", label: "My proof", short: "Proof" },
] as const;

export type Place = (typeof PLACES)[number]["screen"] | "settings";

export function TopBar({ here }: { here: Place }) {
  const name = PLACES.find(({ screen }) => screen === here)?.label ?? "Settings";
  useEffect(() => {
    document.title = `${name}, Applitari`;
  }, [name]);
  return (
    <header className={styles.bar}>
      <b className={styles.brand}>Applitari</b>
      <nav aria-label="Main" className={styles.nav}>
        {PLACES.map(({ screen, label, ...place }) => (
          <a
            key={screen}
            href={linkTo(screen)}
            aria-label={"short" in place ? label : undefined}
            aria-current={screen === here ? "page" : undefined}
          >
            {"short" in place ? (
              <>
                <span className={styles.wide}>{label}</span>
                <span className={styles.narrow}>{place.short}</span>
              </>
            ) : (
              label
            )}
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
