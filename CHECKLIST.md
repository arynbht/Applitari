# Checklist

Stage: Building, decided by the open lines under product, legal and cloud.

What must stay true for this repo. `[x]` passed when it was last run, `[ ]` is still to do.

## accessibility

- [x] every control has a name and works from the keyboard · stage: building · check: `pnpm e2e` finds each by its role and name
- [ ] each screen passes an automated accessibility scan · stage: hardening · check: none yet

## cicd

- [x] CI runs secrets, code and package scans, lint, types, tests and the build on every PR · stage: foundation · check: `.github/workflows/ci.yml`
- [x] CI builds the Windows and Mac installers · stage: hardening · check: `.github/workflows/installers.yml`

## cloud

- n/a: nothing runs on a server

## data

- [x] the installed app and the sample run the same migrations · stage: foundation · check: `src/data/memory.ts` and `src-tauri/src/db.rs` read the same files
- [ ] the database file is backed up before a migration changes it · stage: live · check: none yet

## development

- [x] it builds · stage: foundation · check: `pnpm build`, `pnpm tauri build --debug --no-bundle`

## documentation

- [x] the README says how to run it · stage: foundation · check: `pnpm install && pnpm dev`

## hygiene

- [x] dependencies are locked · stage: foundation · check: `pnpm-lock.yaml`, `src-tauri/Cargo.lock`

## legal

- [x] a person can export and delete everything about them · stage: live · check: `src/data/settings.test.ts`

## observability

- [x] every question to Claude is written down with how long it took and what went wrong · stage: building · check: `src/work/ask.test.ts`

## performance

- [ ] the app opens in under two seconds · stage: hardening · check: none yet

## product

- [x] the sample opens with no accounts · stage: building · check: `pnpm dev`
- [ ] ten real forms were filled in, stopping before Submit, with no wrong answer · stage: live · check: a dated note in `docs/`

## quality

- [x] lint fails on unused code, tangled functions and long files · stage: foundation · check: `eslint.config.js`

## security

- [x] no secrets in the repo · stage: foundation · check: the CI secret scan
- [x] the installed app sends a strict content security policy · stage: building · check: `src-tauri/tauri.conf.json`
- [x] a web page can't reach the extension's door · stage: building · check: `pnpm test:rust`

## testing

- [x] the promises in CONSTRAINTS.md are attacked by tests on a real SQLite · stage: foundation · check: `src/data/rules.test.ts`

## ux

- [x] every screen fits a laptop and a phone · stage: building · check: `pnpm e2e`
