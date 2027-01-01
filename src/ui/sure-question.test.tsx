// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { SureQuestion } from "./sure-question";

afterEach(cleanup);

const UNSURE = "Wie lang ist deine Kündigungsfrist?";
const tick = () => screen.getByRole<HTMLInputElement>("checkbox", { name: "It asks nothing private" });

describe("saying a question is safe to answer", () => {
  test.each(["", "  ", "?", "What is your notice period?", "What is your gender?", "Date of birth"])(
    "shows nothing for %j",
    (question) => {
      const { container } = render(<SureQuestion question={question} />);
      expect(container.innerHTML).toBe("");
    },
  );

  test("offers a tick for a question Applitari can’t read, and says what private means", () => {
    render(<SureQuestion question={UNSURE} />);
    expect(tick().checked).toBe(false);
    const said = document.getElementById(tick().getAttribute("aria-describedby")!)!;
    expect(said.textContent).toBe(
      "Applitari doesn’t know every word of this question. Private means race, gender, health, religion, age, family, a criminal record and the like.",
    );
  });

  test("clears my tick when I change the question", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SureQuestion question={UNSURE} />);
    await user.click(tick());
    expect(tick().checked).toBe(true);
    rerender(<SureQuestion question={`${UNSURE} Und warum?`} />);
    expect(tick().checked).toBe(false);
  });
});
