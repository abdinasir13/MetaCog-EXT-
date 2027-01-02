import { searchText } from "../../src/domain/search.ts";
import type { SessionPage } from "../../src/domain/session.ts";
import type { HowAlike } from "./candidates.ts";

export function addSameSite(
  howAlike: HowAlike,
  pages: readonly Pick<SessionPage, "address">[],
  sameSiteBonus: number,
): HowAlike {
  const sites = pages.map(({ address }) =>
    searchText(address) === undefined ? new URL(address).hostname : undefined,
  );
  return (page, otherPage) => {
    const sameSite =
      sites[page] !== undefined && sites[page] === sites[otherPage];
    return howAlike(page, otherPage) + (sameSite ? sameSiteBonus : 0);
  };
}
