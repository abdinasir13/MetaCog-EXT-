# Product spec: MetaCog task graph (v1, browser extension)

> **Status:** Approved by the owner on 2026-12-15. Replaces the version posted as GitHub issue abdinasir13/MetaCog-EXT-#1.
> **Labels:** **[Decision]** = stated or chosen by the owner. **[Confirmed]** = suggested while drafting and approved with this spec. **[Open]** = not decided yet. Unlabeled items in a section follow the label at its top.

## 1. Problem Statement

**[Decision]** Power users, such as developers, researchers, and analysts, work on several unrelated tasks at once. All their tabs end up mixed together in one tab strip, so switching tasks means hunting through unrelated tabs. The core problem is **context switching**, not tab clutter or finding one lost tab.

## 2. Solution

**[Decision]** A browser extension that shows open tabs as a graph, grouped into tasks by meaning. It appears on the new-tab page and as an animated overlay on the current page.

- **Structure:** task → searches → tabs. Tabs that didn't come from a search attach directly to the matching task, or start a new one.
- **Overview first:** users see every task, then open one to see its tabs.
- **Whole-task actions:** close, resume, rename, or delete a task at once.
- **Private by default:** grouping runs on the device. Users can opt in to cloud grouping with their own Claude API key.

v1 tests the idea. A full Electron browser follows only if v1 meets every target in section 5.

## 3. User Stories

1. As a power user, I want my tabs grouped by task, so I can switch tasks without scanning the tab strip.
2. As a power user, I want to select a tab's node and jump to it, even in another window.
3. As a power user, I want to open the graph over my current page, so I can switch without losing my place.
4. As a power user, I want to close a whole task and resume it later, so only current work stays open.
5. As a power user, I want a tab I closed by mistake to stay available for 24 hours.
6. As a power user, I want searches I make from the graph filed under the right task.
7. As a power user, I want to filter the graph to find a tab quickly.
8. As a power user, I want to rename tasks and delete ones I'm done with, with a way to undo a mistake.
9. As a new user, I want to choose between building my graph from the last 7 days and starting fresh.
10. As a privacy-conscious user, I want grouping to stay on my device unless I choose otherwise.

## 4. Implementation Decisions

### 4.1 Platform

- **[Decision]** Extension for Chrome and other Chromium browsers (Edge, Brave, Arc) on Windows, macOS, and Linux.
- **[Decision]** Handles 300+ open tabs.
- **[Confirmed]** Private (incognito) windows never appear on the graph.

### 4.2 Graph

- **[Decision]** One node per open tab, showing the page it's on now. Earlier pages in that tab get no node.
- **[Decision]** Searches on web search engines get their own node. Searches on other sites, such as YouTube or GitHub, don't.
- **[Decision]** Selecting a search node opens its results page again.
- **[Confirmed]** Clicking a link keeps a tab in its task, including when the link opens a new tab. Typing a new address or search groups the tab again.
- **[Confirmed]** A search node disappears once it has no pages left.
- **[Confirmed]** Questions typed into AI assistants don't count as searches.

### 4.3 Grouping and names

- **[Decision]** Grouping is automatic and uses only titles, web addresses, and search text. Page text isn't read.
- **[Decision]** A small on-device model does the grouping.
- **[Decision]** A task is named after its most typical search, and users can rename it.
- **[Decision]** Users can move a tab to another task or to a new one, and join two tasks. Automatic grouping never undoes these changes.
- **[Confirmed]** A task with no searches is named after its most typical page title.
- **[Decision]** When two tasks turn out to be alike, they join into one automatically.
- **[Decision]** When a tab other than a search matches no task, it joins the task of the next tab opened.

### 4.4 Closing, keeping, and deleting

**[Decision]**

| Event | Result |
|---|---|
| You close a tab yourself | It fades, then disappears after 24 hours, even if it was the task's last tab or the task is parked later |
| You use "Close task" | Tabs open at that moment are kept, and the task is parked until you delete it |
| You quit the browser or close a window | **[Confirmed]** Treated like "Close task": the tabs that were open are kept |
| You reopen one page of a parked task | The task becomes active again |
| You delete a parked task | It's deleted right away, with Undo |
| You delete a task with open tabs | It asks first, then closes the tabs, with Undo |

- **[Confirmed]** When a parked task wakes, its other kept pages stay kept.
- **[Confirmed]** Undo lasts 10 seconds. It can reopen tabs but can't restore unsaved typing.
- **[Confirmed]** Deleting a task doesn't erase Chrome's own history.

### 4.5 Search, filter, and overlay

- **[Decision]** The graph has a web search box and a filter that highlights matches and dims the rest.
- **[Decision]** A shortcut opens the graph as an animated overlay on the current page.
- **[Confirmed]** Searches use the browser's default search engine.
- **[Confirmed]** The overlay doesn't request access to all sites. Where Chrome blocks it, the graph opens in a new tab.

