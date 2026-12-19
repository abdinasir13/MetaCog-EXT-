---
name: review
description: Review a pull request or the current branch against its ticket, the spec, and the coding standard, without changing files.
argument-hint: "[pull request number]"
disable-model-invocation: true
---

Review this change as if someone else wrote it: $ARGUMENTS

A number means that pull request. Nothing means the current branch, including uncommitted work.

Judge the change only by what's in the files, the ticket, and the pull request. If you wrote it earlier in this session, your memory of why it's right isn't evidence.

Leave files, branches, commits, and GitHub as you found them, and put every finding in your reply. The only exception is the temporary work in step 4, which you delete.

## 1. Read the rules

- [Spec](../../../docs/product-spec-v1.md): section 4.9 for the slice and its criteria, and every section the change touches. It wins over every other file.
- [Coding standard](../../../docs/coding_standard.md): all of it, including the lessons at the end.
- [Glossary](../../../GLOSSARY.md): all of it.
- **The ticket:** find the issue number in the pull request description (`gh pr view <number>`), the commit messages, or the branch name, then run `gh issue view <issue> --comments`. Tickets for slices point to the spec for their criteria.

If the change names no ticket, say so in the report. Review it against the slice it names, or else its stated purpose.

## 2. Read the change

**Pull request:**

1. Run `gh pr diff <number>`.
2. Run `git fetch origin pull/<number>/head`, then read each file with `git show FETCH_HEAD:<path>`. The files on disk may be from another branch.

**Current branch:**

1. Run `git fetch origin main`, then `git rev-list --count main..origin/main`. Above 0 means local `main` is behind, so the diff can include work that's already merged. Use `git diff $(git merge-base origin/main HEAD)` instead, and say so in the report.
2. Otherwise, run `git diff main`.
3. Run `git status --short`. The diff leaves out untracked files, so read those too.

Read every file the change touches in full, not only the changed lines. For a deleted file, read the old version. For generated files such as `pnpm-lock.yaml`, the diff is enough.

## 3. Check

Answer every question before reporting:

1. **Ticket:** does it do everything the ticket asks, and nothing else?
2. **Proof:** for each acceptance criterion, which test would fail if it broke, or which recorded result shows it was met? A criterion with neither isn't proven.
3. **Standard:** does it break a rule in the coding standard or use a word the glossary rules out? Name the rule.
4. **Failures:** what happens when each outside call fails? Outside calls include `chrome.*`, saved data, messages, the on-device model, and the network. Follow each one to what the user sees.
5. **Tests:** is any test weakened, skipped, renamed, or deleted? Compare the old and new assertions, limits, and timeouts, and check changes to lint, type, test, and CI settings.
6. **Simpler:** could anything be simpler or deleted without losing a criterion?

## 4. Prove

First try to prove each problem wrong by reading the code that calls it and the code it calls. Keep it only if you can say what triggers it and what goes wrong. Leave out matters of taste and anything Prettier or ESLint already catches.

Then run `echo "$GITHUB_ACTIONS"`. If it prints `true`, this is the GitHub workflow: run no proofs, mark every problem POSSIBLE with the code that shows it, and go to step 5.

Otherwise, note what `git status --short`, `git worktree list`, and `ls .claude/worktrees` show. Then, for each problem left:

1. **Choose where to work.** For the current branch, work in this folder. For a pull request, run `git worktree add --detach .claude/worktrees/review-<number> FETCH_HEAD` right after fetching it again, then run `pnpm install --frozen-lockfile` in there. Use that one worktree for every problem.
2. **Write the smallest proof.** Use a command if one shows the problem. Otherwise, add a new test file, `tests/unit/review-proof.test.ts` or `tests/browser/review-proof.spec.ts`, that expects the correct behavior. Leave existing files unedited. Run `pnpm run build` before a browser test.
3. **Run it and read the output.** It has to fail because of the problem, not because of a wrong import, setup, or a mock that causes the failure itself.
4. **Mark the problem:**
   - **CONFIRMED:** the proof failed for the reason you gave. The evidence is the command and the line of output that shows it.
   - **POSSIBLE:** you couldn't run a proof, or it didn't settle the question. The evidence is the code that shows the problem, and why there's no proof.
   - If the proof shows the code is right, drop the problem.
5. **Delete the proof** before starting the next one, whatever the result.

When all are done, remove the worktree if you made one. Delete its `node_modules` first, because on Windows git leaves that folder behind while reporting success:

1. `node -e "require('fs').rmSync('.claude/worktrees/review-<number>/node_modules', { recursive: true, force: true })"`
2. `git worktree remove --force .claude/worktrees/review-<number>`

Then run the same three commands again. Their output must match what you noted. If it doesn't, remove only what you added, and report anything left over.

## 5. Report

List the problems worst first. A POSSIBLE problem can rank above a CONFIRMED one if it would do more harm.

> **1. CONFIRMED `path/to/file.ts:42`: the problem in one sentence.**
> How it fails: what triggers it, and what goes wrong.
> Evidence: the command and the output that proves it, or the code and why it couldn't be proven.
> Rule: the criterion, coding standard rule, or spec section it breaks, if there is one.

If there are none, say "No real problems found."

End with:

- **Criteria:** each one as proven or not proven, with the test or result.
- **Reviewed:** the files you read in full, and anything you couldn't check. Say which proofs you ran, that they're deleted, and that you didn't run the full test suite.
