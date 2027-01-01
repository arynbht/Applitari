import type { Page } from "@playwright/test";

/*
 * What a person who can't use a mouse, or can't see well, would trip over on what is on show now: in the
 * open window when there is one, else on the whole page. Each fault is one line that names the element.
 * The functions given to `evaluate` run in the page, so each brings what it needs.
 */

/** Controls with no name, and words that are said to belong to one and aren't there. */
const nameFaults = () => {
  const root = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
  const shown = (element: Element) =>
    `<${element.tagName.toLowerCase()}> “${(element.textContent.trim() || element.outerHTML).slice(0, 60)}”`;
  const byId = (ids: string | null) =>
    (ids?.split(/\s+/) ?? []).map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
  const nameOf = (element: Element) =>
    [
      byId(element.getAttribute("aria-labelledby")),
      element.getAttribute("aria-label"),
      ...[...((element as HTMLInputElement).labels ?? [])].map((label) => label.textContent),
      element.matches("input, select, textarea, dialog") ? "" : element.textContent,
    ]
      .join("")
      .trim();

  const needsName = "a[href], button, input:not([type=hidden]), select, textarea, summary, nav, [role]";
  const nameless = [root, ...root.querySelectorAll(needsName)]
    .filter((element) => element !== document.body && !element.matches("[role=status], [role=alert]"))
    .filter((element) => element.checkVisibility({ checkVisibilityCSS: true }) && !nameOf(element))
    .map((element) => `no name: ${shown(element)}`);
  const astray = ["aria-labelledby", "aria-describedby", "aria-controls"].flatMap((attribute) =>
    [...root.querySelectorAll(`[${attribute}]`)]
      .filter((element) =>
        element
          .getAttribute(attribute)!
          .split(/\s+/)
          .some((id) => !document.getElementById(id)),
      )
      .map((element) => `${attribute} leads nowhere: ${shown(element)}`),
  );
  const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => `two elements have the id ${id}`);
  return [...nameless, ...astray, ...twice];
};

/** Headings out of order, controls inside controls, and a page or window that is too wide. */
const orderFaults = () => {
  const root = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
  const faults: string[] = [];
  const say = (fault: string, selector: string) =>
    root.querySelectorAll(selector).forEach((e) => faults.push(`${fault}: ${e.outerHTML.slice(0, 80)}`));
  say("one control inside another", ":is(a[href], button, summary) :is(a[href], button, input, select)");
  say("its own place in the tab order", "[tabindex]:not([tabindex='0'], [tabindex^='-'])");
  say("a list item outside a list", ":not(ul, ol, menu) > li");

  const levels = [...root.querySelectorAll("h1, h2, h3, h4")]
    .filter((heading) => heading.checkVisibility({ checkVisibilityCSS: true }))
    .map((heading) => Number(heading.tagName[1]));
  if (root === document.body && levels.filter((level) => level === 1).length !== 1) faults.push("not one h1");
  levels.forEach((level, i) => {
    if (i > 0 && level > levels[i - 1]! + 1) faults.push(`h${level} comes after h${levels[i - 1]}`);
  });

  for (const box of new Set([document.documentElement, root]))
    if (box.scrollWidth > box.clientWidth + 1) faults.push(`${box.scrollWidth - box.clientWidth}px too wide`);
  return faults;
};