### 4.6 First run

- **[Decision]** The extension asks *"Build your graph from your last 7 days of history?"* with **Yes** and **Start fresh**. Imported pages arrive as parked tasks.
- **[Confirmed]** Each imported page gets its own node. With either choice, tabs already open appear on the graph.

### 4.7 Cloud mode

- **[Decision]** Off by default. It uses Claude with each user's own API key.
- **[Confirmed]** It sends only titles, addresses, and search text, and improves grouping only, not names.
- **[Confirmed]** The key is stored only on the user's device. If Claude can't be reached, the on-device model takes over.

### 4.8 Tools

**[Decision]** TypeScript, pnpm, Vite without an extension framework, no interface framework to start, Vitest, Playwright, ESLint and Prettier, and D3-force on canvas (switch only if the 300-tab test fails). The code stays private and unlicensed, and checks must pass before merging to `main`.

### 4.9 Delivery slices

**[Decision]** This order, riskiest first. The criteria for S2–S7 are **[Confirmed]**.

**S0. Foundation.** No product features.

- **F1:** On a clean clone, install and build succeed, and `dist/` contains a Manifest V3 extension.
- **F2:** A browser test loads the extension and finds the placeholder page, 3 runs in a row. A unit test confirms the new-tab override.
- **F3:** One `check` command runs formatting, lint, type check, and unit tests, and fails if any of them fails.
- **F4:** A failing test, type error, lint error, and formatting error are each shown to fail `check`, once, and recorded in the pull request.
- **F5:** CI runs the same checks on Linux for every pull request and every push to `main`. It runs the browser tests too, except on pull requests that change only `*.md` files or `docs/`. A deliberately failing test turns it red.
- **F6:** CI takes 10 minutes or less with a warm cache, and 15 or less without.
- **F7:** The extension requests no permissions. A test checks the exact list, and later slices update it.
- **F8:** Following the README on a clean clone leads to a loaded extension, with no missing steps. Node's version is pinned and the lockfile is committed.

**S1. Live graph of open tabs.** Adds the `tabs` permission. The extension's own new-tab pages aren't shown.

- **E1:** With 5 tabs across 2 windows, the graph shows exactly 5 correctly titled nodes.
- **E2:** Selecting a node activates that tab and focuses its window.
- **E3:** Opening or closing a tab updates the graph within 500 ms, without a reload.
- **E4:** With 300 tabs, the graph is usable within 1 second on the reference computer (median of 5 runs), recorded before merging. Usable means that every task is drawn with its number of tabs and has stopped moving, and opening a task and clicking one of its tabs goes to the right tab. Timing starts when the new tab opens.
- **E5:** The extension makes zero network requests during the browser tests.
- **E6:** Unit tests cover no tabs, one tab, and missing titles.
- **E7:** It merges with all checks passing and no tests skipped or weakened.
- **E8:** Every node can be reached and selected with the keyboard alone, and the focused node is clearly marked.

**S2. Group tabs into tasks.** Also covers the overview, opening a task, search nodes, names, renaming, moving tabs, and joining tasks.

- Every open tab belongs to exactly one task.
- The accuracy score on the made-up sessions is recorded in the pull request.
- A new search is grouped within 2 seconds, and memory stays within 300 MB including the model, with 300 tabs.
- Grouping makes zero network requests.
- Renamed tasks keep their names after a browser restart.
- A moved tab and two joined tasks stay as the user left them, including after a browser restart.
- **Checkpoint:** if accuracy is below 65%, stop and decide what to change before starting S3.

**S3. Close, resume, and delete tasks.** Also covers reopening a page and 24-hour fading.

- At least 1,000 random sessions follow every rule in 4.4.
- With a simulated clock, a tab you closed is present just before 24 hours and gone at 24 hours.
- In a browser test, closing a 4-tab task leaves 0 of its tabs open and 4 kept, and resuming reopens all 4.
- Both delete paths and Undo work, and parked tasks survive a browser restart.

**S4. Search and filter.**

- A related test search joins the expected task, and an unrelated one starts a new task.
- The filter highlights every match and dims everything else.

**S5. Overlay.**

- The shortcut opens the graph on a normal page, and Esc closes it and leaves the page unchanged.
- On a blocked page, the graph opens in a new tab.
- The extension still doesn't request access to all sites.
- Animations are reduced when the user's system asks for that.

**S6. 7-day history import.**

- **Yes** imports only pages from the last 7 days, as parked tasks.
- **Start fresh** reads no history.

**S7. Cloud mode.**

- With it off, nothing is sent to Claude.
- With it on, only titles, addresses, and search text are sent.
- A wrong key or lost connection falls back to on-device grouping.
- Removing the key erases it from the device.

**S8. Tester trial.** All five targets in section 5 are measured.

## 5. Testing Decisions

**[Decision]**

