import { searchText } from "./search.ts";
import type { SessionPage } from "./session.ts";

export type PageToRead = Pick<SessionPage, "title" | "address">;

const textFrom = {
  title: ({ title }: PageToRead) => title,
  "title and site": ({ title, address }: PageToRead) =>
    `${title} ${siteOf(address)}`,
  "title and address": ({ title, address }: PageToRead) =>
    `${title} ${siteOf(address)} ${wordsIn(address)}`,
} as const;

export type TextFrom = keyof typeof textFrom;
export const textChoices: readonly TextFrom[] = [
  "title",
  "title and site",
  "title and address",
];

export function pageText(page: PageToRead, from: TextFrom): string {
  return (searchText(page.address) ?? textFrom[from](page)).trim();
}

export function textsOf(
  pages: readonly PageToRead[],
  from: TextFrom,
): string[] {
  return pages.map((page) => pageText(page, from));
}

function siteOf(address: string): string {
  const names = URL.parse(address)
    ?.hostname.replace(/^www\./, "")
    .split(".");
  return (names ?? []).slice(0, -1).join(" ");
}

function wordsIn(address: string): string {
  const path = URL.parse(address)?.pathname ?? "";
  return (decode(path).match(/\p{L}+/gu) ?? []).join(" ");
}

function decode(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}
