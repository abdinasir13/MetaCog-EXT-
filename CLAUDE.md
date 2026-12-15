# MetaCog

A Chromium extension that shows open tabs as a graph, grouped into tasks by meaning. It's built in slices, in the order in spec 4.9. Merged pull requests show which are done.

## Map

| Read | For |
|---|---|
| [docs/product-spec-v1.md](docs/product-spec-v1.md) | What to build, in what order, and how it's accepted. Both the spec and the plan |
| [GLOSSARY.md](GLOSSARY.md) | The words to use |
| [docs/coding_standard.md](docs/coding_standard.md) | How to write code and tests. **No comments in code** |
| [README.md](README.md) | Loading the build in Chrome |
| [docs/mockups/](docs/mockups/) | The owner's design scratchpad, for look and feel only. Leave uncommitted changes to it alone |

The spec wins over every other file. If anything contradicts it, say so and ask.

## Code

| Path | Holds |
|---|---|
| `src/` | The extension's code |
| `public/manifest.json` | Permissions and security policy. Copied into `dist/` unchanged |
| `tests/unit/` | Vitest tests. Only `*.test.ts` files in here run |
| `tests/browser/` | Playwright tests of the built extension |
| `lint/` | This repo's own ESLint rules |

- **Rules** for closing, keeping, fading, scoring, and building the graph never call `chrome.*` or read the clock. `chrome.*` calls go in one thin layer, and network calls only in the cloud mode code.
- **Background code** can be stopped by Chrome at any moment. Save state as it changes, and never use a 24-hour timer.
- **New page or background script:** add it to `input` in [vite.config.ts](vite.config.ts) as well as the manifest. Vite builds only what's listed there.
- **New permission:** give its spec reference. In the same change, update the manifest and the exact lists in `tests/unit/manifest.test.ts` and `tests/browser/newtab.spec.ts`.

The reasons and the remaining rules are in [Structure](docs/coding_standard.md#structure) and [Extension background code](docs/coding_standard.md#extension-background-code).

## Workflow

1. **Read** the slice in spec 4.9, the sections it touches, and its GitHub issue if it has one.
2. **List the acceptance criteria** before editing. If an open question in the spec blocks one, ask.
3. **Branch** from an up-to-date `main`. One slice or fix per branch, in the spec's order.
4. **Build** the smallest complete change. For rules and bug fixes, write the failing test first.
5. **Check.** Run targeted tests while working, then follow [Check before done](#check-before-done) on the final code.
6. **Review** the full diff against the spec and the coding standard. Confirm each finding is real before fixing it, then repeat step 5.
7. **Hand over.** List each criterion as met or not met, with the command and its result. Say what you didn't check, and whether CLAUDE.md, the spec, glossary, coding standard, or README needs a change and why.

**Ask first** before adding a dependency or permission, changing the spec or a check, committing, pushing, merging, releasing, or deleting work.

**Exception:** once the owner approves the plan for a slice, fix, or docs change, commit, push its branch, and open its pull request without asking. Still ask before merging.

**Glossary terms:** only the owner approves them. If a new one is needed, propose it and wait. Don't use it in code until it's approved and in [GLOSSARY.md](GLOSSARY.md).

After S2, stop if accuracy is below 80%.

## Pull requests

Changes reach `main` through a pull request with all checks green. GitHub can't block a failing merge on this repo's plan, so confirm it yourself.

1. Put the handover in the description, with the reason for any surprising choice. For a slice, show the criteria in a table with evidence, record any result the spec asks for, and add `Closes #<issue>`.
2. Run `gh pr checks <number>`. Every line must say `pass`.
3. Run `gh run list --branch main --workflow CI --limit 1`. If `main` is failing, fix that first in its own pull request.
4. Ask before merging.

## Dependency updates

Dependabot opens weekly pull requests for npm packages and GitHub Actions. Green checks alone don't make one safe to merge.

- **`@types/node`** stays on the pinned Node's major version. Newer types let `check` pass code that fails on that Node.
- **`typescript`** major updates wait until `typescript-eslint` supports them.
- **GitHub Actions** are pinned to commits in [ci.yml](.github/workflows/ci.yml). When a commit changes, update the version in its step name too.
- **Node:** change `.node-version`, `engines` in `package.json`, `@types/node`, and the README together.
- **pnpm:** change `packageManager` in `package.json` and the README together.

## Learning from reviews

After each review, follow [Learning from reviews](docs/coding_standard.md#learning-from-reviews) in the coding standard. Lessons about code go there. Lessons about how we work go here, once the owner approves them. None yet.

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

1. Run `pnpm run check` for formatting, lint, types, and unit tests.
2. Run `pnpm run build` to build the extension into `dist/`.
3. Run `pnpm run test:e2e` for the browser tests.
4. If drawing, grouping, or tab loading changed, run `pnpm run bench` *(S1)* for the 300-tab speed test.

### When a check fails

- **`check`** stops at the first step that fails. Rerun that step alone with `pnpm run check:format`, `check:lint`, `check:types`, or `check:unit`. To fix formatting, run `pnpm exec prettier --write <file>`.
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
