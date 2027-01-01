import { join } from "node:path";
import { build } from "vite";

/** The page of a stand-in form, with everything it needs inside it. */
export async function form(name: "greenhouse" | "ashby") {
  const built = (await build({
    configFile: false,
    logLevel: "silent",
    build: { write: false, rolldownOptions: { input: join(import.meta.dirname, `${name}.tsx`) } },
  })) as unknown as { output: [{ code: string }] };
  return `<!doctype html><html lang="en"><title>${name}</title><body><script type="module">${built.output[0].code}</script></body></html>`;
}
