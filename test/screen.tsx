import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState, type ReactNode } from "react";
import type { Native } from "@/native/native";
import { AppContext } from "@/ui/app-context";

/** The test page has dialogs but no way to open them. */
export function dialogsOpen() {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
}

function InApp({ native, children }: { native: Native; children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  return <AppContext value={{ native, version, changed }}>{children}</AppContext>;
}

/** Shows a screen that reads again after every change, as the app does. */
export function show(native: Native, screen: ReactNode) {
  const user = userEvent.setup();
  render(<InApp native={native}>{screen}</InApp>);
  return user;
}
