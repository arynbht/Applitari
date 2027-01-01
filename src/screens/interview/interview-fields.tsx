import { HOW, type InterviewTime } from "@/domain/applied";
import { capital } from "@/domain/words";
import { SelectField, TextField } from "@/ui/field";
import styles from "./interview-fields.module.css";

/** The boxes for when an interview is. Read them with `readInterview`. */
export function InterviewFields({ time, hint }: { time?: InterviewTime; hint?: string }) {
  return (
    <div className={styles.fields}>
      <TextField label="Day of the interview" name="day" type="date" defaultValue={time?.day} hint={hint} />
      <TextField label="Time" name="at" type="time" defaultValue={time?.at ?? ""} hint="On your own clock." />
      <TextField
        label="Minutes"
        name="minutes"
        type="number"
        inputMode="numeric"
        min={5}
        max={600}
        defaultValue={time?.minutes ?? ""}
      />
      <SelectField label="How" name="how" defaultValue={time?.how ?? ""}>
        <option value="">Not said yet</option>
        {HOW.map((how) => (
          <option key={how} value={how}>
            {capital(how)}
          </option>
        ))}
      </SelectField>
      <TextField label="With whom" name="withWhom" defaultValue={time?.withWhom} />
      <TextField label="Place or phone" name="place" defaultValue={time?.place} />
      <TextField label="Link to join" name="link" inputMode="url" defaultValue={time?.link} />
    </div>
  );
}

export function readInterview(said: (name: string) => string): InterviewTime {
  const how = said("how");
  return {
    day: said("day"),
    at: said("at") || null,
    minutes: said("minutes") ? Number(said("minutes")) : null,
    how: HOW.find((known) => known === how) ?? "",
    withWhom: said("withWhom"),
    place: said("place"),
    link: said("link"),
  };
}
