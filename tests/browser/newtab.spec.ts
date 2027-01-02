import { expect, openGroupedTabs, pageTitled, test } from "../extension.ts";

test("a new tab shows the graph page", async ({ metacog }) => {
  await expect(metacog).toHaveTitle("MetaCog");
  await expect(metacog.locator("canvas")).toBeVisible();
});

test("Chrome grants only storage, tabs, and replacing the new-tab page", async ({
  metacog,
}) => {
  const granted = await metacog.evaluate(() => chrome.permissions.getAll());

  expect({
    origins: granted.origins,
    permissions: granted.permissions?.sort(),
  }).toEqual({
    origins: [],
    permissions: ["newTabPageOverride", "storage", "tabs"],
  });
});

test("MetaCog contacts no other site while tabs are opened, selected, and closed", async ({
  metacog,
  outsideRequests,
}) => {
  await openGroupedTabs(metacog, {
    thisWindow: ["Bike repair", "Night trains"],
  });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual(["Bike repair", "Night trains"]);

  await metacog.locator("button", { hasText: "Bike repair" }).press("Enter");
  await metacog.evaluate(async () => {
    const tabs = await chrome.tabs.query({});
    const closing = tabs.find(({ title }) => title === "Night trains");
    if (closing?.id !== undefined) await chrome.tabs.remove(closing.id);
  });
  await expect
    .poll(() =>
      metacog.evaluate(async () => {
        const tabs = await chrome.tabs.query({ currentWindow: true });
        return tabs.map(({ title, active }) => ({ title, active }));
      }),
    )
    .toEqual([
      { title: "MetaCog", active: false },
      { title: "Bike repair", active: true },
    ]);

  expect(outsideRequests).toEqual([]);
});

test("five tabs in two windows give exactly five titled nodes", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, {
    thisWindow: ["Bike repair", "Night trains"],
    otherWindow: ["Garden plans", "Paint colors", "Soup recipes"],
  });
  await metacog.evaluate(() => chrome.tabs.create({ active: false }));

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual([
      "Bike repair",
      "Garden plans",
      "Night trains",
      "Paint colors",
      "Soup recipes",
    ]);
  expect(
    await metacog.evaluate(() => globalThis.latestDrawing?.circles),
  ).toHaveLength(5);
});

test("selecting a node goes to its tab in another window", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, {
    thisWindow: ["Bike repair"],
    otherWindow: ["Garden plans", "Paint colors"],
  });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual(["Bike repair", "Garden plans", "Paint colors"]);
  expect(
    await metacog.evaluate(async () => {
      const { id } = await chrome.windows.getLastFocused();
      const [tab] = await chrome.tabs.query({ windowId: id, active: true });
      return tab.title;
    }),
  ).toBe("MetaCog");
  const titles = await metacog.evaluate(
    () => globalThis.latestDrawing?.titles ?? [],
  );
  const [target] = titles.filter(({ text }) => text === "Paint colors");

  await metacog.mouse.click(target.x + 5, target.y);

  await expect
    .poll(() =>
      metacog.evaluate(async () => {
        const { id } = await chrome.windows.getLastFocused();
        const [tab] = await chrome.tabs.query({ windowId: id, active: true });
        return tab.title;
      }),
    )
    .toBe("Paint colors");
});

test("pointing at a shortened title shows all of it", async ({ metacog }) => {
  const longTitle = "Every bus, tram, and ferry timetable ".repeat(3).trim();
  await openGroupedTabs(metacog, { thisWindow: [longTitle] });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual([expect.stringMatching(/^Every bus.*…$/)]);
  const [node] = await metacog.evaluate(
    () => globalThis.latestDrawing?.circles ?? [],
  );

  await metacog.mouse.move(node.x, node.y);

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toContain(longTitle);
});

test("focusing a shortened title with the keyboard shows all of it", async ({
  metacog,
}) => {
  const longTitle = "Every bus, tram, and ferry timetable ".repeat(3).trim();
  await openGroupedTabs(metacog, { thisWindow: [longTitle] });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual([expect.stringMatching(/^Every bus.*…$/)]);
  await metacog.bringToFront();

  await metacog.keyboard.press("Tab");

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toContain(longTitle);
});

