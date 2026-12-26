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

export async function drawnTitles(page: Page): Promise<string[]> {
  const drawing = await page.evaluate(() => globalThis.latestDrawing);
  return (drawing?.titles ?? []).map(({ text }) => text).sort();
}

export async function drawnNodeCount(page: Page): Promise<number> {
  const drawing = await page.evaluate(() => globalThis.latestDrawing);
  return (drawing?.circles ?? []).filter(({ filled }) => filled).length;
}

function recordOutsideRequests(context: BrowserContext): string[] {
  const addresses: string[] = [];
  context.on("request", (request) => {
    const isFromMetaCog = ownAddress.test(request.frame().url());
    if (isFromMetaCog && !ownAddress.test(request.url())) {
      addresses.push(request.url());
    }
  });
  return addresses;
}

export function recordDrawing(): void {
  const pen: PenMethods = CanvasRenderingContext2D.prototype;
  const original = {
    clearRect: pen.clearRect,
    arc: pen.arc,
    fill: pen.fill,
    fillText: pen.fillText,
  };
  let drawing: Drawing = { circles: [], titles: [], drawnAtMs: 0 };

  pen.clearRect = function (...area) {
    drawing = { circles: [], titles: [], drawnAtMs: 0 };
    const current = drawing;
    original.clearRect.apply(this, area);
    requestAnimationFrame(() => {
      current.drawnAtMs = performance.timeOrigin + performance.now();
      globalThis.latestDrawing = current;
    });
  };
  pen.arc = function (...arc) {
    const [x, y, radius] = arc;
    drawing.circles.push({ x, y, radius, filled: false });
    original.arc.apply(this, arc);
  };
  pen.fill = function () {
    const circle = drawing.circles.at(-1);
    if (circle) circle.filled = true;
    original.fill.call(this);
  };
  pen.fillText = function (text, x, y) {
    drawing.titles.push({ x, y, text });
    original.fillText.call(this, text, x, y);
  };
  dispatchEvent(new Event("resize"));
}
