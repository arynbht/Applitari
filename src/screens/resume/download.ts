import type { Resume } from "@/domain/resume";
import bold from "@/ui/fonts/HankenGrotesk-Bold.ttf?inline";
import regular from "@/ui/fonts/HankenGrotesk-Regular.ttf?inline";
import { resumePdf } from "@/work/resume-pdf";

// The installed app's security policy refuses to fetch its own files, so the fonts come in the script.
function fontBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

export async function makePdf(resume: Resume): Promise<Uint8Array> {
  return resumePdf(resume, fontBytes(regular), fontBytes(bold));
}
