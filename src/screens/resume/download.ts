import { isLetter, type Paper } from "@/domain/letter";
import bold from "@/ui/fonts/HankenGrotesk-Bold.ttf?inline";
import regular from "@/ui/fonts/HankenGrotesk-Regular.ttf?inline";
import { letterPdf, resumePdf } from "@/work/resume-pdf";

// The installed app's security policy refuses to fetch its own files, so the fonts come in the script.
function fontBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

export async function makePdf(paper: Paper): Promise<Uint8Array> {
  const fonts = [fontBytes(regular), fontBytes(bold)] as const;
  return isLetter(paper) ? letterPdf(paper, ...fonts) : resumePdf(paper, ...fonts);
}
