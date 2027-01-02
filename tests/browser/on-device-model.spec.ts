import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import type { PageToRead } from "../../src/domain/page-text.ts";
import { createOnDeviceModel } from "../../src/on-device-model.ts";
import { expect, stopBackgroundCode, test } from "../extension.ts";
import { sessionsIn } from "../model-comparison/sessions.ts";

const [session] = sessionsIn(new URL("../sessions/tuning/", import.meta.url));

test("the background code compares a made-up session's pages exactly as the accuracy check does, with no network requests", async ({
  metacog,
  outsideRequests,
}) => {
  const expected = await createOnDeviceModel(readFile).comparePages(session);

  const reply = await comparePages(metacog, session);

  expect(reply).toEqual({
    alike: session.map((_, page) =>
      session.map((_, otherPage) => expected(page, otherPage)),
    ),
  });
  expect(outsideRequests).toEqual([]);
});

test("after Chrome stops the background code, pages are compared as before", async ({
  context,
  metacog,
}) => {
  const pages = session.slice(0, 5);
  const before = await comparePages(metacog, pages);
  expect(before).toHaveProperty("alike");

  await stopBackgroundCode(context, metacog);

  expect(await comparePages(metacog, pages)).toEqual(before);
});

function comparePages(
  metacog: Page,
  pages: readonly PageToRead[],
): Promise<unknown> {
  return metacog.evaluate(
    (pagesToCompare) => chrome.runtime.sendMessage({ pagesToCompare }),
    pages.map(({ title, address }) => ({ title, address })),
  );
}
