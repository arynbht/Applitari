import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import type { Native } from "@/native/native";
import { useAct } from "@/ui/app-context";
import styles from "./sheet.module.css";

export interface Box {
  label: string;
  value: string;
  type?: "text" | "url" | "date" | "notes";
  max?: string;
  /** For one of a few. */
  options?: [value: string, label: string][];
}

interface Props {
  /** "What’s next for Larkspur Maps". */
  what: string;
  boxes: Box[];
  save: (native: Native, values: string[]) => Promise<unknown>;
  /** Drops the words that say it can be changed, where a link beside it needs the room. */
  quiet?: boolean;
  children: ReactNode;
}

/** A cell to read that turns into boxes to change it, right where it is. */
export function EditCell({ what, boxes, save, quiet = false, children }: Props) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const back = useRef(false);

  useEffect(() => {
    if (editing || !back.current) return;
    back.current = false;
    button.current?.focus();
  }, [editing]);

  if (editing) {
    return (
      <Boxes
        what={what}
        boxes={boxes}
        save={save}
        onDone={(refocus) => {
          back.current = refocus;
          setEditing(false);
        }}
      />
    );
  }
  return (
    <button
      ref={button}
      type="button"
      className={quiet ? `${styles.cell} ${styles.quietly}` : styles.cell}
      onClick={() => setEditing(true)}
    >
      {children ? <span>{children}</span> : null}
      <em>
        Change<span className="visually-hidden"> {what}</span>
      </em>
    </button>
  );
}

interface BoxesProps extends Pick<Props, "what" | "boxes" | "save"> {
  /** With whether the focus should go back to the cell. */
  onDone: (refocus: boolean) => void;
}

/** Enter keeps, Escape puts back, and leaving keeps too. What can't be kept stays open and says why. */
function Boxes({ what, boxes, save, onDone }: BoxesProps) {
  const { run, problem } = useAct();
  const [values, setValues] = useState(() => boxes.map((b) => b.value));
  const id = useId();
  const first = useRef<HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement>(null);
  const over = useRef(false);

  useEffect(() => {
    first.current?.focus();
    if (first.current instanceof HTMLInputElement) first.current.select();
  }, []);

  async function keep(refocus: boolean) {
    if (over.current) return;
    over.current = true;
    const same = values.every((v, i) => v === boxes[i]!.value);
    if (same || (await run((n) => save(n, values)))) onDone(refocus);
    else over.current = false;
  }

  function onKeyDown(event: KeyboardEvent) {
    // An Enter that picks a word from a keyboard's suggestions is not the person's Enter.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      over.current = true;
      onDone(true);
    } else if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void keep(true);
    }
  }

  function onBlur(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) void keep(false);
  }

  return (
    <div className={styles.editing} role="group" aria-label={what} onKeyDown={onKeyDown} onBlur={onBlur}>
      {boxes.map(({ label, type = "text", options, max }, i) => {
        const shared = {
          ref: i === 0 ? first : undefined,
          value: values[i],
          "aria-label": label,
          "aria-describedby": id,
          "aria-invalid": problem ? true : undefined,
          onChange: (e: { target: { value: string } }) =>
            setValues((all) => all.map((v, n) => (n === i ? e.target.value : v))),
        };
        if (options) {
          return (
            <select key={label} {...shared}>
              {options.map(([value, words]) => (
                <option key={value} value={value}>
                  {words}
                </option>
              ))}
            </select>
          );
        }
        if (type === "notes") return <textarea key={label} rows={3} {...shared} />;
        const web = type === "url";
        return (
          <input
            key={label}
            type={type === "date" ? "date" : "text"}
            inputMode={web ? "url" : undefined}
            autoComplete="off"
            autoCapitalize={web ? "none" : undefined}
            spellCheck={web ? false : undefined}
            placeholder={type === "date" ? undefined : label}
            max={max}
            {...shared}
          />
        );
      })}
      <small id={id} role={problem ? "alert" : undefined}>
        {problem ?? "Press Enter to keep it"}
      </small>
    </div>
  );
}
