# Constraints

The rules this codebase holds to. A change that breaks one is wrong even when its tests pass.

## The promises

- Every résumé line points to a fact, and states no number the fact doesn't. A drafted answer
  names the facts it leans on, and the same rule holds.
- Applitari never invents evidence. Claude may choose between the person's facts and reword them.
  It can't add one. When Claude's wording fails a check, use the fact's own words.
- A requirement is quoted from its posting. "Proven", "Your word" and "Not yet" are worked out by
  the database (`ask_standing`) and never stored.
- Nothing is filled in or sent before the person approves exactly that. A change after a yes takes
  the yes back. The extension stops before the form's own Submit button.
- Questions about race, gender, disability, veteran status, birth date and the like are never
  saved, answered or sent to Claude.
- Only books, courses and links that were looked up and found are shown (`resources.checked_at`).
- These live in `migrations/` as checks and triggers, and `src/data/rules.test.ts` attacks them. A
  screen that also checks is being kind, not safe.

## Text from strangers

- A posting, a form's question and a web page's title are written by someone else. Wrap them in
  `fromAStranger` before Claude sees them, and show them as text, never as HTML.
- What Claude answers is a suggestion. Check it against the database before using it: a fact id has
  to exist, a quote has to be in the posting.

## Layout

- `src/domain`: rules and wording with no database, clock or screen. Lint enforces the order below.
- `src/data`: the SQL. Functions take `Native` or `Db` first. Values always go in as parameters.
- `src/work`: what Claude is asked, through `ask()` in `src/work/ask.ts` and nothing else, and what
  runs by itself.
- `src/native`: the boundary. `Native` is everything the screens can't do themselves.
  `installed.ts` calls Rust, `sample.ts` is the made-up person in a browser.
- `src/screens`: one folder per screen, with the parts only it uses. They read with `useLoad` and
  change with `useAct`.
- `src/ui`: parts more than one screen uses. They know nothing about jobs or facts.
- `src-tauri`: Rust. It carries things and decides nothing about jobs.
- `extension`: the browser extension.
- The time is `native.now()`, never `new Date()`: the sample stands still on one Wednesday.
- A schema change is a new file in `migrations/`, added to the lists in `src/data/memory.ts` and
  `src-tauri/src/db.rs`. Never edit one that is on `main`.

## Dependencies

- Ask before adding one. Prefer the platform: `<dialog>`, `Intl`, CSS.

## Errors

- A person sees what went wrong and what to do, in one sentence. Throw an `Error` with that
  sentence. `useAct` and `useLoad` show it.
- Never swallow an error, and never return a made-up value in place of one.

## Tests

- Rules and wording are tested with plain values. Everything that reads or writes is tested on a
  real SQLite in memory with `fakeNative()` from `test/native.ts`, never on a mock of the database.
- Claude is faked by pushing answers into `fakeNative().answers`. Test what happens when the answer
  is wrong, not only when it is right.
- A screen's test starts with `// @vitest-environment happy-dom` and checks what a person sees.
- A test's name says what must be true, in words a person looking for a job would use.

## Structure

How code here is laid out. Defaults from the direction kit, for you to edit for this
repo. The runner's builder follows this list, and its reviewer reports a miss as a note.

- A function does one thing at one level of detail: a high-level function reads as a
  short list of named steps, and the detail sits in the functions it calls.
- Extract a function when its name makes the caller easier to read, never to get under a
  size limit.
- Code that changes together stays together. Split a file only when each part makes sense
  on its own.
- Files and folders are named for what they do in the product, not for the kind of code
  they hold (`utils`, `helpers`, `misc`).
- One name per idea, taken from the repo's glossary or the product's own words.
- Add a type or interface when it names an idea or rules out a wrong state. Write the
  plain function first; a pattern waits for a second real case.

## Slop

Defaults from the direction kit, for you to edit for this repo: delete a line that
doesn't apply here and add any this repo needs. The `deslop` skill removes what this list
names from a card's diff.

- comments that restate the code, or narrate the change ("added", "now we", "fix")
- try/catch that only logs, rethrows or swallows
- null and type checks on values the types already guarantee
- a helper, wrapper or abstraction used once, unless its name makes the caller clearer
- unused exports, parameters, variables and branches; leftover debug logging
- `any`, casts and suppressions used to quiet the type checker or linter
- logic that duplicates an existing utility (search before writing)
- fallbacks, flags and compatibility shims nobody asked for
- renaming or reformatting lines the card didn't need to touch
- a new dependency for something small
- tests that assert the mock or the implementation, not the behaviour
- docs, READMEs, banners and emoji nobody asked for
