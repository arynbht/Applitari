import { useId } from "react";
import { isUnsure, questionKey } from "@/domain/questions";
import styles from "./field.module.css";

/**
 * For a question Applitari can't read, the person's word that it asks nothing private: a form's
 * `sure` box, "on" when ticked. A changed question is asked about afresh. `company` is whose form asks it.
 */
export function SureQuestion({ question, company }: { question: string; company?: string }) {
  const id = useId();
  if (!questionKey(question) || !isUnsure(question, company)) return null;
  return (
    <div className={styles.sure}>
      <label>
        <input key={question} type="checkbox" name="sure" aria-describedby={id} />
        It asks nothing private
      </label>
      <small id={id}>
        Applitari doesn’t know every word of this question. Private means race, gender, health, religion, age, family, a
        criminal record and the like.
      </small>
    </div>
  );
}
