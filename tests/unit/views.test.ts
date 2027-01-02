import * as fc from "fast-check";
import { expect, test } from "vitest";
import type { GraphNode } from "../../src/domain/graph.ts";
import { nodeId, taskOf } from "../../src/domain/graph.ts";
import {
  enterNode,
  leaveTask,
  openTask,
  resizeViews,
  shownView,
  startViews,
  updateViews,
  type Views,
} from "../../src/domain/views.ts";

const size = { width: 1000, height: 600 };
const vienna = { taskId: "task:a", title: "Vienna", tabCount: 2 } as const;
const bikes = { taskId: "task:b", title: "Bikes", tabCount: 1 } as const;
const trains = { tabId: 1, title: "Trains", inTask: "task:a" } as const;
const hotels = { tabId: 2, title: "Hotels", inTask: "task:a" } as const;
const repair = { tabId: 3, title: "Repair", inTask: "task:b" } as const;
const graph = [trains, hotels, repair, vienna, bikes];

test("the overview shows every task, and hides their tabs", () => {
  expect(shownView(viewsOf(graph)).graph).toEqual([vienna, bikes]);
});

test("a tab that isn't in a task yet is shown in the overview", () => {
  const loose = { tabId: 4, title: "Loading" };

  expect(shownView(viewsOf([...graph, loose])).graph).toEqual([
    vienna,
    bikes,
    loose,
  ]);
});

test("opening a task shows it with its own tabs, and the Tab key lands on it", () => {
  const view = shownView(openTask(viewsOf(graph), "task:a"));

  expect(view.graph).toEqual([trains, hotels, vienna]);
  expect(view.layout.nodes).toMatchObject([trains, hotels, vienna]);
  expect(view.entryTabId).toBe("task:a");
});

test.each([
  { hadFocus: true, idToFocus: "task:a" },
  { hadFocus: false, idToFocus: undefined },
])(
  "leaving a task brings back the overview as it was, and focuses $idToFocus if focus on the graph was $hadFocus",
  ({ hadFocus, idToFocus }) => {
    const overview = enterNode(viewsOf(graph), "task:a");
    const inTask = enterNode(openTask(overview, "task:a"), 2);

    const update = leaveTask(inTask, hadFocus);

    expect(shownView(update.views)).toEqual(shownView(overview));
    expect(update.idToFocus).toBe(idToFocus);
  },
);

test("leaving a task opened with the mouse focuses that task, not the node the Tab key landed on before", () => {
  const overview = enterNode(viewsOf(graph), "task:b");

  const update = leaveTask(openTask(overview, "task:a"), true);

  expect(update.idToFocus).toBe("task:a");
});

test("closing one of the open task's tabs keeps the task open", () => {
  const inTask = enterNode(openTask(viewsOf(graph), "task:a"), 1);
  const left = [hotels, repair, { ...vienna, tabCount: 1 }, bikes];

  const { views, idToFocus } = updateViews(inTask, left, true);

  expect(shownView(views).graph).toEqual([hotels, { ...vienna, tabCount: 1 }]);
  expect([2, "task:a"]).toContain(idToFocus);
});

test.each([
  { hadFocus: true, idToFocus: "task:b" },
  { hadFocus: false, idToFocus: undefined },
])(
  "closing the open task's last tab returns to the overview, and focuses $idToFocus if focus on the graph was $hadFocus",
  ({ hadFocus, idToFocus }) => {
    const inTask = enterNode(openTask(viewsOf(graph), "task:a"), 1);

    const update = updateViews(inTask, [repair, bikes], hadFocus);

    expect(shownView(update.views).graph).toEqual([bikes]);
    expect(update.idToFocus).toBe(idToFocus);
  },
);

test("a change in another task leaves the open task's view alone, and shows in the overview later", () => {
  const inTask = openTask(viewsOf(graph), "task:a");
  const wheels = { tabId: 4, title: "Wheels", inTask: "task:b" } as const;
  const busier = { ...bikes, tabCount: 2 };

  const { views } = updateViews(
    inTask,
    [trains, hotels, repair, wheels, vienna, busier],
    true,
  );

  expect(shownView(views)).toBe(shownView(inTask));
  expect(shownView(leaveTask(views, true).views).graph).toEqual([
    vienna,
    busier,
  ]);
});

test("reading the same tabs again changes nothing that is shown", () => {
  const views = viewsOf(graph);

  expect(shownView(updateViews(views, [...graph], true).views)).toBe(
    shownView(views),
  );
});

test("resizing in an open task also fits the overview to the new size", () => {
  const smaller = { width: 400, height: 250 };

  const resized = resizeViews(openTask(viewsOf(graph), "task:a"), smaller);

  const inTask = shownView(resized).layout.nodes;
  const inOverview = shownView(leaveTask(resized, false).views).layout.nodes;
  expect(inTask).toHaveLength(3);
  expect(inOverview).toHaveLength(2);
  for (const { x, y } of [...inTask, ...inOverview]) {
    expect(x).toBeLessThan(smaller.width);
    expect(y).toBeLessThan(smaller.height);
  }
});

test("every open tab is in the overview or in exactly one task", async () => {
  const taskIds = ["task:0", "task:1", "task:2"] as const;
  const tab = fc.record({
    tabId: fc.nat(),
    title: fc.string(),
    inTask: fc.option(fc.constantFrom(...taskIds), { nil: undefined }),
  });

  await fc.assert(
    fc.property(
      fc.uniqueArray(tab, { selector: ({ tabId }) => tabId, maxLength: 20 }),
      (tabs) => {
        const tasks = taskIds
          .map((taskId) => ({
            taskId,
            title: "Made-up task",
            tabCount: tabs.filter(({ inTask }) => inTask === taskId).length,
          }))
          .filter(({ tabCount }) => tabCount > 0);
        const views = viewsOf([...tabs, ...tasks]);
        const shownTabs = (view: Views) =>
          shownView(view)
            .graph.filter((node) => "tabId" in node)
            .map((node) => ({ id: nodeId(node), inTask: taskOf(node) }));

        const everywhere = [
          ...shownTabs(views),
          ...tasks.flatMap(({ taskId }) => shownTabs(openTask(views, taskId))),
        ];

        expect(everywhere.sort((a, b) => a.id - b.id)).toEqual(
          tabs
            .map(({ tabId, inTask }) => ({ id: tabId, inTask }))
            .sort((a, b) => a.id - b.id),
        );
      },
    ),
  );
});

function viewsOf(graph: readonly GraphNode[]): Views {
  return updateViews(startViews(size), graph, false).views;
}
