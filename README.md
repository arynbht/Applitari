# Applitari

A job search you can run in about an hour a day, where every line on the résumé points to proof.

![A job's five requirements beside the evidence for each: three proven, one on the person's word, one still to learn](design/today.png)

Most job tools give you a score. Applitari takes a posting apart into what it asks for and puts your own
evidence next to each one. Where the two meet, you have shown it. Where they don't, the gap tells you
what would close it: a link, where a number comes from, or something to learn.

- **Prove.** Your work, kept as plain facts. Each one can carry a link or a person who was there, and
  each number says where it comes from.
- **Find.** New postings from the job boards of companies you pick, remote jobs from
  [Himalayas](https://himalayas.app), US government jobs from USAJOBS with a free key, Platsbanken for
  people in Sweden, and any posting you paste.
- **Apply.** A résumé for that job, a cover letter if you want one, both made only from your facts, and
  answers to the usual questions. Save either as a PDF or for Word. You approve it, then a browser
  extension fills in the employer's form. You press Submit.
- **Learn.** What your open jobs ask for that you can't show yet, most wanted first, with a book, a
  course, a small project and a few review questions.
- **Follow.** What went out, who replied, and a follow-up to send for the ones gone quiet. The same list
  is a sheet you can change in place and download. It keeps where you sign in, never the password.
- **Prepare.** For an interview, questions from that posting's own words beside what you can say to each,
  and practice out loud. Nothing is recorded.

Each morning it can do the first part by itself: look for new jobs, read them and get the best
matches ready. You can add rules of your own, such as skipping a posting that names a word. It never
approves or sends anything.

## It can't make things up

The rules are in the database, so no screen and no AI answer gets around them:

- A résumé line has to point to a fact, and can't state a number that fact doesn't.
- A requirement has to be quoted from its posting.
- Nothing is filled in before you approve it, and changing a fact, a place or your details takes that approval back.
- Questions about race, gender, disability or veteran status are never saved or answered for you.
- A posting is a stranger's text. The AI that reads it has no tools, no files and no memory.

[`src/data/rules.test.ts`](src/data/rules.test.ts) tries to break each of them.

## Try it

You need [Node](https://nodejs.org) 22.18 or newer and [pnpm](https://pnpm.io). This opens a made-up person with
made-up jobs in your browser. It needs no account, and nothing is saved or sent.

```bash
pnpm install
```

```bash
pnpm dev
```

## Install it

The app itself also needs [Rust](https://rustup.rs) and
[Tauri's system packages](https://tauri.app/start/prerequisites/). The installer lands in
`src-tauri/target/release/bundle`.

```bash
pnpm build:app
```

It uses the [Claude Code](https://claude.com/product/claude-code) you already have, signed in as you, for
reading postings and wording. Applitari never sees that sign-in. Everything it knows about you is in one
file on your computer.

## How it is built

| Part                                 | What it does                                                                                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src-tauri`                          | Rust, with Tauri: the database file, starting Claude Code, job boards, job list, the tray, and a door for the extension that only opens with its key |
| `migrations`                         | SQLite tables, and the rules above as checks and triggers                                                                                            |
| `src/domain`, `src/data`, `src/work` | TypeScript: wording and sums, queries, and what Claude is asked                                                                                      |
| `src/screens`, `src/ui`              | React                                                                                                                                                |
| `extension`                          | The browser extension that fills in forms                                                                                                            |

The browser sample runs the same database, compiled to WebAssembly, so the screens and tests use the real
rules. `pnpm check` runs the checks, `pnpm e2e` the browser tests and `pnpm test:rust` the Rust ones.
[DESIGN.md](DESIGN.md) says how it should look and read, and [CONSTRAINTS.md](CONSTRAINTS.md) what the
code holds to.

Built by [Aryan Bhatia](https://github.com/arynbht) with
[Operatari](https://github.com/arynbht/Operatari), which plans the work as small cards, builds each one
and has it reviewed.

## What else is in this repo

Operatari's files sit beside the code:

| Path                                                              | What it is                                                                                               |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `cards/`, `BACKLOG.md`                                            | Each piece of work as a card, with what it built and how it was checked, and the list of what comes next |
| `days/`, `nights/`                                                | The plan and the record for each working day, and for runs overnight                                     |
| `CHECKLIST.md`                                                    | What must stay true for the app, and the check that proves each line                                     |
| `CLAUDE.md`, `AGENTS.md`, `skills/`, `.claude/`, `operatari.json` | Instructions and settings for the coding sessions that do the work                                       |

## License

Applitari's source is public under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You can read
it, run it and change it for personal and other noncommercial uses. Using it commercially needs
permission from [Aryan Bhatia](https://github.com/arynbht). The license has the exact terms.