test("moving from a node to empty space removes the glow and the hand cursor", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, { thisWindow: ["Bike repair"] });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Bike repair"]);
  const [node] = await metacog.evaluate(
    () => globalThis.latestDrawing?.circles ?? [],
  );
  const circlesAroundNode = () =>
    metacog.evaluate(
      (node) =>
        globalThis.latestDrawing?.circles
          .filter(({ x, y }) => x === node.x && y === node.y)
          .filter(({ radius }) => radius > node.radius)
          .map(({ filled }) => ({ filled })),
      node,
    );
  const canvas = metacog.locator("canvas");

  await metacog.mouse.move(node.x, node.y);
  await expect.poll(circlesAroundNode).toEqual([{ filled: true }]);
  await expect(canvas).toHaveCSS("cursor", "pointer");
  await metacog.mouse.move(2, 2);

  await expect.poll(circlesAroundNode).toEqual([]);
  await expect(canvas).toHaveCSS("cursor", "default");
});

test("moving the pointer within a node doesn't redraw the graph", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, { thisWindow: ["Bike repair"] });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Bike repair"]);
  const [node] = await metacog.evaluate(
    () => globalThis.latestDrawing?.circles ?? [],
  );
  const circlesAroundNode = () =>
    metacog.evaluate(
      (node) =>
        globalThis.latestDrawing?.circles
          .filter(({ x, y }) => x === node.x && y === node.y)
          .filter(({ radius }) => radius > node.radius)
          .map(({ filled }) => ({ filled })),
      node,
    );
  await metacog.mouse.move(node.x, node.y);
  await expect.poll(circlesAroundNode).toEqual([{ filled: true }]);
  await metacog.evaluate(() => {
    globalThis.latestDrawing = undefined;
    addEventListener(
      "pointermove",
      () => {
        document.body.dataset.pointerMoved = "yes";
      },
      { once: true },
    );
  });

  await metacog.mouse.move(node.x + 2, node.y);

  await expect(metacog.locator("body")).toHaveAttribute(
    "data-pointer-moved",
    "yes",
  );
  const drawnInNextThreeFrames = await metacog.evaluate(async () => {
    for (let frame = 0; frame < 3; frame += 1) {
      await new Promise(requestAnimationFrame);
    }
    return globalThis.latestDrawing;
  });
  expect(drawnInNextThreeFrames).toBeUndefined();
});

test("the pointer leaving the graph removes the glow", async ({ metacog }) => {
  await openGroupedTabs(metacog, { thisWindow: ["Bike repair"] });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Bike repair"]);
  const [node] = await metacog.evaluate(
    () => globalThis.latestDrawing?.circles ?? [],
  );
  const circlesAroundNode = () =>
    metacog.evaluate(
      (node) =>
        globalThis.latestDrawing?.circles
          .filter(({ x, y }) => x === node.x && y === node.y)
          .filter(({ radius }) => radius > node.radius)
          .map(({ filled }) => ({ filled })),
      node,
    );

  await metacog.mouse.move(node.x, node.y);
  await expect.poll(circlesAroundNode).toEqual([{ filled: true }]);
  await metacog.mouse.move(-10, -10);

  await expect.poll(circlesAroundNode).toEqual([]);
});

test("making the window smaller keeps every node inside the graph", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, {
    thisWindow: [
      "Bike repair",
      "Garden plans",
      "Night trains",
      "Paint colors",
      "Soup recipes",
    ],
  });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual([
      "Bike repair",
      "Garden plans",
      "Night trains",
      "Paint colors",
      "Soup recipes",
    ]);
  const smaller = { width: 420, height: 260 };

  await metacog.setViewportSize(smaller);

  await expect
    .poll(() =>
      metacog.evaluate(
        ({ width, height }) =>
          globalThis.latestDrawing?.circles.filter(
            ({ x, y }) => x > 0 && x < width && y > 0 && y < height,
          ).length,
        smaller,
      ),
    )
    .toBe(5);
  expect(
    await metacog.evaluate(() => {
      const canvas = document.querySelector("canvas");
      return canvas && canvas.width / devicePixelRatio;
    }),
  ).toBeCloseTo(smaller.width, 0);
});

