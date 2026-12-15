# Product spec: MetaCog graph new-tab page (v1, browser extension)

> **Status:** §1–§9 and the delivery plan in §11 are approved. Open questions (§10) and open decisions O1–O7 and O9–O12 (§11) are still undecided. Posted as GitHub issue abdinasir13/MetaCog-EXT-#1.
> **Labels in this doc:** **[Decision]** = stated by the product owner. **[Confirmed assumption]** = proposed during the interview and approved by the owner. **[Open]** = not decided yet; must be settled before or during build.

## 1. Summary

A browser extension that replaces the new-tab page with an interactive graph of the user's browsing, similar to Obsidian's graph view. Searches are the hubs, the pages opened from them branch off, and searches that are related by meaning are grouped into clusters, one per task. Unrelated searches form their own clusters. From the graph, the user can jump between, close, resume, and search within whole tasks instead of hunting through a tab strip.

v1 is an extension that validates the idea. A full Electron browser follows only if v1 meets the targets in §8.

## 2. Problem

**[Decision]** Power users juggle several unrelated tasks at once, for example a bug fix, a trip, and a purchase. All of their tabs end up mixed together in one tab strip, so switching tasks means searching through unrelated tabs. The core problem is **context switching**, not finding single tabs or tab clutter as such.

## 3. Users

**[Decision]** Power users who routinely keep many tabs open across several concurrent tasks (developers, researchers, analysts). They are assumed to be privacy-conscious.

## 4. Platform and phasing

- **[Decision]** v1 is a browser extension that overrides the new-tab page.
- **[Confirmed assumption]** It targets Chrome and other Chromium-based browsers (Edge, Brave, Arc) on Windows, macOS, and Linux. Firefox and Safari are out of scope.
- **[Decision]** Phase 2 is an Electron browser, started only after v1 meets every target in §8.
- **[Decision]** v1 handles **300+** open tabs smoothly. See D2 and D3 in §8.

## 5. The graph model

**[Decision]** Searches are the hubs, pages branch off them, and closed pages stay visible as history (option "2 + 4" from the mockups).

| Element | Representation |
|---|---|
| Search | Large node, the hub of its branch |
| Page opened from a search | Small node linked to that search |
| Open page | Solid node |
| Page closed individually, within 24 hours of closing | Faded, dashed node |
| Cluster (task) | Group of related searches with an editable name |
| Parked task | **[Confirmed assumption]** A cluster closed with "Close task" (action 3) or created by the history import, shown grayed out. What happens when a cluster's last tab is closed individually is open question 3 (§10). |

### 5.1 Clustering

- **[Decision]** Clustering is automatic and based on meaning: searches and page content are compared semantically. A new search joins the closest related cluster, or starts a new cluster if nothing is related.
- **[Confirmed assumption]** v1 has no manual correction (no dragging nodes between clusters, no merging or splitting).
- **[Decision]** Clusters are named automatically, and the user can rename them (action 7).

### 5.2 Where processing happens

- **[Decision]** Processing is on-device by default, using a local model. No browsing data leaves the device.
- **[Decision]** Cloud processing is an optional setting the user must turn on, for better grouping.
- **[Confirmed assumption]** The cloud provider is Claude.

### 5.3 History retention

**[Decision]** Option 1, which treats closing a tab differently from closing a task:

- A page **closed individually** stays faded in the graph for **24 hours**, then disappears.
- Pages in a **task closed as a whole** (action 3) are kept as a **parked task** indefinitely and can be resumed at any time.
- **Imported history** (§5.4) arrives as parked tasks.
- **[Confirmed assumption]** A parked task stays until the user deletes it (action 8).

### 5.4 First run

**[Decision]** On first run, the extension asks *"Build your graph from your last 7 days of history?"*, with the buttons **Yes** and **Start fresh**.
- **Yes:** the last 7 days of history are clustered and arrive as parked tasks. Currently open tabs join active clusters.
- **Start fresh:** the graph starts empty and learns from that point on.

## 6. v1 actions

**[Decision]** All seven actions are required, plus action 8, a **[Confirmed assumption]**.

| # | Action | Behaviour |
|---|---|---|
| 1 | Jump to tab | Clicking an open node switches to that tab. |
| 2 | Reopen history | Clicking a faded or parked node reopens that page, which becomes an open node again. |
| 3 | Close task | Closes every open tab in a cluster. The cluster becomes a parked task. |
| 4 | Resume task | Reopens every kept page in a cluster with one click. |
| 5 | Search from homepage | A search box on the graph page. The result joins the related cluster or starts a new one. |
| 6 | Filter | A filter box that highlights matching searches and pages and dims the rest. |
| 7 | Rename cluster | Edits the auto-generated cluster name. |
| 8 | Delete task | Removes a cluster and its kept history. |

## 7. User stories

