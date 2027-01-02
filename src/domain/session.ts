type Opening =
  { opened: "typed" | "searched" } | { opened: "link"; fromPage: number };

export type SessionPage = {
  title: string;
  address: string;
  realTask: string;
} & Opening;

export function parseSession(text: string): SessionPage[] {
  const lines = text.trimEnd();
  if (lines === "") throw new Error("The session has no pages");
  return lines.split("\n").map((line, index) => parsePage(line, index + 1));
}

function parsePage(line: string, pageNumber: number): SessionPage {
  const reject = (problem: string) =>
    new Error(`Page ${String(pageNumber)}: ${problem}`);
  const page = parseObject(line);
  if (!page) throw reject("must be one JSON object on one line");

  const { title, address, realTask, opened, fromPage, ...otherFields } = page;
  if (Object.keys(otherFields).length > 0) {
    throw reject(
      'can only have "title", "address", "realTask", "opened", and "fromPage"',
    );
  }
  if (typeof title !== "string") throw reject('"title" must be text');
  if (typeof address !== "string" || !URL.canParse(address)) {
    throw reject('"address" must be a full web address');
  }
  if (typeof realTask !== "string" || realTask.trim() === "") {
    throw reject('"realTask" must be text that isn\'t blank');
  }

  switch (opened) {
    case "link":
      if (!isEarlierPage(fromPage, pageNumber)) {
        throw reject('"fromPage" must be the number of an earlier page');
      }
      return { title, address, realTask, opened, fromPage };
    case "typed":
    case "searched":
      if (fromPage !== undefined) {
        throw reject('only a page opened by a link can have "fromPage"');
      }
      return { title, address, realTask, opened };
    default:
      throw reject('"opened" must be "typed", "searched", or "link"');
  }
}

function parseObject(line: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(line);
    return isObject(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEarlierPage(value: unknown, pageNumber: number): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value < pageNumber
  );
}
