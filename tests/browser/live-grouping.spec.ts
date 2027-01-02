import type { Page } from "@playwright/test";
import { expect, extensionPath, startMadeUpSite, test } from "../extension.ts";

const trains = "Night trains to Vienna";
const sleeper = "Sleeper train tickets to Vienna";
const honey = "How bees make honey";
const hives = "Beehives and honey bees for beginners";

test("as tabs open, change, and close in two windows, each is in exactly one task", async ({
  metacog,
}) => {
  using site = await startMadeUpSite();
  await openTab(metacog, site.pageTitled(trains, "rail.localhost"));
  await expect.poll(() => readTasks(metacog)).toEqual([[trains]]);
  await openWindow(metacog, site.pageTitled(sleeper, "tickets.localhost"));
  await expect.poll(() => readTasks(metacog)).toEqual([[trains, sleeper]]);
  await openTab(metacog, site.pageTitled(honey, "garden.localhost"));
  await openTab(metacog, site.pageTitled(hives, "shop.localhost"));
  const inTheirTasks = [
    [trains, sleeper],
    [honey, hives],
  ];
  await expect.poll(() => readTasks(metacog)).toEqual(inTheirTasks);

  await inTab(metacog, sleeper, (id) =>
    chrome.tabs.update(id, { url: "chrome://newtab" }),
  );
  await expect
    .poll(() => readTasks(metacog))
    .toEqual([[trains], [honey, hives]]);

  await inTab(metacog, honey, (id) => chrome.tabs.remove(id));
  await expect.poll(() => readTasks(metacog)).toEqual([[trains], [hives]]);
});

test("a page that changes its own title stays in its task", async ({
  context,
  metacog,
}) => {
  using site = await startMadeUpSite();
  await openTab(metacog, site.pageTitled(trains, "rail.localhost"));
  await openTab(metacog, site.pageTitled(sleeper, "tickets.localhost"));
  await openTab(metacog, site.pageTitled(honey, "garden.localhost"));
  await expect
    .poll(() => readTasks(metacog))
    .toEqual([[trains, sleeper], [honey]]);
  const page = context
    .pages()
    .find((it) => it.url().includes("tickets.localhost"));

  await page?.evaluate((title) => (document.title = title), hives);

  await expect.poll(() => savedTitles(metacog)).toContain(hives);
  expect(await readTasks(metacog)).toEqual([[trains, hives], [honey]]);
});

test("a tab is in a task before its title loads, and joins the task it's like once it has", async ({
  metacog,
}) => {
  let reply = () => {};
  const replying = new Promise<void>((resolve) => (reply = resolve));
  using site = await startMadeUpSite((title) =>
    title === sleeper ? replying : Promise.resolve(),
  );
  await openTab(metacog, site.pageTitled(trains, "rail.localhost"));
  await expect.poll(() => readTasks(metacog)).toEqual([[trains]]);

  await openTab(metacog, site.pageTitled(sleeper, "tickets.localhost"));
  await expect
    .poll(() => readTasks(metacog))
    .toEqual([[trains], [expect.not.stringContaining(sleeper)]]);
  reply();

  await expect.poll(() => readTasks(metacog)).toEqual([[trains, sleeper]]);
});

test("tabs that were open before MetaCog was installed are grouped", async ({
  profile,
}) => {
  const context = await profile.launchBrowserWithoutMetacog();
  using site = await startMadeUpSite();
  for (const address of [
    site.pageTitled(trains, "rail.localhost"),
    site.pageTitled(sleeper, "tickets.localhost"),
    site.pageTitled(honey, "garden.localhost"),
  ]) {
    const page = await context.newPage();
    await page.goto(address);
  }

  const devTools = await context.browser()?.newBrowserCDPSession();
  await devTools?.send("Extensions.loadUnpacked", {
    path: extensionPath,
  });

  const metacog = await context.newPage();
  await metacog.goto("chrome://newtab");
  await expect
    .poll(() => readTasks(metacog))
    .toEqual([["about:blank"], [trains, sleeper], [honey]]);
});

async function savedTitles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    type Saved = { tasks: { pages: { title: string }[] }[] };
    const { tasks } = await chrome.storage.local.get<{ tasks: Saved }>("tasks");
    return tasks.tasks.flatMap(({ pages }) => pages.map(({ title }) => title));
  });
}

async function openTab(page: Page, url: string): Promise<void> {
  await page.evaluate((url) => chrome.tabs.create({ url, active: false }), url);
}

async function openWindow(page: Page, url: string): Promise<void> {
  await page.evaluate(
    (url) => chrome.windows.create({ url, focused: false }),
    url,
  );
}

async function inTab(
  page: Page,
  title: string,
  change: (tabId: number) => Promise<unknown>,
): Promise<void> {
  const tabId = await page.evaluate(async (title) => {
    const [tab] = await chrome.tabs.query({ title });
    return tab.id;
  }, title);
  if (tabId === undefined) throw new Error("The tab has no id");
  await page.evaluate(change, tabId);
}

async function readTasks(page: Page): Promise<string[][]> {
  return page.evaluate(async () => {
    type Saved = { tasks: { pages: { tabId: number }[] }[] };
    const { tasks: saved } = await chrome.storage.local.get<{
      tasks?: Saved;
    }>("tasks");
    const tasks = (saved?.tasks ?? []).map(({ pages }) =>
      pages.map(({ tabId }) => tabId),
    );
    const tabs = await chrome.tabs.query({});
    const isNewTab = (address = "") => /newtab(\.html|\/)$/.test(address);
    const inNoTask = tabs.flatMap(({ id, url }) =>
      id === undefined || isNewTab(url) || tasks.flat().includes(id)
        ? []
        : [id],
    );
    const titleOf = (tabId: number) =>
      tabs.find(({ id }) => id === tabId)?.title ?? "a tab that's gone";
    return [
      ...tasks.map((tabIds) => tabIds.map(titleOf)),
      ...inNoTask.map((tabId) => [`${titleOf(tabId)} is in no task`]),
    ];
  });
}
