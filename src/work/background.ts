import type { Resume } from "@/domain/resume";
import type { Native } from "@/native/native";
import { answerExtension } from "./bridge";
import { morning } from "./morning";

/** Starts what runs by itself: the morning look and the extension's answers. Returns a way to stop. */
export function startBackground(
  native: Native,
  makePdf: (resume: Resume) => Promise<Uint8Array>,
  changed: () => void,
): () => void {
  const stopTick = native.onTick(
    () =>
      void morning(native, changed).then((looked) => {
        if (looked) changed();
      }),
  );
  const stopBridge = native.onBridge((asked) => answerExtension(native, makePdf, asked).finally(changed));
  return () => {
    stopTick();
    stopBridge();
  };
}
