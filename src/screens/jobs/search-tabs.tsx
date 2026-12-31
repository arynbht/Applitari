import { useRef, type KeyboardEvent } from "react";
import type { Search } from "@/domain/posting";
import { whereAndPay } from "@/domain/searches";
import styles from "./search-tabs.module.css";

/** Stands for every search at once. No search has an empty id. */
export const ALL = "";

interface Props {
  searches: (Search & { fresh: number })[];
  /** How many are new in all, or nothing before the first look. */
  fresh: number | null;
  chosen: string;
  choose: (id: string) => void;
  onAdd: () => void;
}

const howMany = (fresh: number) => (fresh === 0 ? "none new" : `${fresh} new`);

/** One tab for each search, with what is new in it, and a way to add another. */
export function SearchTabs({ searches, fresh, chosen, choose, onAdd }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const tabs = [
    {
      id: ALL,
      name: "All searches",
      under: fresh === null ? "No look yet" : fresh === 0 ? "None new" : `${fresh} new`,
    },
    ...searches.map((search) => ({
      id: search.id,
      name: fresh === null ? search.name : `${search.name}, ${howMany(search.fresh)}`,
      under: whereAndPay(search),
    })),
  ];
  const move = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const at = tabs.findIndex((tab) => tab.id === chosen);
    const to = (at + step + tabs.length) % tabs.length;
    choose(tabs[to]!.id);
    row.current?.querySelectorAll("button")[to]?.focus();
  };
  return (
    <div className={styles.tabs}>
      <div role="tablist" aria-label="Your searches" ref={row} onKeyDown={move}>
        {tabs.map(({ id, name, under }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`search-${id}`}
            aria-selected={id === chosen}
            aria-controls="found"
            tabIndex={id === chosen ? 0 : -1}
            title={`${name}. ${under}`}
            onClick={() => choose(id)}
          >
            <b>{name}</b>
            <span>{under}</span>
          </button>
        ))}
      </div>
      <button type="button" className={styles.add} onClick={onAdd}>
        <b>Add a search</b>
        <span>Or paste one job</span>
      </button>
    </div>
  );
}
