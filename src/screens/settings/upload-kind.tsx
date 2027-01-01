import { saveUploadKind, uploadKind } from "@/data/settings";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { SelectField } from "@/ui/field";
import { Problem } from "@/ui/notice";

const load = ({ db }: Native) => uploadKind(db);

/** What the extension uploads where a form asks for a résumé or a cover letter. */
export function UploadKind() {
  const { data: kind, problem } = useLoad(load);
  const act = useAct();
  return (
    <>
      {kind ? (
        <SelectField
          label="What it uploads"
          value={kind}
          onChange={(e) => void act.run(({ db }) => saveUploadKind(db, e.target.value === "docx" ? "docx" : "pdf"))}
          disabled={act.busy}
          hint="For your résumé and your cover letter. Some forms take only a PDF. Another kind takes back your yes on applications that haven’t gone out."
        >
          <option value="pdf">A PDF</option>
          <option value="docx">A Word file</option>
        </SelectField>
      ) : null}
      <Problem>{act.problem ?? problem}</Problem>
    </>
  );
}
