# Coding standard

How to write code in this repo. [product-spec-v1.md](product-spec-v1.md) says what to build.

Prettier decides formatting and ESLint decides lint questions, so neither is repeated here. This file covers what those tools can't check.

## Names

- Use the words in [GLOSSARY.md](../GLOSSARY.md): `task`, never `cluster`; `parked`, never `archived`.
- Say what a thing is or does. Avoid `data`, `info`, `manager`, and `utils`.
- Put units in names: `closedAtMs`, `memoryLimitMb`.

## TypeScript

- Use strict mode. Don't use `any`, `@ts-ignore`, or a cast to silence an error. Fix the type.
- Model states as a union, so impossible combinations can't be written. A faded page has a closing time, and an open one doesn't.
- Handle every case of a union. A new state should cause a type error wherever it isn't handled.
- Check data from outside the code before using it: saved data, messages, and Claude's replies.

## Structure

- **Keep rules separate from the browser.** Rules live in `src/domain/`. They take data in, return data, and never use Chrome, the page, the clock, storage, or the network. Lint enforces this.
- **Pass the time in.** Rules take the current time as an argument and never read the clock, so tests can simulate 24 hours.
- **Keep `chrome.*` calls in one thin layer.** This makes the rules testable and the later Electron version easier.
- **Keep all network calls in the cloud mode code.** Nothing else in the extension makes requests.
- Don't add an abstraction, option, or setting until a slice needs it.
- Ask before adding a dependency.

## Extension background code

Chrome can stop the background code at any moment.

- Save state as it changes. Don't rely on variables surviving.
- Save *when* a tab was closed and compare times later. Never use a 24-hour timer.
- Register event listeners at the top level, so they're ready when Chrome restarts the code.
- Expect events to arrive twice, out of order, or from two windows at once.

## Privacy and safety

- Never log titles, addresses, searches, or the API key, including in error messages.
- Treat titles and addresses as untrusted. Show them as text, never as HTML.
- A new permission needs a spec reference and an update to the permissions test in the same change.

## Graph

- Redraw only when something changes. Don't keep animating an idle graph.
- Respect the system's reduced-motion setting.
- Check drawing changes against the 300-tab speed test.

## Errors

- Never swallow an error. Handle it, or let it surface.
- If cloud mode fails, fall back to the on-device model (spec 4.7).
- Error messages say what happened and what to do next.

## Tests

| Testing | With |
|---|---|
| Rules and score calculation | Unit and property-based tests (Vitest) |
| What the user sees and does | Browser tests with the real extension (Playwright) |
| Grouping accuracy | Labeled sessions |
| Speed and memory | On-demand tests on the reference computer |

- Name a test after the behavior: "a tab closed by the user is gone at 24 hours".
- Test behavior, not implementation. Don't call a function that's exported only for tests, and don't copy numbers that are hidden in the code.
- Act and assert in the test itself. A helper never calls the code being tested and never checks a result.
- Make each test a complete specification. Everything needed to understand the rule is inside it, including the values that matter.
- Use helper functions only to build test objects faster. The test passes in the values that matter, and the helper fills in the rest.
- The one exception is the automatic check after every browser test that MetaCog contacted no other site and wasn't turned off.
- Start a bug fix with a test that fails.
- Test boundaries: just before and exactly at 24 hours, no tabs, one tab, 300 tabs.
- Use a simulated clock. Never wait for real time to pass.
- When a property-based test fails, keep the failing example as a regular test.
- Don't mock the code being tested.
- Never skip or loosen a test to get a pass.
- Use made-up browsing data only.

## No comments

Don't write comments in code, including commented-out code and TODOs.

- If code needs explaining, rename things, split a function, or use a clearer type.
- Put the expected behavior in a test name.
- Put the reason for a surprising choice in the pull request, or in the spec if it changes behavior.
- Report unfinished work at handover instead of leaving a TODO.

## Learning from reviews

1. Learn only from findings that were proven or came from the owner.
2. Fix the cause, and add a test that fails without the fix.
3. If it could happen again, prevent it with a test, type, or lint rule. If no tool can catch it, improve an existing rule or add a lesson below.
4. Get the owner's approval before changing a rule or adding a lesson.
5. Remove a lesson once a tool enforces it.

Lessons about how we work, not about code, go in [CLAUDE.md](../CLAUDE.md).

### Lessons

Format: **What to do.** What went wrong without it. (Pull request or review)

- **Start a speed test's clock at the event the extension responds to.** The E3 test failed on Chrome's loading time. (Pull request 16)
- **Break new logic on purpose to check that its tests fail.** The first tests for four split functions missed 5 of 54 breaks. (Pull requests 46 and 47)
- **Before moving code, test what it does now and run those tests on the old code.** Resizing, the pointer leaving, arrow-key directions, and the ring disappearing had no tests. (Pull request 47)
- **Run the speed test 10 times in a row after changing it or its helpers.** It failed 4 of 10 runs for reasons other than speed, so one pass proved little. (Pull request 75)
- **Give a random test of long lists the `stopSimplifyingAfterFiveSeconds` plugin.** Without a cap, a failure past 300 tabs was still being simplified after 4 minutes, which would have hung CI. The 5 seconds start at the first failure, because a cap on the whole test failed correct code on a busy computer. (Pull request 77 and issue 88)
