# MetaCog mock: design

The exact look, layout, and motion of the mock. To learn how to use it, see [mock_usermanual.md](mock_usermanual.md). For every screen, see [mock_screenshots.md](mock_screenshots.md).

This describes the mock as it is, not what to build. [The spec](product-spec-v1.md) decides that. Sizes are in CSS pixels, measured in the glass window at its usual 1280 × 688 on a 1366 × 768 screen.

## The idea

The browser is one sheet of smoked glass over the desktop. The graph is drawn on it in white, and color is kept for site logos.

| Rule | How it shows |
|---|---|
| Calm and cool | Dark navy glass with white and pale gray. Logo colors are toned down to 60% |
| Readable over anything | Anything with text sits on darker glass, so the desktop never competes with it |
| No borders on the graph | Nodes are solid shapes, and each task sits on a soft shadow instead of a card |
| Depth from light | Panels get a thin highlight at the top left, a faint edge, and a soft shadow |
| One thing at a time | Pointing at a node dims everything not connected to it |

![The overview](mock_screenshots/02-overview.png)

## Color

### Glass

| Layer | Color | Opacity | Used for |
|---|---|---|---|
| Window | `#0f1b28` | 45% | The whole browser window |
| Controls | `#0f1b28` | 68% | Tabs, address bar, window buttons |
| Panels | `#122030` | 88% | Search and filter boxes, menus, preview, tooltip, messages, dialogs, web pages |
| Task shadow | `#0f1b28` | 85%, blurred 14 px | Behind each task |

Behind the window, Windows blurs the desktop. Menus, tooltips, previews, messages, and dialogs also blur what's behind them by 18 px.

### Text and nodes