test("a node with no room for its title is drawn without one", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, { thisWindow: ["Bike repair"] });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Bike repair"]);

  await metacog.setViewportSize({ width: 40, height: 300 });

  await expect
    .poll(() => metacog.evaluate(() => globalThis.latestDrawing?.titles))
    .toEqual([]);
  expect(
    await metacog.evaluate(() => globalThis.latestDrawing?.circles),
  ).toHaveLength(1);
});

test("a tab Chrome reports with no title or address still gets a node", async ({
  metacog,
}) => {
  await metacog.evaluate(async () => {
    const [tab] = await chrome.tabs.query({});
    chrome.tabs.query = () => Promise.resolve([{ ...tab, title: "", url: "" }]);
    await chrome.tabs.create({ active: false });
  });

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Untitled tab"]);
});

test("a tab that is still loading shows the address it is going to", async ({
  metacog,
}) => {
  await metacog.evaluate(async () => {
    const [tab] = await chrome.tabs.query({});
    const loading = { ...tab, title: "", url: "" };
    chrome.tabs.query = () =>
      Promise.resolve([{ ...loading, pendingUrl: "https://a.test/" }]);
    await chrome.tabs.create({ active: false });
  });

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["https://a.test/"]);
});

test("opening and closing a tab redraws within 500 ms without a reload", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, {
    thisWindow: ["Bike repair", "Night trains"],
  });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual(["Bike repair", "Night trains"]);
  const loadedAt = await metacog.evaluate(() => performance.timeOrigin);

  const times = await metacog.evaluate(async (url) => {
    const now = () => performance.timeOrigin + performance.now();
    const drawnAfter = async (startMs: number, isDrawn: () => boolean) => {
      while (!isDrawn()) await new Promise(requestAnimationFrame);
      return (globalThis.latestDrawing?.drawnAtMs ?? Infinity) - startMs;
    };
    const nodeCount = () => globalThis.latestDrawing?.circles.length;
    const isTitleDrawn = () =>
      globalThis.latestDrawing?.titles.some(({ text }) => text === "Added") ??
      false;
    const titleReported = new Promise<number>((resolve) => {
      chrome.tabs.onUpdated.addListener((_tabId, change) => {
        if (change.title === "Added") resolve(now());
      });
    });

    const openedAtMs = now();
    const opening = chrome.tabs.create({ url, active: false });
    const nodeMs = await drawnAfter(openedAtMs, () => nodeCount() === 3);
    const titleMs = await drawnAfter(await titleReported, isTitleDrawn);

    const { id } = await opening;
    if (id === undefined) throw new Error("The tab has no id");
    const closedAtMs = now();
    await chrome.tabs.remove(id);
    const closeMs = await drawnAfter(closedAtMs, () => nodeCount() === 2);
    return { nodeMs, titleMs, closeMs };
  }, pageTitled("Added"));

  expect(times.nodeMs).toBeLessThan(500);
  expect(times.titleMs).toBeLessThan(500);
  expect(times.closeMs).toBeLessThan(500);
  expect(
    await metacog.evaluate(() =>
      globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
    ),
  ).toEqual(["Bike repair", "Night trains"]);
  expect(await metacog.evaluate(() => performance.timeOrigin)).toBe(loadedAt);
});

test("the keyboard alone reaches every node and selects one in another window", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, {
    thisWindow: ["Bike repair", "Night trains"],
    otherWindow: ["Garden plans", "Paint colors", "Soup recipes"],
  });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual([
      "Bike repair",
      "Garden plans",
      "Night trains",
      "Paint colors",
      "Soup recipes",
    ]);
  await metacog.bringToFront();
  const focusedButton = metacog.locator("button:focus");

  await metacog.keyboard.press("Tab");
  const reached = new Set<string | null>();
  for (let step = 0; step < 5; step += 1) {
    const focusedTitle = await focusedButton.textContent();
    reached.add(focusedTitle);
    await expect
      .poll(() =>
        metacog.evaluate(() => {
          const { circles = [], titles = [] } = globalThis.latestDrawing ?? {};
          const rings = circles.filter(({ filled }) => !filled);
          return rings.map((ring) => {
            const distance = ({ x, y }: { x: number; y: number }) =>
              Math.hypot(x - ring.x, y - ring.y);
            const [closest] = titles.toSorted(
              (a, b) => distance(a) - distance(b),
            );
            return closest.text;
          });
        }),
      )
      .toEqual([focusedTitle]);
    await metacog.keyboard.press("ArrowRight");
  }
  expect([...reached].sort()).toEqual([
    "Bike repair",
    "Garden plans",
    "Night trains",
    "Paint colors",
    "Soup recipes",
  ]);

  while ((await focusedButton.textContent()) !== "Soup recipes") {
    await metacog.keyboard.press("ArrowRight");
  }
  await metacog.keyboard.press("Enter");

  await expect
    .poll(() =>
      metacog.evaluate(async () => {
        const { id } = await chrome.windows.getLastFocused();
        const [tab] = await chrome.tabs.query({ windowId: id, active: true });
        return tab.title;
      }),
    )
    .toBe("Soup recipes");
});

