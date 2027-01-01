# Design

One idea: **the gap between what they ask and what you can show.** On the left, what an employer
wants. On the right, your evidence. Proven closes the gap and the two become one bar. Anything less
leaves it open, and the gap itself holds the one thing that would close it.

Pictures to match: `design/today.png` and `design/today-phone.png`. Every new screen belongs beside
them.

## Colour, by what it means

Tokens are in `src/ui/global.css`. Use the token, never a hex value in a component.

| Token                           | Means                                                                   |
| ------------------------------- | ----------------------------------------------------------------------- |
| `--field`                       | The blue at the top of every screen, main buttons, focus rings on light |
| `--field-2`, `--rule`, `--pale` | On the field: raised parts, dashed gaps and outlines, quiet text        |
| `--band`                        | The ground under the field                                              |
| white                           | What an employer asks, and what you are reading or have picked          |
| `--mint`                        | Proven, and nothing else                                                |
| `--butter`                      | Your word, the main button on the field, and nothing else               |
| dashed outline                  | Not yet: something missing, never something broken                      |
| `--ink`, `--sub`                | Text and quiet text on light, mint and butter                           |
| `--wrong`                       | An error on light                                                       |

Mint and butter are fills with `--ink` on them, never coloured text. The one exception is the good
half of a headline on the field.

## Type

Hanken Grotesk only. The headline is a plain sentence that says where things stand (`PageTop` sets
it, 43px, 640, tight), and its good half is mint. Section headings are 17px and 700. Requirements
are 16px and 680. Body is 15px, evidence 14px, small 13px, and nothing is smaller. Sentence case
everywhere.

## Shape and space

- The blue field runs edge to edge with square corners, and the light band under it does too, with
  `--gutter` at the sides. No boxes in boxes: sections are separated by ground or space.
- Rows, not cards. A row is one bar, 62px high at least, 6px from the next, with 8px corners. On Today in
  a window up to 900px high it is 46px and 4px.
- Radii: 8px on bars, 9px on tabs, 10px on controls, 14px on windows.
- Things that belong together touch. Things that don't yet fit are held apart by a dashed line with
  the action on it.
- A laptop window of 1366 by 820 shows a screen's main decision without scrolling, with 60px to spare on
  Today.
- On a phone the two sides of a row stack, the action sits between them, and every target is 44px.

## Motion

- Evidence slides in from the right by 60px in 320ms when a job is opened, each row 35ms after the
  last. That is the one flourish.
- Buttons press to 97% in 150ms (`--press`). Nothing else moves without a reason you can say, and
  reduced motion turns it all off.

## Words

- Say where things stand and what to do, as a person would. "Tidewell Energy asks for five things.
  You have four."
- A button says what it does: "Add proof", "Where does 60% come from?", "I sent it", "Take it
  back". Never "Submit", "OK" or "Confirm".
- Numbers up to twelve are words in sentences (`count`), figures beside bars.
- Never a score, a percentage match, praise or alarm. A gap is work to do, not a failing.
- An empty screen is one sentence and the one next step (`Empty`).
- No typed arrows, middle dots, emoji, all capitals, labels above headings, or exclamation marks.
