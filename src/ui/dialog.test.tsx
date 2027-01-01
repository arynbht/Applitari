// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { SelectField, TextArea, TextField } from "./field";

beforeAll(() => {
  // A browser puts the focus on the first button, which is Close, as the window opens.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    this.querySelector("button")?.focus();
  };
});
afterEach(cleanup);

const open = (children: ReactNode) =>
  render(
    <Dialog title="A window" onClose={() => undefined}>
      {children}
    </Dialog>,
  );

describe("a window that opens", () => {
  test.each([
    ["a text box", "textbox", <TextField key="f" label="Wanted" autoFocus />],
    ["a long text box", "textbox", <TextArea key="f" label="Wanted" autoFocus />],
    ["a list to pick from", "combobox", <SelectField key="f" label="Wanted" autoFocus />],
    [
      "a button",
      "button",
      <Button key="f" autoFocus>
        Wanted
      </Button>,
    ],
  ])("starts in %s that asks for it, whatever comes before", (_, role, wanted) => {
    open(
      <>
        <TextField label="Before" />
        <Button>Also before</Button>
        {wanted}
      </>,
    );
    expect(document.activeElement).toBe(screen.getByRole(role, { name: "Wanted" }));
  });

  test("starts in its first field when nothing asks, and not on Close", () => {
    open(
      <>
        <Button>Before it</Button>
        <TextField label="Name" />
      </>,
    );
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Name" }));
  });

  test("starts in its first field when that comes a moment later", () => {
    const window = (children: ReactNode) => (
      <Dialog title="A window" onClose={() => undefined}>
        {children}
      </Dialog>
    );
    const { rerender } = render(window(null));
    rerender(window(<TextField label="Name" />));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Name" }));
  });

  test("stays where the browser put it when it has no field", () => {
    open(<p>Nothing to fill in.</p>);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });
});

test("Escape closes the window on top and leaves the one under it", () => {
  const [under, onTop] = [vi.fn(), vi.fn()];
  render(
    <Dialog title="Under" onClose={under}>
      <Dialog title="On top" onClose={onTop}>
        Words
      </Dialog>
    </Dialog>,
  );
  // What a browser tells a window when Escape closes it.
  const top = screen.getByRole<HTMLDialogElement>("dialog", { name: "On top" });
  top.open = false;
  fireEvent(top, new Event("close"));
  expect(onTop).toHaveBeenCalledOnce();
  expect(under).not.toHaveBeenCalled();
});