/** Words that are too faint on what is behind them, or too small. */
const wordFaults = () => {
  const root = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  type Colour = [number, number, number];
  /** Any CSS colour painted over another. */
  const over = (css: string, under: Colour, fade = 1): Colour => {
    canvas.globalAlpha = 1;
    canvas.fillStyle = `rgb(${under.join(" ")})`;
    canvas.fillRect(0, 0, 1, 1);
    canvas.globalAlpha = fade;
    canvas.fillStyle = css;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data;
    return [r!, g!, b!];
  };
  const ground = (element: Element | null): Colour =>
    element ? over(getComputedStyle(element).backgroundColor, ground(element.parentElement)) : [255, 255, 255];
  const fade = (element: Element | null): number =>
    element ? Number(getComputedStyle(element).opacity) * fade(element.parentElement) : 1;
  const light = (colour: Colour) => {
    const [r, g, b] = colour.map((v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05;
  };

  const faults: string[] = [];
  const check = (element: Element) => {
    const { color, fontSize, fontWeight } = getComputedStyle(element);
    const size = parseFloat(fontSize);
    const behind = ground(element);
    const [a, b] = [light(over(color, behind, fade(element))), light(behind)];
    const contrast = Math.max(a, b) / Math.min(a, b);
    const isLarge = size >= 24 || (size >= 18.66 && Number(fontWeight) >= 700);
    const words = element.textContent.trim().slice(0, 60);
    if (contrast < (isLarge ? 3 : 4.5)) faults.push(`contrast ${contrast.toFixed(2)}: “${words}”`);
    if (size < 13) faults.push(`${size}px is too small: “${words}”`);
  };
  const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const elements = new Set<Element>();
  while (words.nextNode()) if (words.currentNode.textContent?.trim()) elements.add(words.currentNode.parentElement!);
  [...elements]
    .filter((element) => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
    // What is switched off may be faint.
    .filter((element) => !element.closest("option, :disabled, .visually-hidden"))
    .forEach(check);
  return faults;
};

export async function faultsOn(page: Page): Promise<string[]> {
  const found = [await page.evaluate(nameFaults), await page.evaluate(orderFaults), await page.evaluate(wordFaults)];
  return [...new Set(found.flat())];
}

/** Marks everything Tab should come to, and says how many there are. */
const markStops = () => {
  const root = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
  const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary";
  const stops = [...root.querySelectorAll<HTMLElement>(controls)].filter(
    (element) =>
      element.checkVisibility({ checkVisibilityCSS: true }) &&
      // The arrows go through a group of radio buttons.
      !element.matches(":disabled, [tabindex='-1'], input[type=radio]:not(:checked)"),
  );
  stops.forEach((element) => element.setAttribute("data-stop", ""));
  (document.activeElement as HTMLElement | null)?.blur();
  return stops.length;
};

/** What is wrong where the keyboard is now: no ring, one that doesn't stand out, or out of sight. */
const stopFault = () => {
  const at = document.activeElement as HTMLElement | null;
  if (!at || at === document.body) return null;
  at.removeAttribute("data-stop");
  // The small picker in a date field draws its own ring.
  if (at.matches("input:not(:focus-visible)")) return null;
  const name = `<${at.tagName.toLowerCase()}> “${(at.ariaLabel ?? at.textContent).trim().slice(0, 60)}”`;
  const ringOf = (style: CSSStyleDeclaration) =>
    style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2 ? style : null;
  const own = ringOf(getComputedStyle(at));
  // A link that covers its whole row has the ring there.
  const ring = own ?? ringOf(getComputedStyle(at, "::after"));
  if (!ring) return `no focus ring: ${name}`;

  const isLight = (css: string) => {
    const [r = 0, g = 0, b = 0] = css.match(/[\d.]+/g)!.map(Number);
    return 0.3 * r + 0.6 * g + 0.1 * b > 140;
  };
  const ground = (element: Element | null): string => {
    const colour = element ? getComputedStyle(element).backgroundColor : "rgb(255, 255, 255)";
    return /^rgba\(.*, 0\)$/.test(colour) ? ground(element!.parentElement) : colour;
  };
  const ringed = own ? at : at.offsetParent;
  const isInside = parseFloat(ring.outlineOffset) < 0;
  if (isLight(ring.outlineColor) === isLight(ground(isInside ? ringed : (ringed?.parentElement ?? null))))
    return `a focus ring that doesn’t stand out: ${name}`;
  const { top, bottom } = at.getBoundingClientRect();
  return bottom <= 0 || top >= window.innerHeight ? `focus is out of sight: ${name}` : null;
};

const missedStops = () =>
  [...document.querySelectorAll("[data-stop]")].map((element) => {
    element.removeAttribute("data-stop");
    return `Tab never comes to <${element.tagName.toLowerCase()}> “${element.textContent.trim().slice(0, 60)}”`;
  });

/** Goes through what is on show with Tab alone. */
export async function keyboardFaults(page: Page): Promise<string[]> {
  const stops = await page.evaluate(markStops);
  const faults = new Set<string>();
  // A date is as many stops as it has parts.
  for (let i = 0; i < stops * 2 + 8; i += 1) {
    await page.keyboard.press("Tab");
    const fault = await page.evaluate(stopFault);
    if (fault) faults.add(fault);
  }
  return [...faults, ...(await page.evaluate(missedStops))];
}
