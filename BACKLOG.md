# Backlog

Two lists. I order "Next up". Sessions park into their card's "Parked" and never edit this file; the merger appends those lines to "Parked" here on the integration branch.

## Next up

Ordered. The top line becomes the next `CARD.md`. One line each, as `1. <what> · from <spec section, issue or parked line>`.

1. Update `rusqlite` to 0.41 or later, which brings the repaired SQLite, and take `--ignore RUSTSEC-2026-0459` out of `.github/workflows/ci.yml` · from the package scan of the Rust half (RUSTSEC-2026-0459, medium)
2. Update `zbus` to 5.19.3 in `src-tauri/Cargo.lock`, and take `--ignore RUSTSEC-2026-0752` out of `.github/workflows/ci.yml` · from the package scan of the Rust half (RUSTSEC-2026-0752, medium)

## Parked

Anything noticed while working on something else. One line, no fixing.
Format: `- YYYY-MM-DD [product|tool|checklist] <what> · seen on T-NNNN · <file or command>`
A `[checklist]` line proposes a line for `CHECKLIST.md`.
- 2026-12-31 The Lever and Ashby pay values (`per-year-salary`, `1 YEAR`, `currencyCode`) need checking against a real reply from each board; if wrong, pay shows as unknown. · seen on T-0006
- 2026-12-31 [tool] WebFetch is denied to the builder, so board docs can't be checked during a build. · seen on T-0006
- 2026-12-31 src/work/build-guide.ts: the words of the project, the steps and the review questions aren't checked for a book, course or website that wasn't looked up; only the prompt asks Claude not to name one. · seen on T-0014
- 2026-12-31 The marks for how asks stand are styled twice, in src/screens/today/job-tabs.module.css and src/screens/jobs/jobs.module.css; make them one part in src/ui. · seen on T-0008
- 2026-12-31 Claude's question history and application events have no time limit; they stay until everything is erased. · seen on T-0012
- 2026-12-31 [tool] `scripts/shots.mjs` reads its folder from a variable named after another project. · seen on Applied
- 2026-12-31 [tool] `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` needs approval in the builder, so Rust formatting wasn't checked. · seen on T-0018
- 2026-12-31 An application approved or filled with an empty résumé before this change still offers "Open their form" and "I sent it". Read from the code, not run. · seen on T-0021
- 2027-01-01 src/work/read-resume.ts: With names needing to stand as whole words (A3), a name in a résumé written without spaces (Japanese, Chinese) is likely to be left out. Read from the code, not run. · seen on T-0028
- 2027-01-01 extension/panel.js (`showResult`): "I sent it" is hidden while any asked question is unanswered, so someone who leaves an unreadable one for the page only gets it after the form is gone and the panel looks again. · seen on T-0039
- 2027-01-01 src-tauri/src/lib.rs (`replace_key_and_delete_copies`): if saving the new extension key fails, no older copy is tried, and by reading, the bridge keeps accepting the old key until the app is quit. Read from the code, not run. · seen on T-0032
- 2027-01-01 src/domain/compose.ts: a single "+" with no space or name after it (`AWS+, Redis`, or `AWS+` at the end of a line) still doesn't name AWS. Read from the code, not run. · seen on T-0031
- 2027-01-01 [product] Applied and its sheet list every answer an application kept as given to the employer, also one that was held back and so never went into the form. Read from the code, not run. · seen on fix/tester-findings · src/data/sheet.ts (`givenAnswers`), src/screens/applied/from-you.tsx
- 2027-01-02 src/domain/compose.ts: a single "+" right before a quote mark, a slash or a dash ("AWS+", AWS+/Redis) still doesn't name AWS. Read from the code, not run. · seen on T-0044
- 2027-01-02 src/data/boards.ts (`unfollowedBoardsWithOpenJobs`): for a company no longer followed, a job held closed because of another copy isn't looked at again once it left its page more than a week ago and the company has no other open job, so it isn't offered again after `SAME_FOR_DAYS`. Read from the code, not run. · seen on T-0043
- 2027-01-02 src/screens/settings/your-data.tsx:35: when only saving the extension's new key fails, the screen still says "older copies may still be on this computer", though they were deleted. It says that for any failure of the command. The reason after it names the key. Left alone because the card puts what the screen shows out of scope. Read from the code, not run. · seen on T-0046
- 2027-01-02 extension/panel.js (`look`): with no question left, coming back to the tab shows "Ready to fill this in" again, so "I sent it" is gone until the form is filled again or disappears. Read from the code, not run. · seen on T-0045
- 2027-01-02 e2e/extension.spec.ts ("finds a form that sits inside a company's own page"): it relies on the key an earlier test saved, so it also fails whenever a test before it fails. · seen on T-0045
- 2027-01-02 [tool] The guard hook refused test runs for over 20 minutes while another session's vitest was running, browser tests included. · seen on T-0045
- 2027-01-02 src/work/read-resume.ts: Lao, Khmer and Burmese are also written without spaces, and a name in them beside other text still comes back empty. · seen on T-0047
