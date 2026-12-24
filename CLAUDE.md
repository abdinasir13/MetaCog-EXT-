# MetaCog

A Chromium extension that shows open tabs as a graph, grouped into tasks by meaning. It's built in slices, in the order in spec 4.9. Merged pull requests show which are done.

## Map

| Read | For |
|---|---|
| [docs/product-spec-v1.md](docs/product-spec-v1.md) | What to build, in what order, and how it's accepted. Both the spec and the plan |
| [GLOSSARY.md](GLOSSARY.md) | The words to use |
| [docs/coding_standard.md](docs/coding_standard.md) | How to write code and tests. **No comments in code** |
| [README.md](README.md) | Loading the build in Chrome |

The spec wins over every other file. If anything contradicts it, say so and ask.

## Code

| Path | Holds |
|---|---|
| `src/` | The extension's code |
| `public/manifest.json` | Permissions and security policy. Copied into `dist/` unchanged |
| `tests/unit/` | Vitest tests. Only `*.test.ts` files in here run |
| `tests/browser/` | Playwright tests of the built extension |
| `tests/bench/` | The 300-tab speed test. `pnpm run bench` runs it |
| `lint/` | This repo's own ESLint rules, and the check that they still report. Files in `lint/canary/` break a rule on purpose |

- **Rules** for closing, keeping, fading, scoring, and building the graph never call `chrome.*` or read the clock. `chrome.*` calls go in one thin layer, and network calls only in the cloud mode code.
- **Background code** can be stopped by Chrome at any moment. Save state as it changes, and never use a 24-hour timer.
- **New page or background script:** add it to `input` in [vite.config.ts](vite.config.ts) as well as the manifest. Vite builds only what's listed there.
- **New rules file:** add it to `coverage.include` in [vite.config.ts](vite.config.ts). Coverage measures only what's listed there.
- **New permission:** give its spec reference. In the same change, update the manifest and the exact lists in `tests/unit/manifest.test.ts` and `tests/browser/newtab.spec.ts`.

