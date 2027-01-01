/**
 * Writes extension/rules.js from src/domain/questions.ts and the lists it reads, so the app and the
 * extension agree on which questions are the same and which are private. Then writes the mark of the
 * extension's files for both of them, so the app can tell an extension saved before it was updated.
 * extension/questions.test.ts fails when any of these is old.
 */
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { format, resolveConfig } from "prettier";

const file = (path: string) => new URL(`../${path}`, import.meta.url);

export async function extensionRules() {
  const sources = [
    "private-questions",
    "private-money",
    "private-names",
    "english-words",
    "known-words",
    "questions",
  ].map((name) => readFile(file(`src/domain/${name}.ts`), "utf8"));
  const code = stripTypeScriptTypes((await Promise.all(sources)).join("\n")).replace(/^(?:export |import .*)/gm, "");
  const wrapped = `// Made by "pnpm extension" from src/domain/questions.ts and the lists it reads. Change them there, not here.
globalThis.applitariRules = (() => {
${code}
return { questionKey, isPrivate, isUnsure };
})();`;
  return format(wrapped, { ...(await resolveConfig(import.meta.filename)), parser: "babel" });
}

export function markOf(files: [name: string, bytes: Buffer][]) {
  const hash = createHash("sha256");
  for (const [name, bytes] of files) {
    const text = !/\.(png|woff2)$/.test(name);
    hash.update(name).update(text ? bytes.toString("utf8").replaceAll("\r\n", "\n") : bytes);
  }
  return hash.digest("hex").slice(0, 12);
}

/** The files that are saved for the browser, but for the one that holds the mark. */
async function extensionFiles(): Promise<[string, Buffer][]> {
  const names = (await readdir(file("extension")))
    .filter((name) => /\.(js|json|html|css|png|woff2)$/.test(name) && name !== "version.js")
    .sort();
  return Promise.all(names.map(async (name) => [name, await readFile(file(`extension/${name}`))]));
}

/** What the two files that hold the mark should say, by path. */
export async function versionFiles() {
  const mark = markOf(await extensionFiles());
  const made = `// Made from the extension's files by "pnpm extension".\n`;
  return {
    "extension/version.js": `${made}globalThis.applitariVersion = "${mark}";\n`,
    "src/work/extension-version.ts": `${made}export const EXTENSION_VERSION = "${mark}";\n`,
  };
}

if (process.argv[1] === import.meta.filename) {
  await writeFile(file("extension/rules.js"), await extensionRules());
  for (const [path, text] of Object.entries(await versionFiles())) await writeFile(file(path), text);
}
