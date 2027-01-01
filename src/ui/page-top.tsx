import { useEffect, useRef, type ReactNode } from "react";
import styles from "./page-top.module.css";
import { cameHere } from "./route";
import { TopBar, type Place } from "./top-bar";

interface Props {
  here: Place;
  /** A plain sentence with the page's main fact in it. */
  title: ReactNode;
  /** The part of the sentence that is good news. It is mint. */
  good?: ReactNode;
  /** One line under the headline. */
  more?: ReactNode;
  /** What sits between the navigation and the headline. */
  above?: ReactNode;
  /** What sits at the end of the headline's row, and under it on a phone. */
  beside?: ReactNode;
  children?: ReactNode;
}

/**
 * The blue field every page starts with: navigation, a headline, and what the page is about. The link
 * that led here is gone, so the keyboard and a screen reader start again at the headline.
 */
export function PageTop({ here, title, good, more, above, beside, children }: Props) {
  const headline = useRef<HTMLHeadingElement>(null);
  const shown = Boolean(title);
  useEffect(() => {
    if (shown && cameHere() && document.activeElement === document.body)
      headline.current?.focus({ preventScroll: true });
  }, [shown]);
  return (
    <div className="field">
      <TopBar here={here} />
      {above}
      <div className={styles.say}>
        <div>
          <h1 ref={headline} tabIndex={-1} className={styles.title}>
            <span>{title}</span> {good ? <span className={styles.good}>{good}</span> : null}
          </h1>
          {more ? <p className={styles.more}>{more}</p> : null}
        </div>
        {beside}
      </div>
      {children}
    </div>
  );
}