- **Rules and score calculation:** unit tests plus property-based tests (thousands of random sessions), on every change.
- **Functionality:** browser tests with the real extension in Chromium, on every change except pull requests that change only `*.md` files or `docs/`.
- **Accuracy:** made-up labeled sessions on every change. Testers' real sessions, labeled by the testers, decide the final score.
- **Speed:** the 300-tab test runs on demand.

**[Decision]** v1 is done when all five targets pass:

| # | Target | Checked by |
|---|---|---|
| D1 | At least 65% of pages in the correct task, before the user fixes any | Testers' real labeled sessions |
| D2 | Graph usable within 1 second with 300 tabs | Scripted speed test |
| D3 | Background work within about 300 MB of memory, and a new search grouped within 2 seconds | Measured during the D2 test |
| D4 | With cloud mode off, zero browsing data sent for grouping | Network capture |
| D5 | At least 5 testers, with at least 4 still using it after 2 weeks | Check-in on day 14 |

**[Confirmed]**

- At least 10 made-up sessions and one real session per tester, with about 50 pages each.
- Each real task is matched to one group, and pages outside that group count as wrong.
- D1 is the average across real sessions with cloud mode off. Testers share only their scores.
- The model's memory counts toward D3.

**[Decision]** Speed and memory targets are measured on the reference computer:

| Part | Value |
|---|---|
| Model | Lenovo ThinkPad X260 (20F5000JAD) |
| Processor | Intel Core i7-6600U, 2 cores, 4 threads |
| Memory | 16 GB, 2133 MHz |
| Graphics | Intel HD Graphics 520 |
| Storage | 512 GB SATA SSD (SanDisk SD7SB7S512G1001) |
| Screen | 1366 × 768, 60 Hz |
| System | Windows 10 Pro 22H2, build 19045 |
| Test conditions | Plugged in, Balanced power plan, Playwright's Chromium in a visible window |

## 6. Out of Scope

**[Decision]** Not in v1:

- The Electron browser, mobile, Firefox, and Safari
- Syncing across devices and sharing tasks
- Changes to the regular tab strip
- Splitting a task in one step
- Reading page text
- AI-written task names
- Custom task colors, backgrounds, and dragging tasks
- Formal proofs in Lean

A Chrome Web Store listing and the owner's own daily use aren't required for v1.

## 7. Further Notes

### Terms

| Term | Meaning |
|---|---|
| **Task** | A group of related searches and tabs. Replaces "cluster" |
| **Node** | The mark on the graph for one task, search, or page. Replaces "dot" |
| **Active task** | A task that isn't parked |
| **Parked task** | A task closed with "Close task" or created by the history import |
| **Faded page** | A tab you closed yourself less than 24 hours ago |
| **Kept page** | A page saved in a task by "Close task" or the import, with no time limit |
| **Overview** | The view of all tasks |
| **Overlay** | The graph shown on top of the current page |

### Resolved decisions

- **Open questions 1–7 from the previous version:** pages without a search, which searches count, closing the last tab, tabs closed before their task, delete confirmation, what cloud mode sends, and who labels the accuracy tests.
- **Open question 8 from the previous version:** resolved, by the on-device model below.
- **O1–O12:** all resolved, as listed in 4.8 and section 5. The default branch is `main`.
- **Merge protection (was open question 8 in this version):** GitHub can't enforce checks on this private repo without a paid plan, so they're confirmed by hand before each merge.
- **Reference computer (was open question 4 in this version):** the owner's ThinkPad X260, described in section 5.
- **On-device model (was open question 3 in this version):** `gte-small`, the most accurate of five candidates on the tuning sessions. Its files take 35 MB, and it used about 170 MB of memory when tested outside Chrome.

**Accepted tradeoffs:**

- Closing a task's tabs one by one loses the task after 24 hours.
- About a third of pages may start in the wrong task, especially pages with vague titles. Users can move them.

### Open questions

**[Open]**

1. **Large resumes.** Should resuming a task with dozens of pages ask first? A week of imported history could make some tasks very large.
2. **Resume and faded pages.** Does "Resume task" also reopen pages that are still fading?
3. **Overlay shortcut.** Ctrl+G is already "find next" in Chrome.
4. **Tester installs.** How testers get the extension and its updates without a Web Store listing.
5. **Arc.** It may not let extensions replace its new-tab page, so this needs checking.

### Contradictions

**Fixed in this version:**

- "The graph lives only on the new-tab page" conflicted with the overlay.
- Comparing "page content" conflicted with minimal permissions and is now titles, addresses, and searches.
- "Tab" and "page" were used as if they meant the same thing.
- "No browsing data leaves the device" ignored web searches, so the promise now covers grouping.
- Automatic naming would have needed a model too large for the memory limit.
- "Start fresh" meant an empty graph, but open tabs always appear.
- The reference computer could be chosen as late as D2, but S1 needs it. It's now due during S1.

**Still unresolved:** the previous version says Resume reopens *kept* pages, but the mockup also reopens faded ones (open question 2).
