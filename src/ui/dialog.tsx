import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./button";
import styles from "./dialog.module.css";

const FIRST_FIELD = ["input:not([type=hidden])", "select", "textarea"]
  .map((field) => `${field}:not([disabled]):not([hidden] *)`)
  .join(", ");

/**
 * A window over the page. Focus stays inside it, and Escape closes it. It starts in the field or button
 * given `autoFocus`, else in its first field, also when that is there only a moment later. Render it only
 * while open.
 */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const started = useRef(false);
  const id = useId();
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || started.current) return;
    // React's own autoFocus runs while the window is still closed, so `Button` and the fields mark it too.
    const first =
      dialog.querySelector<HTMLElement>("[data-autofocus]") ?? dialog.querySelector<HTMLElement>(FIRST_FIELD);
    if (!first) return;
    started.current = true;
    // Someone who is already elsewhere in the window stays there.
    const now = document.activeElement;
    if (!dialog.contains(now) || now === dialog || now === close.current) first.focus();
  });
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={id}
      // React also tells this window when one opened from inside it closes.
      onClose={(event) => event.target === event.currentTarget && onClose()}
    >
      <header className={styles.head}>
        <h2 id={id}>{title}</h2>
        <Button ref={close} look="text" onClick={onClose}>
          Close
        </Button>
      </header>
      {children}
    </dialog>
  );
}
