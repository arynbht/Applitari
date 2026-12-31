// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, test } from "vitest";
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

  test("stays where the browser put it when nothing asks", () => {
    open(<TextField label="Name" />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });
});
