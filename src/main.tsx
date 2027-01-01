import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import type { Native } from "./native/native";
import "./ui/global.css";
import { keepPlace } from "./ui/keep-place";

/** Tauri puts this on the page of the installed app. Anywhere else, this is the sample. */
async function native(): Promise<Native> {
  if ("__TAURI_INTERNALS__" in window) return (await import("./native/installed")).installed;
  return (await import("./native/sample")).sampleNative();
}

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root.");

keepPlace(root);
createRoot(root).render(
  <StrictMode>
    <App native={await native()} />
  </StrictMode>,
);
