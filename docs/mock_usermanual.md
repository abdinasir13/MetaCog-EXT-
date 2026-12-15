# MetaCog mock: user manual

How to use the MetaCog mock as a desktop app. For how it looks and why, see [mock_design.md](mock_design.md). For every screen, see [mock_screenshots.md](mock_screenshots.md).

**This is a mock, not the product.** The tabs, websites, and history are made up. It never goes online, doesn't see your real browser, and doesn't save anything: closing it or pressing **Ctrl+R** starts it over. Where it differs from [the spec](product-spec-v1.md), the spec wins.

Words such as task, node, faded, and parked are used as defined in the [glossary](../GLOSSARY.md).

## Start the app

The app has two parts:

| Part | Where it is | What it does |
|---|---|---|
| The mock | [docs/mockups/newtab-graph-mock.html](mockups/newtab-graph-mock.html) | Everything inside the window |
| The glass window | `%LOCALAPPDATA%\Temp\claude\s\974443253074\scratchpad\glass` | The see-through window around it |

The glass window isn't in this repo. It's in a temporary folder that Windows can clear, and it borrows Electron 44.1.0 from `electron-browser-shell` in your user folder. It only works on the computer it was made on, with this repo at `%USERPROFILE%\MetaCog-Browser`.

**As a desktop app.** Run both lines in PowerShell. Close any copy that's already open first.

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
```

```powershell
& "$env:USERPROFILE\electron-browser-shell\node_modules\electron\dist\electron.exe" "$env:LOCALAPPDATA\Temp\claude\s\974443253074\scratchpad\glass"
```

**In a normal browser.** Open `newtab-graph-mock.html` in Chrome. Everything in this manual works except the window controls, the see-through background, and filling the desktop with Ctrl+G, which stays inside the page instead.

## First screen

| Button | What you get |
|---|---|
| **Yes** | 4 active tasks with 37 open tabs, plus 3 parked tasks from a made-up last 7 days |
| **Start fresh** | The same 4 active tasks, each named after one of its pages. No parked tasks and no searches |

Choose **Yes** to see everything. The rest of this manual assumes you did.

## Read the graph

![The overview](mock_screenshots/02-overview.png)

The **overview** shows every task. Active tasks are on the left and parked tasks on the right.

| What you see | What it is |
|---|---|
| Large white circle with a number | Active task. The number is how many of its tabs are open |
| Large gray circle with a number | Parked task. The number is how many pages it holds |
| Small white circle | A search |
| Colored site logo | An open tab |
| Dim logo with a dashed line | A faded page: you closed its tab |
| Gray logo | A kept page: it was put away with its task |

Tabs are hidden in the overview until you scroll in on something or open a task. Tabs that didn't come from a search connect straight to their task.

## Look inside a task

**Open it.** Click a task's circle or the dark area around it. The task fills the window and shows all its tabs. To go back to the overview, press **Esc**, click an empty area, or scroll out.

**Expand it in place.** Point at a circle in the overview and scroll in. A preview card opens too.

| You scroll in on | What happens |
|---|---|
| A search | Its tabs appear beside it |
| An active task | All its tabs appear |
| A parked task | The first scroll shows its searches. The second shows its pages |
| A tab or page | Only the preview card opens |

Each scroll takes one step, so pause briefly between scrolls. Scroll out to fold it back one step, or press **Esc** to fold it all.

In a small window there's no room to expand in place, so scrolling in on a task opens it instead.

**Zoom.** Inside an open task, scrolling in zooms up to 2.5 times. Scrolling out past normal size returns to the overview.

**Preview.** The card shows the page's title, address, and state. Its pictures are invented. It closes when you move away, click, or press a key.

**Tooltip.** Point at a search or tab without scrolling to see its details. Everything not connected to it dims.

## Go to a page

| Do this | Result |
|---|---|
| Click an open tab's logo | Goes to that tab |
| Click a faded or kept page | Reopens it and goes to it. If its task was parked, the task becomes active |
| Click a search circle | Opens that search's results page |
| Click a tab in the strip at the top | Goes to that tab |
| Click **New Tab** or **+** | Returns to the graph, with the task you had open still open |

**The tab strip** starts with 28 tabs, including New Tab, which is more than fit. Hold **Shift** and scroll over it to see the rest. **+** is at its far right end.

**Two made-up browser windows.** The laptop task's 10 tabs are in window 2, and the rest are in window 1. The strip shows one window at a time. Going to a tab in the other one switches to it, and the label at the top right says which you're in. To get back, click a tab from the other window on the graph.

## Ctrl+G: pull back to the graph

![The graph over the desktop](mock_screenshots/20-graph-over-desktop.png)

1. Go to any page.
2. Press **Ctrl+G**. The browser shrinks into the node of the tab you were on, and the graph fills the desktop down to the taskbar.
3. Leave in one of two ways:
   - Click a tab or page to zoom into it.
   - Press **Ctrl+G** or **Esc** to return to the page you were on.

- There's a delay of about 0.25 to 0.4 seconds before it moves.
- The cursor starts in the filter box, so you can type to find a tab straight away.
- While the graph is out, there are no window buttons. Go back to a page first.
- On the New Tab page, Ctrl+G does nothing, because the graph is already there.
- On the **Settings – Performance** tab (laptop task), the graph opens in a new tab instead. This shows what happens on pages where Chrome doesn't allow the overlay.

## Search and filter

**Search the web.** Type in the left box and press **Enter**. After about a second, a new tab is added to the task it matches best, or to a new task if nothing matches. You stay on the graph, and a line under the box says where it went. For example, `osaka hotel` joins the Tokyo task, and `learn watercolor painting` starts a new one.

**Filter.** Type in the right box. Matches stay bright and their tabs appear, while the rest dims. It checks task names, searches, page titles, and addresses. Delete the text to clear it. **Esc** doesn't clear it.

## Manage a task

Click a task's **name** to open its menu.

| Choice | What it does |
|---|---|
| **Close task** | Closes its open tabs, keeps their pages, and parks the task. Shown only if it has open tabs |
| **Resume task** | Reopens a parked task's kept pages. Faded pages stay closed |
| **Rename** | Type a name, then press **Enter** or click elsewhere to save. **Esc** cancels |
| **Delete task** | Removes the task. It asks first if tabs are open. **Undo** stays on screen for 10 seconds |

**Close one tab.** Point at it in the strip and click **✕**. Its page fades but stays on the graph. In the product it disappears after 24 hours. In the mock it stays, because the clock can't be moved forward (see [What you can't reach](#what-you-cant-reach)).

## Move things around

| Drag | Result |
|---|---|
| A task's circle or name | In the overview, the whole task moves. In an open task, only its circle moves and the lines stretch |
| A search | It moves with its tabs |
| A tab | Only that tab moves |
| Any other part of the graph | The whole view moves. It resets when you open or close a task |

Positions in the overview and in an open task are separate. Nothing puts a moved node back except moving it yourself or starting over.

## The window

| To | Do this |
|---|---|
| Move it | Drag an empty part of the top bar, such as the **MetaCog** label on the right |
| Resize it | Drag an edge or corner. The smallest size is 520 × 420 |
| Minimize, maximize, or close it | Use the three buttons at the top right. Click maximize again to restore |

Double-clicking the top bar does nothing.

## Keyboard shortcuts

| Key | What it does |
|---|---|
| **Ctrl+G** | Pull back to the graph, or return to the page |
| **/** | Move to the search box, when the graph is showing |
| **Enter** | Run the search, or save a new task name |
| **Esc** | Does the first that applies: close the menu, cancel the delete question, return from the graph to the page, leave an open task, fold what you expanded |
| **Ctrl+R** | Start over from the first screen. **Everything you did is lost** |

The window also has Electron's standard shortcuts, such as **Ctrl+W** to close the app, **Ctrl+M** to minimize, and **F11** for full screen. Those three weren't tested.

## What you can't reach

The mock's bottom toolbar and status line are hidden, so these parts exist but can't be opened:

- Privacy settings and cloud mode
- The legend
- The simulated clock (+6 h and +24 h), so faded pages never reach 24 hours
- Quit browser, Restart, and the list of flows to try

## If something goes wrong

| Problem | Try |
|---|---|
| The graph is dragged out of view | Open a task, then press **Esc** |
| Most of the graph is dim | Clear the filter box |
| You're lost, or something looks stuck | Press **Ctrl+R** to start over |
| The start command fails | Check that the glass folder still exists. If it was cleared, open the mock in Chrome |
