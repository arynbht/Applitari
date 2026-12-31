// Stand-ins shaped like the forms three hiring systems use. They are not copies of the real sites.
import { useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

declare global {
  interface Window {
    /** What the page itself was holding when its own Submit button was pressed. */
    sent?: Record<string, string>;
  }
}

export type Values = Record<string, string>;
export type Field = { id: string; ask: string; values: Values; set: (id: string, value: string) => void };

export function Text({ id, ask, values, set, required }: Field & { required?: boolean }) {
  return (
    <p>
      <label htmlFor={id}>{ask}</label>
      <input id={id} required={required} value={values[id] ?? ""} onChange={(e) => set(id, e.target.value)} />
    </p>
  );
}

export function File({ id, ask, set }: Field) {
  return (
    <p>
      <label htmlFor={id}>{ask}</label>
      <input
        id={id}
        type="file"
        required
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) set(id, `${file.name}, ${file.size} bytes`);
        }}
      />
    </p>
  );
}

export function mount(title: string, fields: (all: Omit<Field, "id" | "ask">) => ReactNode) {
  function Form() {
    const [values, change] = useState<Values>({});
    const set = (id: string, value: string) => change((old) => ({ ...old, [id]: value }));
    const send = (event: FormEvent) => {
      event.preventDefault();
      window.sent = values;
      document.body.textContent = "Thank you. We have your application.";
    };
    return (
      <form onSubmit={send}>
        <h1>{title}</h1>
        {fields({ values, set })}
        <button type="submit">Submit application</button>
      </form>
    );
  }
  const root = document.createElement("main");
  document.body.append(root);
  createRoot(root).render(<Form />);
}
