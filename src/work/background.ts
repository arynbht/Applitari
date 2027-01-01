import type { Native } from "@/native/native";
import { answerExtension } from "./bridge";
import { morning } from "./morning";
import type { MakePdf } from "./paper";

/** Starts what runs by itself: the morning look and the extension's answers. Returns a way to stop. */
export function startBackground(
  native: Native,
  makePdf: MakePdf,
  changed: () => void,
  failed: (error: unknown) => void,
): () => void {
  const look = async () => {
    try {
      if (await morning(native, changed)) changed();
    } catch (error) {
      failed(error);
    }
  };
  const stopTick = native.onTick(() => void look());
  const stopBridge = native.onBridge((asked) => answerExtension(native, makePdf, asked).finally(changed));
  return () => {
    stopTick();
    stopBridge();
  };
}
