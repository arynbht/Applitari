/**
 * Writes extension/rules.js from src/domain/questions.ts, so the app and the extension agree on
 * which questions are the same and which are private. extension/questions.test.ts fails when it is old.
 */
import { readFile, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { format, resolveConfig } from "prettier";

const file = (path: string) => new URL(`../${path}`, import.meta.url);

export async function extensionRules() {
  const source = await readFile(file("src/domain/questions.ts"), "utf8");
  const code = stripTypeScriptTypes(source).replace(/^export /gm, "");
  const wrapped = `// Made from src/domain/questions.ts by "pnpm extension". Change it there, not here.
globalThis.applitariRules = (() => {
${code}
return { questionKey, isPrivate, isUnsure };
})();`;
  return format(wrapped, { ...(await resolveConfig(import.meta.filename)), parser: "babel" });
}

if (process.argv[1] === import.meta.filename) await writeFile(file("extension/rules.js"), await extensionRules());