- As a power user switching from my bug fix to trip planning, I open a new tab, see my "Japan trip" cluster, and click into its tab directly, without scanning a 100-tab strip.
- As a power user who has finished a task for now, I close the whole task so my tab strip only holds what I'm working on, and I resume it next week with one click.
- As a power user starting something new, I search from the new-tab page, and the browser files the search under the right task, or gives it its own cluster if it's unrelated.
- As a privacy-conscious user, I know my browsing is analysed on my device unless I choose otherwise.

## 8. Definition of done (v1 → Electron gate)

**[Decision]** v1 is done when all of the following pass on the release build:

| # | Criterion | Target | How it's checked |
|---|---|---|---|
| D1 | Clustering accuracy | ≥ **80%** of pages land in the correct cluster | Test set of browsing sessions with known, labelled tasks |
| D2 | Graph load time | Usable within **≤ 1 s** of opening a new tab, with **300** open tabs | Scripted benchmark with 300 tabs |
| D3 | Resource use | Background work **≤ ~300 MB RAM**; a new search is clustered in **≤ 2 s** | Profiling during the D2 benchmark |

**Risk for D3 [Open]:** the on-device model is undecided (open question 8), and many local models need about 300 MB of RAM on their own. Whether the model counts toward the 300 MB limit must be decided with question 8.

**Reference machine for D2 and D3 [Open]:** timing and memory targets are measured on one named reference machine (CPU, RAM, OS, browser version), to be chosen before D2 is measured.
| D4 | Privacy | With cloud off, **zero** browsing data sent off-device | Network capture during a scripted session |
| D5 | Power-user retention | **≥ 5** testers; **≥ 4** still have it installed and in use after **2 weeks** | Tester check-in at day 14 |

Not required for v1: the owner's own daily use and a Chrome Web Store listing.

## 9. Out of scope for v1

**[Confirmed assumption]**
- Syncing across devices or browsers
- Sharing clusters with other people
- Changes to the regular tab strip (the graph lives only on the new-tab page)
- Mobile
- Firefox and Safari
- Manual cluster correction (drag, merge, split)
- The Electron browser (phase 2)

## 10. Open questions

These came up while drafting and were not covered in the interview.

1. **Pages not opened from a search.** Where does a page opened from a typed URL, a bookmark, or a link in another app attach? Does it become its own hub?
2. **Detecting searches.** Which search engines count as a "search"? Only Google, or also Bing, DuckDuckGo, and in-site searches?
3. **Closing the last tab individually.** If a user closes a cluster's last open tab on its own (not with action 3), is the cluster parked, or does it fade away after 24 hours like any single closed tab?
4. **Pages closed before their task was closed.** Under rule §5.3, a page closed individually before its task was closed is deleted after 24 hours, even after the task is parked. Is that intended?
5. **Delete confirmation.** Does action 8 ask for confirmation, and can it be undone?
6. **What cloud mode sends.** Search queries only, or page text too? How is consent shown?
7. **Accuracy test set.** Who builds and labels the test sessions for D1, and how many sessions are enough?
8. **Local model.** Which on-device model is used, and what are its download size and first-run cost?

## 11. Delivery plan **[Decision]**

The owner approved this plan on 2026-12-14. Items marked **[Open]** are still undecided, including O1–O7 and O9–O12. O8 is resolved. The recommendations next to them are not decisions.

S1 builds the first product feature (action 1). The rest of the product work (§5–§8) starts only after S0 and S1 are done.

**Repo state when this plan was written (2026-12-14):** the repo held only this spec, on branch `master`, with no remote. There was no package manifest, build, tests, or CI. Node 24, npm 12, and pnpm 11 were installed locally.

### S0. Foundation slice

**Goal:** a fresh clone can be installed, built, checked, tested, and loaded into Chromium as an extension, and CI runs the same checks. This slice adds no product features.

**Scope**
- A Manifest V3 extension skeleton that overrides the new-tab page with a placeholder.
- No extension permissions in S0. Each permission is added with the slice that needs it (`tabs` in S1, `history` later).
- One documented install command and one `check` command that runs formatting, lint, type check, and unit tests.
- A unit test runner and an end-to-end (E2E) runner that loads the built extension into real Chromium.
- CI that runs `check` and the E2E tests on every push and pull request.
- A README covering setup, commands, and how to load the unpacked extension.
- A pinned Node version and a committed lockfile.

**Acceptance criteria**

