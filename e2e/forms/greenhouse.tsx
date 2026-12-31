import { useState } from "react";
import { File, mount, Text, type Field } from "./parts";

/** A box that opens a list of answers as you type, the way react-select does. */
function List({ id, ask, values, set, options }: Field & { options: string[] }) {
  const [typed, type] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <div>
      <span id={`${id}-label`}>{ask}</span>
      <input
        role="combobox"
        aria-labelledby={`${id}-label`}
        aria-required
        aria-expanded={open}
        aria-controls={`${id}-list`}
        value={open ? typed : (values[id] ?? "")}
        onMouseDown={() => setOpen(true)}
        onChange={(e) => {
          type(e.target.value);
          setOpen(true);
        }}
      />
      {open && (
        <div role="listbox" id={`${id}-list`}>
          {options
            .filter((o) => o.toLowerCase().includes(typed.toLowerCase()))
            .map((option) => (
              <div
                key={option}
                role="option"
                aria-selected={values[id] === option}
                onClick={() => {
                  set(id, option);
                  setOpen(false);
                }}
              >
                {option}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

mount("Backend engineer at Tidewell Energy", (all) => (
  <>
    <Text id="first" ask="First Name *" required {...all} />
    <Text id="last" ask="Last Name *" required {...all} />
    <Text id="email" ask="Email *" required {...all} />
    <Text id="phone" ask="Phone" {...all} />
    <File id="resume" ask="Resume/CV *" {...all} />
    <Text id="website" ask="Website" {...all} />
    <List
      id="authorized"
      ask="Are you legally authorized to work in the United States? *"
      options={["Yes", "No"]}
      {...all}
    />
    <List id="shift" ask="Can you be on call one week in eight? *" options={["Yes", "No"]} {...all} />
    <Text id="veteran" ask="Veteran status" {...all} />
  </>
));
