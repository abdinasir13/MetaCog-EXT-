# Proof candidates

> **Draft, 2026-12-27, for commit `4848608`.** Nothing here is proven yet, and there is no Lean code.
> [Spec section 6](docs/product-spec-v1.md#6-out-of-scope) puts formal proofs in Lean out of scope for v1, so the owner must change the spec before proof work starts. [Issue 84](https://github.com/abdinasir13/MetaCog-EXT-/issues/84) tracks the four ranked claims.

Each row is a claim that is either true or false. Measures, such as the accuracy score itself, can't be proven, so they aren't listed.

- **`pending`** means that the claim held in every case tried, but has no proof.
- **Rank** weighs how much harm a false claim would do against how well tests already cover it.
- The owner picked the ranked claims on 2026-12-27. The other five are under [Not picked](#not-picked).

## Ranked claims

| Rank | Claim | Code | Lean difficulty | Status |
|---|---|---|---|---|
| 1 | **No overlap:** two runs are never in progress at once | [`oneAtATime`](src/scheduling.ts#L1) | Medium | `pending` |
| 2 | **No missing tabs:** every tab gets exactly one node, except the browser's new-tab page and MetaCog's own | [`buildGraph`](src/domain/graph.ts#L12) | Easy | `pending` |
| 3 | **Every node reachable:** pressing the right arrow repeatedly visits every node | [`nextNode`](src/domain/focus.ts#L7) | Medium | `pending` |
| 4 | **Titles fit:** a shortened title is never wider than its space | [`fitTitle`](src/domain/title.ts#L8) | Easy | `pending` |

## Details

"Tried" counts the cases run on 2026-12-27 with throwaway scripts outside the repo. They found no counterexample to any ranked or unpicked claim.

### 1. No overlap

- **Why it matters:** two reads of the open tabs at once could show an old list over a new one.
- **Assumes:** nothing extra.
- **Tests today:** all 5,460 sequences of up to 6 events (a request, a run finishing, a run failing, or a pause), and two examples, with requests during a run and during a failed one.
- **Tried:** the same sequences, plus a run that requests itself.

### 2. No missing tabs

- **Why it matters:** "every open tab is on the graph" is a rule in [CLAUDE.md](CLAUDE.md#never-break).
- **Assumes:** the list from Chrome is complete. `toOpenTabs` leaves out tabs without an ID, and the manifest keeps private windows out. Neither is part of this claim.
- **Tests today:** random lists of up to 400 tabs. A proof would add little.
- **Tried:** 20,000 cases, including repeated IDs and websites named `newtab`. Those got no node before pull request 83.

### 3. Every node reachable

- **Why it matters:** it supports S1's keyboard criterion, E8.
- **Assumes:** node IDs are unique, and the graph doesn't change between key presses. With a repeated ID, the arrow can get stuck.
- **Tests today:** random graphs of up to 60 nodes, using all four arrows together on tabs, and the right arrow alone on a mix of tasks, searches, and tabs.
- **Tried:** 40,000 cases with the right arrow alone, half of them with `NaN` or infinite positions and row heights. Run again on 2027-01-01, after issue 101 changed how nodes are split into rows, and on 2027-01-02 with a mix of tasks, searches, and tabs, after issue 64 added them.

### 4. Titles fit

- **Why it matters:** a title that's too wide would cover other nodes.
- **Assumes:** the width isn't negative, empty text has no width, and the same text always measures the same.
- **Tests today:** 1,000 random titles of up to 600 characters, with random spaces and text widths that don't grow with the text, and ten examples.
- **Tried:** 40,000 cases, half of them with random widths that didn't grow with the text. Run again on 2027-01-01, after issue 87 changed how titles over 500 characters are cut.
- **Not claimed:** that the result is the *longest* title that fits. That also needs longer text to never be narrower.

## Not picked

These also held in every case tried, but no proof is planned. `accuracy.ts`, `grouping.ts`, and `session.ts` aren't used by the extension yet.

| Claim | Code | Lean difficulty |
|---|---|---|
| **One task per tab:** every tab ends up in exactly one task | [`groupTabs`](src/domain/grouping.ts#L5) | Easy |
| **Best matching:** no other one-to-one matching of real tasks to tasks gets more pages correct | [`matchTasks`](src/domain/accuracy.ts#L26) | Hard |
| **No request lost:** a run starts after every request, even if an earlier run fails | [`oneAtATime`](src/scheduling.ts#L1) | Medium |
| **Nodes stay in the grid:** no node is placed outside the grid's edges | [`spreadOut`](src/domain/layout.ts#L134) | Easy |
| **No link loops:** following links back always ends at a page that wasn't opened by a link | [`parseSession`](src/domain/session.ts#L10) | Easy |

### One task per tab

- **Why it matters:** it's an S2 acceptance criterion.
- **Assumes:** tab IDs are unique. If one repeats, each copy is still placed once, but the same ID can be in two tasks.
- **Tests today:** 3,000 random sessions of up to 60 tabs, including similarities of `NaN`.
- **Tried:** 30,000 cases, with `NaN` and infinite similarities and limits, and repeated IDs.

### Best matching

- **Why it matters:** a worse matching would make the score too low, which could wrongly stop work at the 65% checkpoint. A proof wouldn't show that grouping is accurate.
- **Assumes:** at least one page (otherwise it throws), and whole-number page counts small enough for JS to hold exactly (below 2^53). With 300 pages, the largest number is about 90,000.
- **Tests today:** 2,000 random sessions of up to 20 pages and 5 tasks, compared with every possible matching.
- **Tried:** 23,629 cases of up to 7 by 7 tasks.
- **Also to prove:** the loop ends. It adds to the list it's looping over, so that isn't obvious.

### No request lost

- **Why it matters:** a lost request leaves the graph out of date until the next tab change.
- **Assumes:** every run finishes or fails. If one never ends, every later request waits forever.
- **Tests today:** the same sequences as "No overlap", and three examples, with requests during a run, during a failed run, and after one.
- **Tried:** the same sequences as "No overlap". Before pull request 82, 826 of them lost a request.

### Nodes stay in the grid

- **Why it matters:** a node outside the graph couldn't be seen or clicked.
- **Assumes:** the grid has at least one column and row, and D3 never returns `NaN`. `gridFor` met the first in 200,000 random sizes. A `NaN` position goes in and comes out as `NaN`.
- **Tests today:** random graphs of up to 60 nodes in windows from 300 by 200 pixels, plus one example of nodes outside the grid.
- **Tried:** 3,000 cases, with positions up to 1e300.
- **Not claimed:** that the node is on the screen. In a window smaller than its margins, it isn't.

### No link loops

- **Why it matters:** code that follows a session's links would never finish on a loop.
- **Assumes:** `parseSession` accepted the file.
- **Tests today:** six wrong `fromPage` values are rejected, and so is one on a page that was not opened by a link. Nothing random.
- **Tried:** 40,000 random files, of which 9,571 were accepted.

## Claim that failed

**Moving a point to the grid and back gives the same point.** This is false, so it can't be proven. About a third of points change, by less than a trillionth of a pixel. That is normal rounding and harmless.

## What a proof would cover

- Lean would check a model of each function written by hand, not the TypeScript itself. Each proof also needs a test that the model and the real function give the same results.
- Drawing, input, node buttons, `chrome.*` calls, and the D3 simulation were left out because they aren't pure rules.
