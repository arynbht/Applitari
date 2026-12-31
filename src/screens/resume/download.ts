import type { Resume } from "@/domain/resume";
import bold from "@/ui/fonts/HankenGrotesk-Bold.ttf?url";
import regular from "@/ui/fonts/HankenGrotesk-Regular.ttf?url";
import { resumePdf } from "@/work/resume-pdf";

async function font(url: string): Promise<Uint8Array> {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error("The résumé font didn’t load. Try the download again.");
  return new Uint8Array(await reply.arrayBuffer());
}

export async function makePdf(resume: Resume): Promise<Uint8Array> {
  const [plain, heavy] = await Promise.all([font(regular), font(bold)]);
  return resumePdf(resume, plain, heavy);
}