test("each arrow key moves focus in its own direction", async ({ metacog }) => {
  const oneColumn = { width: 170, height: 600 };
  const oneRow = { width: 1300, height: 64 };
  const focusedButton = metacog.locator("button:focus");
  const drawnTitles = () =>
    metacog.evaluate(() => globalThis.latestDrawing?.titles ?? []);

  await metacog.setViewportSize(oneColumn);
  await openGroupedTabs(metacog, {
    thisWindow: ["Bike repair", "Night trains", "Paint colors"],
  });
  await expect
    .poll(async () => (await drawnTitles()).map(({ text }) => text).sort())
    .toEqual(["Bike repair", "Night trains", "Paint colors"]);
  await metacog.bringToFront();
  const [top, middle, bottom] = (await drawnTitles()).toSorted(
    (a, b) => a.y - b.y,
  );

  await metacog.locator("button", { hasText: middle.text }).focus();
  await metacog.keyboard.press("ArrowDown");
  await expect(focusedButton).toHaveText(bottom.text);
  await metacog.locator("button", { hasText: middle.text }).focus();
  await metacog.keyboard.press("ArrowUp");
  await expect(focusedButton).toHaveText(top.text);

  await metacog.setViewportSize(oneRow);
  await expect
    .poll(async () => new Set((await drawnTitles()).map(({ y }) => y)).size)
    .toBe(1);
  const [left, center, right] = (await drawnTitles()).toSorted(
    (a, b) => a.x - b.x,
  );

  await metacog.locator("button", { hasText: center.text }).focus();
  await metacog.keyboard.press("ArrowRight");
  await expect(focusedButton).toHaveText(right.text);
  await metacog.locator("button", { hasText: center.text }).focus();
  await metacog.keyboard.press("ArrowLeft");
  await expect(focusedButton).toHaveText(left.text);
});

test("the ring disappears when focus leaves the graph", async ({ metacog }) => {
  await openGroupedTabs(metacog, { thisWindow: ["Bike repair"] });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Bike repair"]);
  const [node] = await metacog.evaluate(
    () => globalThis.latestDrawing?.circles ?? [],
  );
  const circlesAroundNode = () =>
    metacog.evaluate(
      (node) =>
        globalThis.latestDrawing?.circles
          .filter(({ x, y }) => x === node.x && y === node.y)
          .filter(({ radius }) => radius > node.radius)
          .map(({ filled }) => ({ filled })),
      node,
    );
  await metacog.bringToFront();
  await metacog.keyboard.press("Tab");
  await expect.poll(circlesAroundNode).toEqual([{ filled: false }]);

  await metacog.keyboard.press("Tab");

  await expect.poll(circlesAroundNode).toEqual([]);
});

test("the ring is hidden while the window isn't focused", async ({
  metacog,
}) => {
  await openGroupedTabs(metacog, { thisWindow: ["Bike repair"] });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(["Bike repair"]);
  const [node] = await metacog.evaluate(
    () => globalThis.latestDrawing?.circles ?? [],
  );
  const circlesAroundNode = () =>
    metacog.evaluate(
      (node) =>
        globalThis.latestDrawing?.circles
          .filter(({ x, y }) => x === node.x && y === node.y)
          .filter(({ radius }) => radius > node.radius)
          .map(({ filled }) => ({ filled })),
      node,
    );
  await metacog.bringToFront();
  await metacog.keyboard.press("Tab");
  await expect.poll(circlesAroundNode).toEqual([{ filled: false }]);

  await metacog.evaluate(() => {
    document.hasFocus = () => false;
    document.activeElement?.dispatchEvent(
      new FocusEvent("focusout", { bubbles: true }),
    );
    dispatchEvent(new FocusEvent("blur"));
  });

  await expect.poll(circlesAroundNode).toEqual([]);
  await expect(metacog.locator("button:focus")).toHaveText("Bike repair");
});

