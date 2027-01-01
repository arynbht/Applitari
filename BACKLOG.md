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
- 2026-12-31 `makeResume` with no usable facts makes an empty résumé and a `ready` application; it could instead say to add proof first. · seen on T-0003
- 2026-12-31 [tool] `pnpm deadcode` fails on files and exports this card doesn't touch (`src/domain/posting.ts`, `reword`, `span`, `SelectField`, two dependencies), so `pnpm check` can't pass yet. · seen on T-0003
- 2026-12-31 `addsClaims` reads "Python3+" (a version followed by "+") as another name than "Python", so that wording is still saved on a fact without Python. · seen on T-0003
- 2026-12-31 The installed app's PDF import may fail on an older system webview: the `pdfjs-dist` build the card names needs `Promise.try`, and the person would see "That file couldn’t be read as a PDF". The `legacy` build is the likely fix. Not tried in a webview. · seen on T-0002
- 2026-12-31 Bringing in the same résumé twice adds every place and fact again. · seen on T-0002
- 2026-12-31 A place's name, role, town and dates from Claude aren't checked against the résumé; only facts, skills and personal details are. · seen on T-0002
- 2026-12-31 The Lever and Ashby pay values (`per-year-salary`, `1 YEAR`, `currencyCode`) need checking against a real reply from each board; if wrong, pay shows as unknown. · seen on T-0006
- 2026-12-31 [tool] WebFetch is denied to the builder, so board docs can't be checked during a build. · seen on T-0006
- 2026-12-31 `src/data/jobs.ts` repeats the job and ask queries of `src/data/today.ts`; export them from one place. · seen on T-0007
- 2026-12-31 A résumé with no lines (no facts yet, or every line left out) still has a ready application, so Today can offer to approve an empty résumé. · seen on T-0005
- 2026-12-31 The section titles and the short form of a link are written in both src/screens/resume/resume-screen.tsx and src/work/resume-pdf.ts; export them from one place. · seen on T-0005
- 2026-12-31 [tool] `pnpm format` fails on BACKLOG.md, src/data/boards.test.ts and src/work/html-text.ts, none of them touched by this card. · seen on T-0005
- 2026-12-31 src/work/build-guide.ts: the words of the project, the steps and the review questions aren't checked for a book, course or website that wasn't looked up; only the prompt asks Claude not to name one. · seen on T-0014
- 2026-12-31 src/data/facts.ts: `addLink` keeps an `http://` address, which the database then refuses with a technical error instead of a sentence. · seen on T-0014
- 2026-12-31 The marks for how asks stand are styled twice, in src/screens/today/job-tabs.module.css and src/screens/jobs/jobs.module.css; make them one part in src/ui. · seen on T-0008
- 2026-12-31 Jobs found on a followed company stay unread until the person presses "Read it" on each one. · seen on T-0008
- 2026-12-31 `src/work/bridge.ts` and `src/work/boards.ts` each list the job board hosts; export one list. · seen on T-0013
- 2026-12-31 After "Stop following", a Greenhouse job whose posting is on the company's own site no longer matches its form, because the board's name went with the board. Read from the code, not run. · seen on T-0013
- 2026-12-31 The extension panel says "This job isn't in Vocatari yet" for a job already sent, or one with no résumé yet. · seen on T-0013
- 2026-12-31 Only "Make the résumé" on Today calls `prepareAnswers`, so an application made on the résumé page, or an answer saved for every form afterwards, doesn't reach the job's answers. Read from the code, not run. · seen on T-0011
- 2026-12-31 src/screens/today/application.module.css: `.main` is no longer used, since "Make the résumé" is a `Button` now. · seen on T-0011
- 2026-12-31 Jobs don't keep whether a posting was remote, so the morning judges it from the place's words; a job a board marked remote but placed in a city outside the rules is never read by itself. · seen on T-0015
- 2026-12-31 A posting that can never be read is tried every morning, and takes one of the ten places and one of the day's Claude questions each time. · seen on T-0015
- 2026-12-31 After "Erase everything" the installed app still accepts the old extension key until it is quit from the tray, because `src-tauri` reads the key once at start. The screen says to quit. · seen on T-0012
- 2026-12-31 Claude's question history and application events have no time limit; they stay until everything is erased. · seen on T-0012
- 2026-12-31 In "Paste a posting" the keyboard starts on Close and not on Company, because `autoFocus` runs before the window opens. · seen on the job search
- 2026-12-31 "Make the résumé" on a job's page and on the résumé screen doesn't bring in saved answers; Today and the new rows do. · seen on the job search
- 2026-12-31 `#/resume/<id>` of a job applied to outside the app still offers "Make the résumé", then refuses. · seen on Applied
- 2026-12-31 [tool] `scripts/shots.mjs` reads its folder from a variable named after another project. · seen on Applied
- 2026-12-31 An interview that is coming up doesn't show on Today. Where it goes has to be decided. · seen on interview practice
- 2026-12-31 The address check behind "Open the posting" looks at the first host only, not at where it redirects. It returns a title and nothing else. · seen on the review
- 2026-12-31 Taking a company off "never to show" doesn't bring back the jobs that were skipped for it. · seen on the review
- 2026-12-31 An application sent before résumés were kept as sent still shows today's details on top of its résumé. · seen on the review
- 2026-12-31 "Erase everything" (src/data/settings.ts) doesn't remove the `-before-update-<n>.db` copies this card makes, so the erased résumé, answers and details stay on disk in them. Read from the code, not run. · seen on T-0018
- 2026-12-31 [tool] `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` needs approval in the builder, so Rust formatting wasn't checked. · seen on T-0018
- 2026-12-31 The résumé check for names, roles, towns and details matches inside longer words, so a made-up role "Baker" is kept when the résumé only says "Bakery". · seen on T-0024
- 2026-12-31 When a place's end date is left out because its year isn't in the résumé, the place reads "to now", as if the person were still there. · seen on T-0024
- 2026-12-31 An application approved or filled with an empty résumé before this change still offers "Open their form" and "I sent it". Read from the code, not run. · seen on T-0021
- 2026-12-31 A single left-out line can't be put back: only "Start again from my facts" brings lines back, though the refusal from `approve` says "Put a line back". · seen on T-0021
- 2026-12-31 The résumé page still offers "Download the PDF" when every line is left out. Read from the code, not run. · seen on T-0021
- 2026-12-31 src-tauri/src/db.rs: "Erase everything" leaves a `*-before-update-*.db.part` file, a partial copy of the person's data that stays if the app is killed while copying. A1 covers `.db` only. Delete it there too. Read from the code, not run. · seen on T-0019
- 2026-12-31 src/work/morning.ts: once the morning gives up on a posting, no screen says so, and the job just stays unread until the person reads it by hand. Say it on the job's page. · seen on T-0023
- 2026-12-31 src-tauri/src/web.rs: `is_private` lets through some addresses that aren't public: NAT64 (`64:ff9b::/96`) and 6to4 (`2002::/16`) forms of private IPv4, `198.18.0.0/15` and `240.0.0.0/4`. Read from the code, not run. · seen on T-0026
- 2026-12-31 src-tauri/src/web.rs: job board reads follow a redirect to any public-looking `https` name without checking where it resolves. Read from the code, not run. · seen on T-0026
- 2026-12-31 The job board hosts named in "Why" are still written twice, in `src/work/bridge.ts` and `src/work/boards.ts`, and no criterion or file in scope covers them. The list in `boards.ts` has no `*.eu.greenhouse.io` hosts and the one in `bridge.ts` does. Read from the code, not run. · seen on T-0027
- 2027-01-01 src/data/answers.ts (`forgetAnswer`): forgetting a saved answer leaves its copy in applications already waiting for a yes, so it can still be sent. Saving now reaches them at once and forgetting doesn't. Read from the code, not run. · seen on T-0036
- 2027-01-01 src/work/morning.ts: a posting that fails for another reason (such as Claude timing out on it) now goes to the back of the line, so a second failure counts only if another once-failed posting after it is read. It may be tried every morning and never set aside. This follows A3 and A4 as written. Read from the code, not run. · seen on T-0035
- 2027-01-01 src-tauri/src/claude.rs: when Claude replies with no structured answer ("Claude answered in a shape Applitari can't read"), that error comes from Rust and isn't a `BadAnswer`, so it counts only when a later posting is read. Read from the code, not run. · seen on T-0035
- 2027-01-01 src/data/answers.test.ts: `prettier --check` fails on this file, which this card doesn't touch, so `pnpm check` would stop at its format step. · seen on T-0035
- 2027-01-01 src/screens/proof/import-resume.tsx: An end typed for a place that is already saved is dropped without a word, because saved places are left as they are. Read from the code, not run. · seen on T-0028
- 2027-01-01 src/work/read-resume.ts: An end Claude read that is before its start is saved, and the import window can't change it. Read from the code, not run. · seen on T-0028
- 2027-01-01 src/work/read-resume.ts: With names needing to stand as whole words (A3), a name in a résumé written without spaces (Japanese, Chinese) is likely to be left out. Read from the code, not run. · seen on T-0028
- 2027-01-01 src/screens/proof/import-resume.tsx: The month box settings are now written here and in place-form.tsx, which was out of scope. · seen on T-0028
- 2027-01-01 `left_out_lines` doesn't keep `worded`, so a line Claude worded, left out and put back is treated as the person's own. Fixing it needs a new migration. · seen on T-0030
- 2027-01-01 "Start again from my facts" drops the words kept for left-out lines. It only asks first when a line still on the page is worded differently from its fact. · seen on T-0030
- 2027-01-01 `src/work/bridge.ts`: `prettier --check` fails on this file, which this card doesn't touch, so `pnpm check` would stop at its format step. · seen on T-0038
- 2027-01-01 extension/panel.js (`showResult`): "I sent it" is hidden while any asked question is unanswered, so someone who leaves an unreadable one for the page only gets it after the form is gone and the panel looks again. · seen on T-0039
- 2027-01-01 src-tauri/src/lib.rs (`replace_key_and_delete_copies`): if saving the new extension key fails, no older copy is tried, and by reading, the bridge keeps accepting the old key until the app is quit. Read from the code, not run. · seen on T-0032
- 2027-01-01 src/domain/compose.ts: a single "+" with no space or name after it (`AWS+, Redis`, or `AWS+` at the end of a line) still doesn't name AWS. Read from the code, not run. · seen on T-0031
- 2027-01-01 src/screens/jobs/headline.ts and jobs-screen.tsx: a closed job with a yes is now in the list, so the headline (“Eleven open jobs”) and “other open jobs” count it as open. Counting only jobs that aren’t `closed` would fix it. Read from the code, not run. · seen on T-0034
- 2027-01-01 src/screens/jobs/found-row.tsx: if a job from the latest look closes after a yes, its row under the new jobs doesn’t say it has closed. Read from the code, not run. · seen on T-0034
- 2027-01-01 src/screens/jobs/where-it-looked.tsx: "Where it looked" counts a checked company that is no longer followed under "Companies you follow". Read from the code, not run. · seen on T-0040
- 2027-01-01 src/data/boards.ts (`unfollowedBoardsWithOpenJobs`): when the only open job of a company no longer followed drops off its page by mistake, it closes and the company isn't checked again, so the job never reopens. This follows A2 as written. Read from the code, not run. · seen on T-0040
- 2027-01-01 `src/screens/learn/learn-screen.test.tsx` ("lists the steps by week, and keeps a tick") failed once in a full `pnpm test` run, then passed alone and in the next full run. It looks timing-dependent. · seen on T-0041
