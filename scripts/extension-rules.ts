/**
 * Writes extension/rules.js from src/domain/questions.ts and private-questions.ts, so the app and the extension agree on
 * which questions are the same and which are private. extension/questions.test.ts fails when it is old.
 */
import { readFile, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { format, resolveConfig } from "prettier";

const file = (path: string) => new URL(`../${path}`, import.meta.url);

export async function extensionRules() {
  const sources = ["src/domain/private-questions.ts", "src/domain/questions.ts"].map((path) =>
    readFile(file(path), "utf8"),
  );
  const code = stripTypeScriptTypes((await Promise.all(sources)).join("\n")).replace(/^(?:export |import .*)/gm, "");
  const wrapped = `// Made from src/domain/questions.ts and private-questions.ts by "pnpm extension". Change them there, not here.
globalThis.applitariRules = (() => {
${code}
return { questionKey, isPrivate, isUnsure };
})();`;
  return format(wrapped, { ...(await resolveConfig(import.meta.filename)), parser: "babel" });
}

if (process.argv[1] === import.meta.filename) await writeFile(file("extension/rules.js"), await extensionRules());