| Part | Color |
|---|---|
| Main text | `#f7fafd` |
| Secondary text | `#e6edf4` |
| Active task and search nodes | `#f2f6fa` |
| Parked task and search nodes | `#c3d0dc` |
| Dimmed nodes | `#a9b8c6` |
| Number inside a task node | `#101c28` |
| Lines | `#f2f6fa`, at the opacities under [Lines](#lines) |
| Outline around graph text | `#142231` at 55%, 3 px |
| Selected tab | `#eef3f8` at 92%, with `#101c28` text |
| Main button, such as **Yes** | `#f2f6fa`, with `#101c28` text |

### Meaning

Color is never the only sign of a state.

| State | Color | Also shown by |
|---|---|---|
| Open tab | `#a9e3cb` | The words "Open tab" |
| Faded page | `#f3d49a` | The word "Faded", a dashed line, and a dim logo |
| Delete | `#ffc2cb` | The words "Delete task" |

## Light and shadow

Boxes, menus, cards, and dialogs share the same edge, which makes them look like glass:

| Layer | Value |
|---|---|
| Border | 1 px, white at 19% |
| Highlight, top left | Inset 1.5 px, white at 22% |
| Highlight, bottom right | Inset 1 px, white at 12% |
| Inner glow | Inset 14 px, white at 10% |
| Shadow | 6 px down, 18 px soft, `#0b1a2a` at 17% |

## Type

The font is Inter if it's installed, then Segoe UI. In the screenshots it's Segoe UI.

| Text | Size | Weight |
|---|---|---|
| Web page title | 28 | Bold |
| Dialog title | 20 | 600 |
| Task name | 15 | 600 |
| MetaCog label | 14 | 600 |
| Search and filter boxes | 14 | 400 |
| Preview title | 13.5 | 600 |
| Number in a task node | 13 | 650 |
| Search name | 12.5 | 400 |
| Tab name on the graph, and in the strip | 12 | 400 (600 if selected in the strip) |
| Open tab count under a task | 11.5 | 400 |

A task name takes up to two lines, split where they're most even. Long names end in "…".

## Shape

| Part | Corner radius | Size |
|---|---|---|
| Window | 16 | 1280 × 688 |
| Dialog | 24 | 460 wide |
| Preview | 18 | 264, 300, or 440 wide |
| Menu, tooltip, message | 16 | Menu is 196 wide |
| Search and filter boxes | 14 | 48 high. Search is 452 wide and filter is 200 |
| Window buttons | 13 | 98 × 26 for the group |
| Tab in the strip | 10 | 30 high, 120 to 190 wide |

## The graph

### Nodes

| Node | Looks like | Radius in the overview | Radius in an open task |
|---|---|---|---|
| Task | Solid circle with a number | 16 | 19 |
| Search | Small solid circle | 6.3 | 8.9 |
| Tab or page | Site logo in a circle | 7.7 | 11 |

Search and tab nodes shrink when a task needs more rows. These values are for the Tokyo task at the usual window size.

| Page state | Logo | Line |
|---|---|---|
| Open | 60% color | Solid |
| Faded | 42% opacity | Dashed, 3 px on and 3 px off |
| Kept | Gray, 75% opacity | Solid |

Pointing at a search or tab adds a soft 13% glow around it. The site logos are invented: a color and a small white mark for each made-up site.

### Lines

Lines are 1.5 px curves that leave one node and arrive level at the next, so everything flows left to right. Lines on a highlighted path are 2 px.

| Line | Opacity |
|---|---|
| Active task to its searches | 65% |
| Parked task to its searches | 55% |
| To a tab or kept page | 40% |
| To a faded page | 30% |

### Overview layout

- Active tasks are in the left column and parked tasks in the right. Extra space stays outside the columns.
- Each task's name is on the left, its node is in the middle, and its searches fan out in a shallow arc on the right.
- Parked tasks show only their name and node until expanded or matched by the filter.
- Rows are 21 px apart and tighten to 16 px if needed. Columns are 72 px apart.
- If the window is too narrow, gaps and lines get shorter first, then search names. After that, tasks move into a grid.
- In the smallest layout, task names go below their nodes and search names are hidden.

![A small window](mock_screenshots/23-small-window.png)

### Open task layout

![An open task](mock_screenshots/03-open-task.png)

- The task uses up to 980 px of width. Its node sits 20% of the way across.
- Searches are up to 27% of that width to the right of the task, and tabs up to 46%.
- Both columns curve, and are widest in the middle.

## Parts of the screen

| Part | Design |
|---|---|
| Tab strip | Separate glass tabs with 5 px between them. The selected tab is pale, so it stands out |
| Address bar | A rounded bar, with the window label beside it |
| Top of the graph | MetaCog label, then search and filter side by side. The label is hidden in windows 640 px high or less |
| Preview | A tab shows its address, a picture, and its title. A search lists up to 4 pages. A task shows up to 4 pictures |
| Messages | Bottom center, for 4.2 seconds. Delete with **Undo** stays for 10 |
| Dialogs | Centered. The graph is hidden behind them, so nothing competes with the question |
| Web page | A simple stand-in with a title, picture, and gray bars for text |

Preview pictures are drawn from the site's color and the page's address. They aren't pictures of real pages, because MetaCog never reads page content.

## Motion

| Movement | Time | What happens |
|---|---|---|
| Pull back and return | 720 ms | See below |
| Open or leave a task | 480 ms | The view settles in, and lines draw outward from the task |
| Expand or fold in place | 320 ms | Nodes slide to their new spots |
| Preview opens | 220 ms | Grows from 55% size, out of the node |
| Menu opens | 180 ms | Rises 10 px |

Most movements start fast and settle slowly. If Windows is set to reduce animations, they're skipped or shortened to almost nothing.

### Pull back (Ctrl+G)

The browser becomes one node in the graph, so you can see where you were.

![Partway through pulling back](mock_screenshots/19-pull-back.png)

| | Going out | Coming back |
|---|---|---|
| Browser | Shrinks to 18 px wide, onto its tab's node. Fades in the second half | Grows out of the chosen node. Fully visible by halfway |
| Graph | Starts 4 times larger, centered on that node, and shrinks to normal while fading in | Grows to 4 times its size. Gone by halfway |
| Search and filter | Appear in the second half | Disappear with the graph |

The search your tab belongs to is already expanded when you arrive. If there isn't room, the whole task opens instead.

## The glass window

The window is a small Electron app with no frame and a see-through background. The mock is the page inside it.

1. Windows blurs the desktop behind the window. Windows sets how strong that blur is, and the app can't change it.
2. On Ctrl+G, the window grows to fill the desktop, above the taskbar. A still picture of the browser covers the change so it doesn't flicker.
3. The animation starts once the full-size window is ready. This causes the 0.25 to 0.4 second delay.

In a normal browser, the mock shows a blue gradient instead of the desktop, and pull back stays inside the page.

## Readability check

Text was measured over solid black, white, red, green, and blue backgrounds, standing in for whatever might be on the desktop.

| | Result |
|---|---|
| Text measured | 2,980 pieces, across 42 views and three window widths |
| Lowest contrast | 5.72 to 1, in the privacy settings, which are hidden |
| Target | 4.5 to 1 |
| Below target | None |

Two pieces couldn't be measured. The graph filling the desktop wasn't included, and has only been checked by eye.

## Known gaps

- **Current tab marker.** On the graph over the desktop, the tab you were on has a dark blue ring (`#24506f` at 30%) that's almost invisible on dark glass.
- **No way to reach the toolbar.** It's hidden, so the legend, privacy settings, and simulated clock can't be opened.
- **Keyboard use.** Nodes, and tabs in the strip, can't be reached with the Tab key.
- **Messages cover the graph.** In a full window, they can hide the lowest task for a few seconds.
- **Moved nodes can overlap.** A node you drag can put its line across another name.
- **Not tested.** Other computers, Windows 11, a second monitor, and display scaling.

## Where each part lives

| Part | File |
|---|---|
| Colors, sizes, and shapes | `<style>` in [newtab-graph-mock.html](mockups/newtab-graph-mock.html). Later rules win, so the ones marked `Smoke` give the final colors |
| Layout | `packColumns`, `arrange`, and `layoutOpen` in the same file |
| Pull back | `pullBack` and `zoomIn` in the same file |
| Glass window | The temporary folder named in the [user manual](mock_usermanual.md#start-the-app) |