The reasons and the remaining rules are in [Structure](docs/coding_standard.md#structure) and [Extension background code](docs/coding_standard.md#extension-background-code).

## Workflow

1. **Read** the slice in spec 4.9, the sections it touches, and its GitHub issue if it has one.
2. **List the acceptance criteria** before editing. If an open question in the spec blocks one, ask.
3. **Branch** from an up-to-date `main`. One slice or fix per branch, in the spec's order. Name it `s1-live-graph` for a slice, or `fix/<topic>` or `docs/<topic>`.
4. **Build** the smallest complete change. For rules and bug fixes, write the failing test first.
5. **Check.** Run targeted tests while working, then follow [Check before done](#check-before-done) on the final code.
6. **Review** the full diff against the spec and the coding standard. Confirm each finding is real before fixing it, then repeat step 5.
7. **Hand over.** List each criterion as met or not met, with the command and its result. Say what you didn't check, and whether CLAUDE.md, the spec, glossary, coding standard, or README needs a change and why.

**Ask first** before adding a dependency or permission, changing the spec or a check, committing, pushing, releasing, or deleting work. For merging, follow [Pull requests](#pull-requests).

**Exception:** the owner's approval of a plan for a slice, fix, or docs change, or their direct request for one, is also approval to commit, push its branch, open its pull request, and merge it once step 6 of [Pull requests](#pull-requests) is met.

**Glossary terms:** only the owner approves them. If a new one is needed, propose it and wait. Don't use it in code until it's approved and in [GLOSSARY.md](GLOSSARY.md).

After S2, stop if accuracy is below 80%.

## Commits

- Start the subject with a verb and a capital letter, with no prefix or full stop: `Skip major Node types updates in Dependabot`.
- Add a body when the reason isn't obvious. Say why, not what.
- Commit only files that belong to the change, and never directly to `main`.

## Pull requests

Changes reach `main` through a pull request with all checks green, apart from the exception in step 3. GitHub can't block a failing merge on this repo's plan, so confirm it yourself.

1. Put the handover in the description, with the reason for any surprising choice. For a slice, show the criteria in a table with evidence, record any result the spec asks for, and add `Closes #<issue>`.
2. Run `gh pr checks <number>`. Every line must say `pass`, apart from the exception in step 3. On Dependabot's pull requests, `claude-review` says `skipping`, which is fine.
3. Read the comment from `claude-review`. `pass` means the review ran on the latest commit, covered every changed file, and reported no problems. It fails if it reported any problem, CONFIRMED or POSSIBLE, or if there's no complete review. Read the log to see which, and say so in your report. Fix each real problem. If you think one is wrong, give the owner your evidence and let them decide. A problem the owner rules wrong leaves the check red. Only the owner can approve merging with it red, and only for that commit. If the pull request changes `claude-code-review.yml`, no review runs, so it always fails.
4. Run `gh run list --branch main --workflow CI --limit 1`. If `main` is failing, fix that first in its own pull request.
5. Merge your own pull request, meaning one you opened under the exception in [Workflow](#workflow), without asking again once step 6 is met. If you didn't open it in this session, it isn't yours, even if you're continuing its work. If the branch only falls behind `main`, don't ask: update it and wait for the checks and review to run again. If the update has conflicts, say which and ask before merging. Never merge any other pull request, including Dependabot's or another Claude Code session's, unless the owner tells you to. After merging, report the link, checks, review, and CI result on `main`.
6. Before any merge, confirm that all of these are true:
   - Every acceptance criterion is met, with evidence in the description. Dependabot's pull requests follow [Dependency updates](#dependency-updates) instead.
   - If it changes the spec, glossary, coding standard, or `CLAUDE.md`, the owner has approved the exact wording, either in the plan or in the pull request.
   - If it changes how a check works, such as a workflow, `.github/scripts/`, the review skill, `lint/`, or a check's settings, the owner has approved the final diff.
   - Every check passes on the latest commit, apart from the exception in step 3, and `main` is green. On Dependabot's pull requests, `claude-review` may say `skipping`.
   - `claude-review` reviewed the latest commit, and every real problem it found is fixed. A Dependabot pull request doesn't need this if every commit is Dependabot's or a merge from `main` that had no conflicts, and `claude-code-review.yml` is unchanged, but say there was no review when you report the merge.
   - The branch is up to date with `main`. If it's only behind, follow step 5 instead of asking.

   If any isn't, say which and ask before merging. Otherwise, run `gh pr merge <number> --merge --match-head-commit <sha>`, then confirm CI passes on `main`. If it fails, tell the owner.

## Dependency updates

Dependabot opens weekly pull requests for npm packages and GitHub Actions. Green checks alone don't make one safe to merge.

- **`@types/node`** stays on the pinned Node's major version. Newer types let `check` pass code that fails on that Node.
- **`typescript`** major updates wait until `typescript-eslint` supports them.
- **GitHub Actions** are pinned to commits in every file in [.github/workflows](.github/workflows). When a commit changes, update the version in its step name too.
- **Node:** change `.node-version`, `engines` in `package.json`, `@types/node`, and the README together.
- **pnpm:** change `packageManager` in `package.json` and the README together.

## Learning from reviews

After each review, follow [Learning from reviews](docs/coding_standard.md#learning-from-reviews) in the coding standard. Lessons about code go there. Lessons about how we work go here, once the owner approves them.

- **Say in the handover which files you reviewed in the full diff.** S1 was merged after a partial review that wasn't mentioned. (Pull request 16)
- **When listing criteria, ask what the screen shows when it's empty.** S1 shipped a blank page that the spec doesn't cover. (Pull request 16)
- **Before removing a worktree, check that it's merged and clean, and that every session using it is closed.** Removing S1's while two sessions were open left a locked folder and sessions without files. (S1 worktree cleanup)

## How to

A command tagged with a slice, such as *(S1)*, arrives with that slice.

### Set up a clone

1. Install the Node version in [.node-version](.node-version) and the pnpm version in [package.json](package.json).
2. Run `pnpm install`.
3. Run `pnpm exec playwright install --no-shell chromium` to download the test browser. Run it again when the Playwright version changes.

### Test while working

- **One unit test file:** run `pnpm exec vitest run <file>`.
- **Browser tests:** run `pnpm run build`, then `pnpm run test:e2e`. They test what's in `dist/`, so an old build gives old results.

### Check before done

1. Run `pnpm run check` for formatting, lint, the lint canary, types, and unit tests.
2. Run `pnpm run build` to build the extension into `dist/`.
3. Run `pnpm run test:e2e` for the browser tests.
4. If drawing, grouping, or tab loading changed, run `pnpm run bench` for the 300-tab speed test.

### When a check fails

- **`check`** stops at the first step that fails. Rerun that step alone with `pnpm run check:format`, `check:lint`, `check:canary`, `check:types`, or `check:unit`. To fix formatting, run `pnpm exec prettier --write <file>`.
- **Browser test:** open its trace in `test-results/`. For a CI run, download `playwright-traces` from the run's page within 7 days.
- **CI:** run `gh run view <run-id> --log-failed`. If it passes locally, compare `node --version` with `.node-version`, because pnpm only warns about a mismatch.
- **Already failing on `main`:** say so, and fix it in its own pull request.

## Never break

- With cloud mode off, no browsing data is sent for grouping. With it on, only titles, addresses, and search text are sent.
- Never read page text or request access to all sites.
- Every open tab is on the graph, except private windows and the extension's own new-tab pages.
- Kept pages stay until their task is deleted.
- No API keys or real browsing data in the repo.
- Never skip or weaken a test, check, or criterion to get a pass.
