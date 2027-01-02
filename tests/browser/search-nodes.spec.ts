import type { Page } from "@playwright/test";
import {
  expect,
  openTheTask,
  startMadeUpSite,
  test as base,
} from "../extension.ts";

const search = "night trains to vienna";
const results = `http://www.sogou.com/web?query=${encodeURIComponent(search)}`;
const sleeper = "Sleeper train tickets to Vienna";
const timetable = "Night train timetable for Vienna";

const test = base.extend({
  context: async ({ profile }, use) => {
    using searchEngine = await startMadeUpSite();
    const { host } = new URL(searchEngine.pageTitled(""));
    await use(await profile.launchBrowser(`--proxy-server=${host}`));
  },
});

test("a search stands between its task and its pages, reopens its results page, and disappears with its last page", async ({
  metacog,
}) => {
  using site = await startMadeUpSite();
  const resultsPage = await openSearch(metacog);
  await openTheTask(metacog);
  await expect.poll(() => readLines(metacog)).toEqual([`the task > ${search}`]);

  await openFromSearch(resultsPage, site.pageTitled(sleeper, "rail.localhost"));
  await openFromSearch(
    resultsPage,
    site.pageTitled(timetable, "map.localhost"),
  );
  const withBothPages = [
    `${search} > ${timetable}`,
    `${search} > ${sleeper}`,
    `the task > ${search}`,
  ];
  await expect.poll(() => readLines(metacog)).toEqual(withBothPages);

  await metacog.bringToFront();
  await selectSearch(metacog);
  await expect.poll(() => activeAddress(metacog)).toBe(results);
  expect(await countTabsAt(metacog, results)).toBe(1);

  await resultsPage.close();
  await expect.poll(() => countTabsAt(metacog, results)).toBe(0);
  await expect.poll(() => readLines(metacog)).toEqual(withBothPages);

  await metacog.bringToFront();
  await selectSearch(metacog);
  await expect.poll(() => activeAddress(metacog)).toBe(results);
  await expect.poll(() => readLines(metacog)).toEqual(withBothPages);
  await expect.poll(() => tabsInEachTask(metacog)).toEqual(["3"]);

  await metacog.bringToFront();
  await selectSearch(metacog);
  await expect.poll(() => activeAddress(metacog)).toBe(results);
  expect(await countTabsAt(metacog, results)).toBe(1);

  await closeTabsAt(metacog, results);
  await closeTabsAt(metacog, site.pageTitled(sleeper, "rail.localhost"));
  await expect
    .poll(() => readLines(metacog))
    .toEqual([`${search} > ${timetable}`, `the task > ${search}`]);
  await closeTabsAt(metacog, site.pageTitled(timetable, "map.localhost"));
  await expect
    .poll(() => metacog.locator("button[aria-roledescription]").count())
    .toBe(0);
});

test("following a result in the same tab gives the page its own node, and going back gives the tab to the search again", async ({
  metacog,
}) => {
  using site = await startMadeUpSite();
  const page = await openSearch(metacog);
  await openTheTask(metacog);

  await addLink(page, site.pageTitled(sleeper, "rail.localhost"), "_self");
  await page.click("a");
  await expect
    .poll(() => readLines(metacog))
    .toEqual([`${search} > ${sleeper}`, `the task > ${search}`]);

  await page.goBack();
  await expect.poll(() => readLines(metacog)).toEqual([`the task > ${search}`]);
});

test("with the keyboard alone, a search can be reached and its results page reopened", async ({
  metacog,
}) => {
  using site = await startMadeUpSite();
  const page = await openSearch(metacog);
  await addLink(page, site.pageTitled(sleeper, "rail.localhost"), "_self");
  await page.click("a");
  await metacog.bringToFront();
  await expect.poll(() => countTabsAt(metacog, results)).toBe(0);
  await expect.poll(() => tabsInEachTask(metacog)).toEqual(["1"]);

  await metacog.keyboard.press("Tab");
  await metacog.keyboard.press("Enter");
  const focused = () =>
    metacog.evaluate(() => document.activeElement?.ariaRoleDescription);
  for (let press = 0; press < 3 && (await focused()) !== "search"; press += 1) {
    await metacog.keyboard.press("ArrowRight");
  }
  expect(await focused()).toBe("search");
  await metacog.keyboard.press("Enter");

  await expect.poll(() => activeAddress(metacog)).toBe(results);
});

async function openSearch(metacog: Page): Promise<Page> {
  const opening = metacog.context().waitForEvent("page");
  await metacog.evaluate(
    (url) => chrome.tabs.create({ url, active: false }),
    results,
  );
  const page = await opening;
  await page.waitForURL(results);
  await expect
    .poll(() => metacog.locator("button[aria-roledescription=task]").count())
    .toBe(1);
  return page;
}

async function openFromSearch(page: Page, url: string): Promise<void> {
  await addLink(page, url, "_blank");
  const opening = page.context().waitForEvent("page");
  await page.click("a");
  await (await opening).waitForURL(url);
}

async function addLink(page: Page, url: string, target: string) {
  await page.evaluate(
    ({ url, target }) => {
      const link = document.createElement("a");
      Object.assign(link, { href: url, target, textContent: "More" });
      document.body.replaceChildren(link);
    },
    { url, target },
  );
}

async function selectSearch(metacog: Page): Promise<void> {
  await metacog
    .locator("button[aria-roledescription=search]")
    .evaluate((button: HTMLButtonElement) => {
      button.click();
    });
}

async function readLines(metacog: Page): Promise<string[]> {
  return metacog.evaluate(() => {
    const drawing = globalThis.latestDrawing;
    if (!drawing) return [];
    const { lines, titles, taskNames } = drawing;
    const names = taskNames.map((name) => ({ ...name, text: "the task" }));
    const titleAt = ({ x, y }: { x: number; y: number }) =>
      [...titles, ...names]
        .filter((title) => Math.abs(title.y - y) < 1 && title.x > x)
        .sort((a, b) => a.x - b.x)[0]?.text;
    return lines
      .map(({ from, to }) => `${titleAt(from)} > ${titleAt(to)}`)
      .sort();
  });
}

async function activeAddress(metacog: Page): Promise<string | undefined> {
  return metacog.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true });
    return tab.url;
  });
}

async function countTabsAt(metacog: Page, address: string): Promise<number> {
  return metacog.evaluate(async (address) => {
    const tabs = await chrome.tabs.query({});
    return tabs.filter(({ url }) => url === address).length;
  }, address);
}

async function closeTabsAt(metacog: Page, address: string): Promise<void> {
  await metacog.evaluate(async (address) => {
    const tabs = await chrome.tabs.query({});
    const ids = tabs.flatMap(({ id, url }) =>
      id !== undefined && url === address ? [id] : [],
    );
    await chrome.tabs.remove(ids);
  }, address);
}

async function tabsInEachTask(metacog: Page): Promise<string[]> {
  return metacog.evaluate(() =>
    (globalThis.latestDrawing?.tabCounts ?? []).map(({ text }) => text),
  );
}
