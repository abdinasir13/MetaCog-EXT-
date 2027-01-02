import { searchText } from "./search.ts";
import type { SessionPage } from "./session.ts";
import type { HowAlike } from "./grouping.ts";

export function addSameSite(
  howAlike: HowAlike,
  pages: readonly Pick<SessionPage, "address">[],
  sameSiteBonus: number,
): HowAlike {
  const sites = pages.map(({ address }) =>
    searchText(address) === undefined
      ? URL.parse(address)?.hostname
      : undefined,
  );
  return (page, otherPage) => {
    const sameSite = Boolean(sites[page]) && sites[page] === sites[otherPage];
    return howAlike(page, otherPage) + (sameSite ? sameSiteBonus : 0);
  };
}
