# Glossary

Use these words in code, tests, the interface, and pull requests. If this file and [the spec](docs/product-spec-v1.md) disagree, the spec wins. Say so and ask.

## On the graph

| Term | Meaning | Don't say |
|---|---|---|
| **Task** | A group of related searches and tabs | cluster, group, project |
| **Node** | The mark on the graph for one task, search, or page | dot, bubble |
| **Entry node** | The one node the Tab key lands on. Arrow keys move from it | |
| **Search** | A query on a web search engine. Has its own node. Searches inside other sites don't count | query node, hub |
| **Tab** | An open browser tab. Has one node, showing the page it's on now | window |
| **Page** | What a tab shows. After the tab closes, the graph may hold its page as faded or kept | link, site |
| **Overview** | The view of all tasks | home, dashboard |
| **Overlay** | The graph shown on top of the current page | popup, modal |

## States

| Term | Meaning | Don't say |
|---|---|---|
| **Active** task | A task that isn't parked | open task |
| **Parked** task | A task put away as a whole: by "Close task", by the history import, or by quitting the browser or closing a window | closed, archived, saved |
| **Open** page | Showing in a tab right now | live |
| **Faded** page | You closed its tab yourself less than 24 hours ago. It disappears at 24 hours unless reopened | closed, expired |
| **Kept** page | Put away with its task. No time limit | saved, stored |

## Actions

| Term | Meaning |
|---|---|
| **Close a tab** | You close one tab yourself. Its page fades |
| **Close task** | Closes all of a task's open tabs, keeps their pages, and parks the task |
| **Resume task** | Reopens a parked task's kept pages. Whether it also reopens faded pages is an open question |
| **Wake** | Reopening one page of a parked task makes the task active. Its other kept pages stay kept |
| **Move a tab** | Puts one tab in another task, or in a new one |
| **Join tasks** | Turns two tasks into one. The user can do it, and grouping does it when two tasks turn out to be alike |
| **Delete task** | Removes a task from the graph, with 10 seconds to undo. Doesn't touch Chrome's history |
| **History import** | The first-run choice that turns the last 7 days of history into parked tasks |

## Grouping and testing

| Term | Meaning |
|---|---|
| **Grouping** | Deciding which task a tab or search belongs to, from titles, addresses, and search text only |
| **On-device model** | The small model that does the grouping on the user's computer. The default |
| **Cloud mode** | Optional grouping by Claude, using the user's own API key |
| **Made-up session** | Invented browsing with labels, kept in the repo and tested on every change |
| **Tuning session** | A made-up session used to choose the on-device model and tune grouping, never to score the 65% checkpoint |
| **Held-out session** | A made-up session used only to score grouping, never to tune it |
| **Real session** | A tester's own labeled browsing. Never leaves their computer. Only the score is shared |
| **Accuracy** | The share of pages in the correct task, before the user fixes any. The target is 65% (D1) |
| **Reference computer** | The one machine used for speed and memory targets: the owner's ThinkPad X260, described in spec section 5 |
| **Slice** | One delivery step in the spec, S0 to S8 |
| **Ticket** | One part of a slice, such as S2a, with its own GitHub issue, branch, and pull request |
