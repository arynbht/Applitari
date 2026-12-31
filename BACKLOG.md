# Backlog

Two lists. I order "Next up". Sessions park into their card's "Parked" and never edit this file; the merger appends those lines to "Parked" here on the integration branch.

## Next up

Ordered. The top line becomes the next `CARD.md`. One line each, as `1. <what> · from <spec section, issue or parked line>`.

## Parked

Anything noticed while working on something else. One line, no fixing.
Format: `- YYYY-MM-DD [product|tool|checklist] <what> · seen on T-NNNN · <file or command>`
A `[checklist]` line proposes a line for `CHECKLIST.md`.
- 2026-12-31 A fact that is taken out keeps its line on résumés already made, including approved ones not yet sent: only a change of words takes an approval back. · seen on T-0001
- 2026-12-31 A place can't be changed or removed from My proof; `savePlace` can already change one. · seen on T-0001
- 2026-12-31 `sayNumber` ("2x" read as "double") is written twice, in `today/ask-row.tsx` and `proof/fact-row.tsx`; move it to `src/domain`. · seen on T-0001
- 2026-12-31 [tool] `pnpm check` fails at `knip`: unused `src/domain/posting.ts`, `src/domain/resume.ts`, `pdfjs-dist` and the font package. · seen on T-0001
