# Product spec: MetaCog graph new-tab page (v1, browser extension)

> **Status:** Draft, ready to post as a GitHub issue.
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

## 5. The graph model

**[Decision]** Searches are the hubs, pages branch off them, and closed pages stay visible as history (option "2 + 4" from the mockups).

| Element | Representation |
|---|---|
| Search | Large node, the hub of its branch |
| Page opened from a search | Small node linked to that search |
| Open page | Solid node |
| Page closed individually, within 24 hours of closing | Faded, dashed node |
| Cluster (task) | Group of related searches with an editable name |
| Parked task | **[Confirmed assumption]** A cluster with no open tabs, shown grayed out |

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
| D4 | Privacy | With cloud off, **zero** browsing data sent off-device | Network capture during a scripted session |
| D5 | Power-user retention | **≥ 5** testers; **≥ 4** still have it installed and in use after **2 weeks** | Tester check-in at day 14 |

Not required for v1: the owner's own daily use and a Chrome Web Store listing.

## 9. Scale

- **[Decision]** v1 handles **300+** open tabs smoothly. See D2 and D3.

## 10. Out of scope for v1

**[Confirmed assumption]**
- Syncing across devices or browsers
- Sharing clusters with other people
- Changes to the regular tab strip (the graph lives only on the new-tab page)
- Mobile
- Firefox and Safari
- Manual cluster correction (drag, merge, split)
- The Electron browser (phase 2)

## 11. Open questions

These came up while drafting and were not covered in the interview.

1. **Pages not opened from a search.** Where does a page opened from a typed URL, a bookmark, or a link in another app attach? Does it become its own hub?
2. **Detecting searches.** Which search engines count as a "search"? Only Google, or also Bing, DuckDuckGo, and in-site searches?
3. **Closing the last tab individually.** If a user closes a cluster's last open tab on its own (not with action 3), is the cluster parked, or does it fade away after 24 hours like any single closed tab?
4. **Pages closed before their task was closed.** Under rule §5.3, a page closed individually before its task was closed is deleted after 24 hours, even after the task is parked. Is that intended?
5. **Delete confirmation.** Does action 8 ask for confirmation, and can it be undone?
6. **What cloud mode sends.** Search queries only, or page text too? How is consent shown?
7. **Accuracy test set.** Who builds and labels the test sessions for D1, and how many sessions are enough?
8. **Local model.** Which on-device model is used, and what are its download size and first-run cost?

## 12. Mockups

Three interactive mockups were reviewed during the interview:
- Graph model options (the combined "2 + 4" view was chosen)
- The v1 actions on the graph (all seven chosen)
- The history-retention simulator (option 1 was chosen)
