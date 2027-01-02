import type { BrowserContext, Page } from "@playwright/test";
import { expect, startMadeUpSite, test } from "../extension.ts";

const trains = "Night trains to Vienna";
const sleeper = "Sleeper train tickets to Vienna";
const honey = "How bees make honey";
const cake = "Honey cake recipe";
const stationMap = "Vienna train station map";
const timetable = "Train timetable for Vienna";
const cheapTickets = "Cheap train tickets to Vienna";
const flowers = "Wildflower seeds for bees";
const bothTasks = [
  [trains, stationMap, timetable, sleeper],
  [honey, cake],
];

for (const { link, target, modifiers, tasks } of [
  {
    link: "a link in the same tab",
    target: "_self",
    modifiers: [],
    tasks: [
      [trains, stationMap, timetable, flowers],
      [honey, cake],
    ],
  },
  {
    link: "a link that opens a new tab",
    target: "_blank",
    modifiers: [],
    tasks: [
      [trains, stationMap, timetable, sleeper, flowers],
      [honey, cake],
    ],
  },
  {
    link: "a Ctrl+clicked link",
    target: "_self",
    modifiers: ["ControlOrMeta" as const],
    tasks: [
      [trains, stationMap, timetable, sleeper, flowers],
      [honey, cake],
    ],
  },
]) {
  test(`${link} keeps the tab in its task, even when the page is like another task`, async ({
    context,
    metacog,
  }) => {
    using site = await startMadeUpSite();
    const page = await openBothTasks(context, metacog, site.pageTitled);
    await addLink(page, site.pageTitled(flowers, "shop.localhost"), target);

    await page.click("a", { modifiers });

    await expect.poll(() => readGroupedTasks(metacog)).toEqual(tasks);
  });
}

test("typing groups the tab again, and going back or reloading keeps it there", async ({
  context,
  metacog,
}) => {
  using site = await startMadeUpSite();
  const page = await openBothTasks(context, metacog, site.pageTitled);

  await page.goto(site.pageTitled(flowers, "shop.localhost"));
  await expect
    .poll(() => readGroupedTasks(metacog))
    .toEqual([
      [trains, stationMap, timetable],
      [honey, cake, flowers],
    ]);

  await page.goBack();
  await expect
    .poll(() => readGroupedTasks(metacog))
    .toEqual([
      [trains, stationMap, timetable],
      [honey, cake, sleeper],
    ]);
  await page.reload();
  await page.goForward();
  await expect
    .poll(() => readGroupedTasks(metacog))
    .toEqual([
      [trains, stationMap, timetable],
      [honey, cake, flowers],
    ]);
});

test("a tab the user moved stays there when following a link or reloading, and typing groups it again", async ({
  context,
  metacog,
}) => {
  using site = await startMadeUpSite();
  const page = await openBothTasks(context, metacog, site.pageTitled);
  const tickets = site.pageTitled(cheapTickets, "deals.localhost");
  await metacog.evaluate(
    async ([title, other]) => {
      const [tab] = await chrome.tabs.query({ title });
      const [otherTab] = await chrome.tabs.query({ title: other });
      const to = { taskOfTab: otherTab.id };
      await chrome.runtime.sendMessage({
        taskChange: { how: "moved", tabId: tab.id, to },
      });
    },
    [sleeper, honey],
  );
  await expect
    .poll(() => readGroupedTasks(metacog))
    .toEqual([
      [trains, stationMap, timetable],
      [honey, cake, sleeper],
    ]);

  await addLink(page, tickets, "_self");
  await page.click("a");
  await page.waitForURL(tickets);
  await page.reload();
  await expect
    .poll(() => readGroupedTasks(metacog))
    .toEqual([
      [trains, stationMap, timetable],
      [honey, cake, cheapTickets],
    ]);

  await page.goto(site.pageTitled(sleeper, "tickets.localhost"));
  await expect
    .poll(() => readGroupedTasks(metacog))
    .toEqual([
      [trains, stationMap, timetable, sleeper],
      [honey, cake],
    ]);
});

test("a new search from the address bar groups the tab again", async ({
  context,
  metacog,
}) => {
  using site = await startMadeUpSite();
  const page = await openBothTasks(context, metacog, site.pageTitled);
  await context.route("https://duckduckgo.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<title>${flowers}</title>`,
    }),
  );
  const devTools = await context.newCDPSession(page);

  await devTools.send("Page.navigate", {
    url: `https://duckduckgo.com/?q=${encodeURIComponent(flowers)}`,
    transitionType: "generated",
  });

  await expect
    .poll(() => readGroupedTasks(metacog))
    .toEqual([
      [trains, stationMap, timetable],
      [honey, cake, flowers],
    ]);
});

async function openBothTasks(
  context: BrowserContext,
  metacog: Page,
  address: (title: string, host: string) => string,
): Promise<Page> {
  for (const [title, host] of [
    [trains, "rail.localhost"],
    [stationMap, "map.localhost"],
    [timetable, "times.localhost"],
    [sleeper, "tickets.localhost"],
    [honey, "garden.localhost"],
    [cake, "kitchen.localhost"],
  ]) {
    await metacog.evaluate(
      (url) => chrome.tabs.create({ url, active: false }),
      address(title, host),
    );
  }
  await expect.poll(() => readGroupedTasks(metacog)).toEqual(bothTasks);
  const page = context.pages().find((it) => it.url().includes("tickets."));
  if (!page) throw new Error("The ticket page isn't open");
  return page;
}

async function addLink(page: Page, url: string, target: string) {
  await page.evaluate(
    ({ url, target }) => {
      const link = document.createElement("a");
      Object.assign(link, { href: url, target, textContent: "More" });
      document.body.append(link);
    },
    { url, target },
  );
}

async function readGroupedTasks(page: Page): Promise<string[][]> {
  return page.evaluate(async () => {
    type SavedPage = { title: string; waitsFor?: string };
    type Saved = { tasks: { pages: SavedPage[]; waitsFor?: string }[] };
    const { tasks: saved } = await chrome.storage.local.get<{
      tasks?: Saved;
    }>("tasks");
    return (saved?.tasks ?? []).map((task) =>
      task.pages.map(({ title, waitsFor }) =>
        [task.waitsFor, waitsFor].includes("grouping")
          ? `${title} waits for grouping`
          : title,
      ),
    );
  });
}