| # | Criterion | Measure |
|---|---|---|
| F1 | Reproducible setup | On a clean clone, the documented install and build commands succeed with exit code 0, and `dist/` contains a `manifest.json` with `manifest_version: 3`. |
| F2 | Loadable extension | The E2E smoke test launches Chromium with `dist/` loaded, opens the extension's new-tab page by its own `chrome-extension://` address, and finds the placeholder page's marker element. Passes 3 runs in a row. A unit test asserts that the manifest declares the new-tab override (`chrome_url_overrides.newtab`). |
| F3 | One check command | `check` runs formatting, lint, type check, and unit tests. It exits 0 on the clean tree and non-zero when any of them fails. |
| F4 | The checks actually catch problems | Each of these makes `check` exit non-zero: a failing unit test, a type error, a lint error, and a formatting error. Shown once on a throwaway branch and recorded in the slice's pull request. |
| F5 | CI parity | CI runs the same `check` and E2E commands as local, on Linux, for every push and pull request. A deliberately failing test turns the run red. |
| F6 | CI speed | A full CI run takes 10 minutes or less with a warm dependency cache, and 15 minutes or less without one. |
| F7 | Minimal permissions | The S0 manifest requests no permissions. A unit test asserts the exact set, and each later slice updates that test when it adds a permission. |
| F8 | Docs | A new contributor can follow the README from clone to a loaded extension with no steps left out. Checked by following it on a clean clone. |

**Assumptions**
- The code is hosted on GitHub, in the private repo `abdinasir13/MetaCog-EXT-` (confirmed 2026-12-15). CI runs on GitHub Actions.
- E2E tests run headless Chromium on Linux in CI. Windows is used for local development only.

**Open decisions for S0**

| # | Decision | Options | Recommendation |
|---|---|---|---|
| O1 | Language | TypeScript or JavaScript | TypeScript. The type check is part of `check`. |
| O2 | Package manager | npm or pnpm (both installed) | pnpm |
| O3 | Build tool | Vite plus an extension plugin, esbuild, or a framework such as WXT or Plasmo | Vite, with no extension framework, to keep the Electron port simple |
| O4 | UI approach | No framework, React, Svelte, or Preact | Decide in S1. Graph rendering matters more than the UI framework. |
| O5 | Unit tests | Vitest or Jest | Vitest (matches Vite) |
| O6 | E2E tests | Playwright or Puppeteer | Playwright. It supports loading unpacked Chromium extensions. |
| O7 | Lint and format | ESLint + Prettier, or Biome | Either works. Biome is one tool. |
| O8 | Default branch | Keep `master` or rename to `main` | **Resolved 2026-12-15:** the owner renamed the branch to `main`, which is also GitHub's default branch. |
| O9 | Merge gate | Require CI to pass before merging to the default branch | Yes. Branch protection is a repo setting the owner turns on. |
| O10 | License | Choose one, or keep the repo private and unlicensed | Owner's call |

### S1. First end-to-end feature: live graph of open tabs

**Goal:** prove the setup works end to end, from the extension through the browser APIs to the rendered page and user actions. Use a thin, real piece of the product: version 1's action 1, "Jump to tab," with no clustering yet.

**Scope**
- The new-tab page draws one node per open tab, across all windows, labeled with the tab's title. There are no searches, clusters, history, or AI yet.
- Clicking a node switches to that tab and focuses its window (action 1).
- The graph updates without a reload when tabs are opened, closed, or retitled.
- The extension's own new-tab pages are not drawn as nodes.
- Adds the `tabs` permission, and updates the F7 permissions test to expect it.

**Acceptance criteria**

| # | Criterion | Measure |
|---|---|---|
| E1 | Correct nodes | With N tabs open (E2E with N = 5, across 2 windows), the graph shows exactly N nodes, and their labels match the tab titles. |
| E2 | Jump to tab | In E2E, clicking a node makes that tab the active tab and focuses its window. Checked through the browser's tabs API. |
| E3 | Live updates | In E2E, opening a tab adds a node and closing one removes it, within 500 ms and without reloading the page. |
| E4 | Early scale check | With 300 tabs open, the graph is interactive within 1 second of opening a new tab, on the reference machine (§8). Median of 5 runs in a scripted benchmark. Must pass before S1 merges, with the result recorded in S1's pull request. This is an early signal for D2, not a substitute for it. |
| E5 | No network traffic | During the E2E run, the extension's pages and its background service worker make zero network requests. This is an early signal for D4. |
| E6 | Tested logic | Unit tests cover turning tab data into graph nodes, including empty, single-tab, and missing-title cases. |
| E7 | Green pipeline | S1 merges through CI with `check` and E2E passing, and with E4 recorded as passed. No tests skipped or weakened. |

**Open decisions for S1**
- **O11. Graph rendering library:** for example D3-force with canvas, Cytoscape.js, or Sigma.js (WebGL). This choice drives E4 and later D2. **[Open]** Recommendation: prototype with D3-force on canvas and switch only if E4 fails.
- **O12. Benchmark in CI:** run E4 in every CI run, or on demand only, since timings on shared CI machines are noisy. **[Open]** Recommendation: run it on demand, and add it to CI only once it proves stable.

## 12. Mockups

Three interactive mockups were reviewed during the interview:
- Graph model options (the combined "2 + 4" view was chosen)
- The v1 actions on the graph (all seven chosen)
- The history-retention simulator (option 1 was chosen)
