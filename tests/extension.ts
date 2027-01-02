import { cp, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  chromium,
  expect,
  test as base,
  type BrowserContext,
  type Frame,
  type Page,
  type Request,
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

type Profile = {
  launchBrowser: (...flags: string[]) => Promise<BrowserContext>;
  launchBrowserWithoutMetacog: () => Promise<BrowserContext>;
  outsideRequests: string[];
};

export const extensionPath = resolve("dist");
const ownAddress = /^(chrome:\/\/newtab\/|chrome-extension:\/\/)/;

export { expect };

export const test = base.extend<{
  browserFlags: string[];
  missingFile: string | undefined;
  profile: Profile;
  outsideRequests: string[];
  metacog: Page;
}>({
  browserFlags: [[], { option: true }],
  missingFile: [undefined, { option: true }],
  profile: async ({ headless, browserFlags, missingFile }, use) => {
    const folder = await mkdtemp(join(tmpdir(), "metacog-"));
    const buildPath = missingFile ? join(folder, "build") : extensionPath;
    if (missingFile) {
      await cp(extensionPath, buildPath, {
        recursive: true,
        filter: (path) => !path.endsWith(missingFile),
      });
    }
    const launched: BrowserContext[] = [];
    const outsideRequests: string[] = [];
    const launch = async (...flags: string[]) => {
      const context = await chromium.launchPersistentContext(folder, {
        channel: "chromium",
        headless,
        viewport: null,
        ignoreDefaultArgs: ["--disable-extensions"],
        args: [...browserFlags, ...flags],
      });
      launched.push(context);
      recordOutsideRequests(context, outsideRequests);
      await context.addInitScript(recordDrawing);
      return context;
    };
    await use({
      outsideRequests,
      launchBrowser: (...flags) =>
        launch(
          `--disable-extensions-except=${buildPath}`,
          `--load-extension=${buildPath}`,
          ...flags,
        ),
      launchBrowserWithoutMetacog: () =>
        launch("--enable-unsafe-extension-debugging"),
    });
    for (const context of launched) await context.close();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  },
  context: async ({ profile }, use) => {
    await use(await profile.launchBrowser());
  },
  outsideRequests: [
    async ({ profile }, use) => {
      await use(profile.outsideRequests);
      expect(profile.outsideRequests).toEqual([]);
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

export async function stopBackgroundCode(
  context: BrowserContext,
  page: Page,
): Promise<void> {
  const devTools = await context.newCDPSession(page);
  const stopped = new Promise<void>((resolve) => {
    devTools.on("ServiceWorker.workerVersionUpdated", ({ versions }) => {
      if (versions.some((it) => it.runningStatus === "stopped")) resolve();
    });
  });
  await devTools.send("ServiceWorker.enable");
  await devTools.send("ServiceWorker.stopAllWorkers");
  await stopped;
}

export async function startMadeUpSite(
  beforeReply: (title: string) => Promise<void> = () => Promise.resolve(),
): Promise<
  Disposable & { pageTitled: (title: string, host?: string) => string }
> {
  const server = createServer(({ url = "" }, response) => {
    const title = decodeURIComponent(url.slice(1));
    response.setHeader("content-type", "text/html");
    void beforeReply(title).then(() => response.end(`<title>${title}</title>`));
  });
  await new Promise<void>((started) => {
    server.listen(0, "127.0.0.1", started);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("The made-up site has no port");
  }
  const port = String(address.port);
  return {
    pageTitled: (title, host = "127.0.0.1") =>
      `http://${host}:${port}/${encodeURIComponent(title)}`,
    [Symbol.dispose]: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

function recordOutsideRequests(
  context: BrowserContext,
  addresses: string[],
): void {
  context.on("request", (request) => {
    if (ownAddress.test(request.url())) return;
    const sender = request.serviceWorker() ?? frameOf(request);
    const isFromMetaCog = sender !== undefined && ownAddress.test(sender.url());
    if (isFromMetaCog) addresses.push(request.url());
  });
}

function frameOf(request: Request): Frame | undefined {
  try {
    return request.frame();
  } catch (error) {
    const isForTabStillOpening = request.isNavigationRequest();
    if (isForTabStillOpening) return undefined;
    throw error;
  }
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
