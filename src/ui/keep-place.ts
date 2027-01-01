const CONTROL = ":is(a[href], button, input, select, textarea, summary):not(:disabled, [tabindex='-1'])";
/** A part that knows better where the keyboard goes next has put it there by then. */
const WAIT_MS = 80;

/** Something around the keyboard, and which of its children the keyboard was in. */
interface Around {
  element: Element;
  at: number;
}

function aroundOf(target: Element): Around[] {
  const around: Around[] = [];
  for (let inner = target; inner.parentElement; inner = inner.parentElement)
    around.push({ element: inner.parentElement, at: [...inner.parentElement.children].indexOf(inner) });
  return around;
}

/** What now stands where the keyboard was, else what is nearest before it. */
function nextTo({ element, at }: Around): HTMLElement | null {
  const inner = element.children[Math.min(at, element.children.length - 1)];
  if (inner?.matches(CONTROL)) return inner as HTMLElement;
  return inner?.querySelector<HTMLElement>(CONTROL) ?? element.querySelector<HTMLElement>(CONTROL);
}

/**
 * When a press takes its own button off the page, such as with the row it was in, the keyboard goes to
 * the nearest thing that can be pressed, and not back to the top of the page. `page` is what every
 * screen is drawn in. Gives back how to stop.
 */
export function keepPlace(page: HTMLElement): () => void {
  const { body } = document;
  let last: { target: Element; around: Around[] } | undefined;
  let waiting: ReturnType<typeof setTimeout> | undefined;

  const remember = ({ target }: FocusEvent) => {
    if (target instanceof Element) last = { target, around: aroundOf(target) };
  };
  const goOn = () => {
    if (document.activeElement !== body || !last || last.target.isConnected) return;
    const left = last.around.filter(({ element }) => element.isConnected && element !== body);
    last = undefined;
    // With the whole page or a whole window gone, something else has the keyboard, or the next page begins.
    if (left[0]?.element === page) return;
    const next = left.map(nextTo).find((control) => control !== null);
    next?.focus({ preventScroll: true });
  };
  const watch = new MutationObserver(() => {
    if (!last || last.target.isConnected) return;
    clearTimeout(waiting);
    waiting = setTimeout(goOn, WAIT_MS);
  });

  // A key still held down would press whatever the keyboard has moved on to.
  const pressOnce = (event: KeyboardEvent) => {
    const { target, key, repeat } = event;
    if (repeat && (key === "Enter" || key === " ") && target instanceof Element && target.matches("button, a[href]"))
      event.preventDefault();
  };

  body.addEventListener("focusin", remember);
  body.addEventListener("keydown", pressOnce);
  watch.observe(body, { childList: true, subtree: true });
  return () => {
    clearTimeout(waiting);
    watch.disconnect();
    body.removeEventListener("focusin", remember);
    body.removeEventListener("keydown", pressOnce);
  };
}
