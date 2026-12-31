import { File, mount, Text, type Field } from "./parts";

function YesNo({ id, ask, values, set }: Field) {
  return (
    <div>
      <label htmlFor={id}>{ask}</label>
      <div>
        {["Yes", "No"].map((answer) => (
          <button key={answer} type="button" aria-pressed={values[id] === answer} onClick={() => set(id, answer)}>
            {answer}
          </button>
        ))}
      </div>
    </div>
  );
}

mount("Data engineer at Orchard Pay", (all) => (
  <>
    <Text id="name" ask="Name *" required {...all} />
    <Text id="email" ask="Email *" required {...all} />
    <File id="resume" ask="Resume *" {...all} />
    <YesNo id="authorized" ask="Are you legally authorized to work in the United States?" {...all} />
    <fieldset>
      <legend>Will you now or in the future need visa sponsorship?</legend>
      {["Yes", "No"].map((answer) => (
        <label key={answer}>
          <input
            type="radio"
            name="visa"
            required
            checked={all.values.visa === answer}
            onChange={() => all.set("visa", answer)}
          />
          {answer}
        </label>
      ))}
    </fieldset>
    <Text id="gender" ask="Gender" {...all} />
  </>
));
