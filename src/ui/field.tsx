import { useId, type ComponentProps, type ReactNode } from "react";
import styles from "./field.module.css";

interface Words {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

function Around({ id, label, hint, error, children }: Words & { id: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint || error ? (
        <small id={`${id}-more`} className={error ? styles.error : undefined}>
          {error ?? hint}
        </small>
      ) : null}
    </div>
  );
}

const marked = (id: string, { hint, error }: Omit<Words, "label">, { autoFocus }: { autoFocus?: boolean }) => ({
  id,
  "data-autofocus": autoFocus || undefined,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": hint || error ? `${id}-more` : undefined,
});

/** A labelled text box. The hint and the error are read out with it. */
export function TextField({ label, hint, error, ...input }: Words & ComponentProps<"input">) {
  const id = useId();
  return (
    <Around id={id} label={label} hint={hint} error={error}>
      <input {...marked(id, { hint, error }, input)} {...input} />
    </Around>
  );
}

/** The same, for more than a line of text. */
export function TextArea({ label, hint, error, ...area }: Words & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <Around id={id} label={label} hint={hint} error={error}>
      <textarea {...marked(id, { hint, error }, area)} {...area} />
    </Around>
  );
}

/** A labelled list to pick one from. */
export function SelectField({ label, hint, error, ...select }: Words & ComponentProps<"select">) {
  const id = useId();
  return (
    <Around id={id} label={label} hint={hint} error={error}>
      <select {...marked(id, { hint, error }, select)} {...select} />
    </Around>
  );
}
