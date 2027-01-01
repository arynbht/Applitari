// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { keepPlace } from "./keep-place";

let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = `<div id="root"><div>
    <p>Words</p>
    <ul><li><button>One</button></li><li><button>Two</button></li><li><button>Three</button></li></ul>
    <a href="#/jobs">Jobs</a>
  </div></div>`;
  stop = keepPlace(document.getElementById("root")!);
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;
/** Takes an element away as a browser does, which leaves the keyboard nowhere. */
async function takeAway(element: Element) {
  (document.activeElement as HTMLElement).blur();
  element.remove();
  await vi.advanceTimersByTimeAsync(200);
}
const at = () => document.activeElement?.textContent;

test("a key held down presses a button once, and not the one the keyboard moved on to", () => {
  const pressed = (element: Element, key: string, repeat: boolean) =>
    element.dispatchEvent(new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true }));
  expect(pressed(button("Two"), "Enter", false)).toBe(true);
  expect(pressed(button("Three"), "Enter", true)).toBe(false);
  expect(pressed(button("Three"), " ", true)).toBe(false);
  expect(pressed(button("Three"), "Tab", true)).toBe(true);
  expect(pressed(document.querySelector("p")!, "Enter", true)).toBe(true);
});

test("the keyboard goes to the row that took the place of the one I removed", async () => {
  button("Two").focus();
  await takeAway(button("Two").closest("li")!);
  expect(at()).toBe("Three");
});

test("after the last row it goes to the one before, and after the whole list to what follows", async () => {
  button("Three").focus();
  await takeAway(button("Three").closest("li")!);
  expect(at()).toBe("Two");
  await takeAway(document.querySelector("ul")!);
  expect(at()).toBe("Jobs");
});

test("it stays where the page put it, and nowhere once the whole page is another", async () => {
  button("One").focus();
  button("One").remove();
  button("Three").focus();
  await vi.advanceTimersByTimeAsync(200);
  expect(at()).toBe("Three");
  await takeAway(document.querySelector("#root > div")!);
  expect(document.activeElement).toBe(document.body);
});
