import { resolve } from "node:path";
import {
  chromium,
  expect,
  test as base,
  type BrowserContext,
  type Page,
} from "@playwright/test";

type Circle = { x: number; y: number; radius: number; filled: boolean };
type Title = { x: number; y: number; text: string };
type Drawing = { circles: Circle[]; titles: Title[]; drawnAtMs: number };

type PenMethods = {
  clearRect: (x: number, y: number, width: number, height: number) => void;
  beginPath: () => void;
  arc: (x: number, y: number, radius: number, from: number, to: number) => void;
  fill: () => void;
  fillText: (text: string, x: number, y: number) => void;
};

declare global {
  var latestDrawing: Drawing | undefined;
}

const extensionPath = resolve("dist");
const ownAddress = /^(chrome:\/\/newtab\/|chrome-extension:\/\/)/;

export { expect };

export const test = base.extend<{
  browserFlags: string[];
  outsideRequests: string[];
  metacog: Page;
}>({
  browserFlags: [[], { option: true }],
  context: async ({ headless, browserFlags }, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      headless,
      viewport: null,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        ...browserFlags,
      ],
    });
    await context.addInitScript(recordDrawing);
    await use(context);
    await context.close();
  },
  outsideRequests: [
    async ({ context }, use) => {
      const addresses = recordOutsideRequests(context);
      await use(addresses);
      expect(addresses).toEqual([]);
    },
    { auto: true },
  ],
  metacog: async ({ context }, use) => {
    const [page] = context.pages();
    await page.goto("chrome://newtab");
    await use(page);
    const newTab = await context.newPage();
    await newTab.goto("chrome://newtab");
    expect(newTab.url(), "MetaCog was turned off during the test").toMatch(
      ownAddress,
    );
  },
});

export function pageTitled(title: string): string {
  return `data:text/html,<title>${title}</title>`;
}

export async function openTabs(
  page: Page,
  {
    thisWindow = [],
    otherWindow = [],
  }: {
    thisWindow?: string[];
    otherWindow?: string[];
  },
): Promise<void> {
  await page.evaluate(
    async ({ here, elsewhere }) => {
      const { id } = await chrome.windows.getCurrent();
      for (const url of here) await chrome.tabs.create({ url, active: false });
      if (elsewhere.length > 0) {
        await chrome.windows.create({ url: elsewhere, focused: false });
        if (id !== undefined) {
          await chrome.windows.update(id, { focused: true });
        }
      }
      const loadingTabs = () => chrome.tabs.query({ status: "loading" });
      while ((await loadingTabs()).length > 0) {
        await new Promise(requestAnimationFrame);
      }
    },
    {
      here: thisWindow.map(pageTitled),
      elsewhere: otherWindow.map(pageTitled),
    },
  );
}

function recordOutsideRequests(context: BrowserContext): string[] {
  const addresses: string[] = [];
  context.on("request", (request) => {
    if (ownAddress.test(request.url())) return;
    const isFromMetaCog = ownAddress.test(request.frame().url());
    if (isFromMetaCog) addresses.push(request.url());
  });
  return addresses;
}

export function recordDrawing(): void {
  const pen: PenMethods = CanvasRenderingContext2D.prototype;
  const original = {
    clearRect: pen.clearRect,
    beginPath: pen.beginPath,
    arc: pen.arc,
    fill: pen.fill,
    fillText: pen.fillText,
  };
  let drawing: Drawing = { circles: [], titles: [], drawnAtMs: 0 };
  let circleInPath: Circle | undefined;

  pen.clearRect = function (...area) {
    drawing = { circles: [], titles: [], drawnAtMs: 0 };
    const current = drawing;
    original.clearRect.apply(this, area);
    requestAnimationFrame(() => {
      current.drawnAtMs = performance.timeOrigin + performance.now();
      globalThis.latestDrawing = current;
    });
  };
  pen.beginPath = function () {
    circleInPath = undefined;
    original.beginPath.call(this);
  };
  pen.arc = function (...arc) {
    const [x, y, radius] = arc;
    circleInPath = { x, y, radius, filled: false };
    drawing.circles.push(circleInPath);
    original.arc.apply(this, arc);
  };
  pen.fill = function () {
    if (circleInPath) circleInPath.filled = true;
    original.fill.call(this);
  };
  pen.fillText = function (text, x, y) {
    drawing.titles.push({ x, y, text });
    original.fillText.call(this, text, x, y);
  };

  const requestRedraw = () => dispatchEvent(new Event("resize"));
  requestRedraw();
}