test("the Tab key's stop follows the focused node", async ({ metacog }) => {
  await openGroupedTabs(metacog, {
    thisWindow: ["Bike repair", "Night trains"],
  });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual(["Bike repair", "Night trains"]);
  await metacog.bringToFront();
  const focusedButton = metacog.locator("button:focus");
  await metacog.keyboard.press("Tab");
  const first = await focusedButton.textContent();
  await metacog.keyboard.press("ArrowRight");
  const second = await focusedButton.textContent();
  expect(second).not.toBe(first);

  await metacog.keyboard.press("Tab");
  await expect(focusedButton).toHaveCount(0);
  await metacog.keyboard.press("Shift+Tab");

  await expect(focusedButton).toHaveText([second ?? ""]);
});

test("the graph is one stop for the Tab key", async ({ metacog }) => {
  await openGroupedTabs(metacog, {
    thisWindow: ["Bike repair", "Night trains"],
  });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual(["Bike repair", "Night trains"]);
  await metacog.bringToFront();
  const focusedButton = metacog.locator("button:focus");

  await metacog.keyboard.press("Tab");
  await expect(focusedButton).toHaveCount(1);
  await metacog.keyboard.press("Tab");

  await expect(focusedButton).toHaveCount(0);
});

test("closing the focused node's tab moves focus to another node", async ({
  metacog,
}) => {
  const opened = ["Bike repair", "Night trains", "Paint colors"];
  await openGroupedTabs(metacog, { thisWindow: opened });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual(opened);
  await metacog.bringToFront();
  await metacog.keyboard.press("Tab");
  const closed = await metacog.locator("button:focus").textContent();

  await metacog.evaluate(async (title) => {
    const tabs = await chrome.tabs.query({});
    const closing = tabs.find((tab) => tab.title === title);
    if (closing?.id !== undefined) await chrome.tabs.remove(closing.id);
  }, closed);

  const left = opened.filter((title) => title !== closed);
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual(left);
  const buttons = await metacog.locator("button").allTextContents();
  expect(buttons.sort()).toEqual(left);
  const focusedTitle = await metacog.locator("button:focus").textContent();
  expect(left).toContain(focusedTitle);
  await expect
    .poll(() =>
      metacog.evaluate(() => {
        const { circles = [], titles = [] } = globalThis.latestDrawing ?? {};
        const rings = circles.filter(({ filled }) => !filled);
        return rings.map((ring) => {
          const distance = ({ x, y }: { x: number; y: number }) =>
            Math.hypot(x - ring.x, y - ring.y);
          const [closest] = titles.toSorted(
            (a, b) => distance(a) - distance(b),
          );
          return closest.text;
        });
      }),
    )
    .toEqual([focusedTitle]);
});

test("closing a tab leaves focus alone when no node has it", async ({
  metacog,
}) => {
  const opened = ["Bike repair", "Night trains"];
  await openGroupedTabs(metacog, { thisWindow: opened });
  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text).sort(),
      ),
    )
    .toEqual(opened);
  await metacog.bringToFront();
  const focusedButton = metacog.locator("button:focus");
  await metacog.keyboard.press("Tab");
  const closed = await focusedButton.textContent();
  await metacog.keyboard.press("Tab");
  await expect(focusedButton).toHaveCount(0);

  await metacog.evaluate(async (title) => {
    const tabs = await chrome.tabs.query({});
    const closing = tabs.find((tab) => tab.title === title);
    if (closing?.id !== undefined) await chrome.tabs.remove(closing.id);
  }, closed);

  await expect
    .poll(() =>
      metacog.evaluate(() =>
        globalThis.latestDrawing?.titles.map(({ text }) => text),
      ),
    )
    .toEqual(opened.filter((title) => title !== closed));
  await expect(focusedButton).toHaveCount(0);
});
