import { useImperativeHandle, useLayoutEffect, useRef, type ComponentProps } from "react";
import styles from "./button.module.css";

type Look = "main" | "second" | "text";

/**
 * A browser takes the keyboard off a button that is switched off while its work is done. This gives it
 * back once the button works again, unless the person went somewhere else meanwhile.
 */
function useKeptFocus(off = false) {
  const own = useRef<HTMLButtonElement>(null);
  const was = useRef(false);
  useLayoutEffect(() => {
    const now = document.activeElement;
    if (off) was.current ||= now === own.current;
    else if (was.current) {
      was.current = false;
      if (now === document.body) own.current?.focus({ preventScroll: true });
    }
  }, [off]);
  return own;
}

/** `main` once per view. `second` for the other choices. `text` inside a sentence or a row. */
export function Button({
  look = "second",
  className = "",
  type = "button",
  ref,
  ...props
}: ComponentProps<"button"> & { look?: Look }) {
  const own = useKeptFocus(props.disabled);
  useImperativeHandle(ref, () => own.current!, [own]);
  return (
    <button
      ref={own}
      type={type}
      className={`${styles.button} ${styles[look]} ${className}`}
      data-autofocus={props.autoFocus || undefined}
      {...props}
    />
  );
}
