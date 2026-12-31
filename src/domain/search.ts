const searchEngines: readonly { resultsPage: RegExp; textIn: string[] }[] = [
  {
    resultsPage: /^google\.(com|cat|(com?\.)?[a-z]{2})\/search$/,
    textIn: ["q"],
  },
  {
    resultsPage: /^(cn\.)?bing\.com\/((images|videos|news)\/)?search$/,
    textIn: ["q"],
  },
  {
    resultsPage:
      /^([a-z]+\.)?search\.yahoo\.com\/((images|video|news)\/)?search(;.*)?$/,
    textIn: ["p"],
  },
  { resultsPage: /^search\.yahoo\.co\.jp\/search$/, textIn: ["p"] },
  { resultsPage: /^((noai|safe|start)\.)?duckduckgo\.com\/$/, textIn: ["q"] },
  {
    resultsPage: /^search\.brave\.com\/(search|images|videos|news)$/,
    textIn: ["q"],
  },
  {
    resultsPage: /^ecosia\.org\/(search|images|videos|news)$/,
    textIn: ["q"],
  },
  { resultsPage: /^qwant\.com\/$/, textIn: ["q"] },
  { resultsPage: /^startpage\.com\/sp\/search$/, textIn: ["q", "query"] },
  {
    resultsPage:
      /^(ya\.ru|yandex\.(com|ru|by|kz|com\.tr))\/((images|video)\/)?search\/?$/,
    textIn: ["text"],
  },
  { resultsPage: /^baidu\.com\/s$/, textIn: ["wd", "word"] },
  {
    resultsPage: /^search\.naver\.com\/search\.naver$/,
    textIn: ["query"],
  },
  { resultsPage: /^search\.daum\.net\/search$/, textIn: ["q"] },
  { resultsPage: /^sogou\.com\/web$/, textIn: ["query"] },
  { resultsPage: /^so\.com\/s$/, textIn: ["q"] },
  { resultsPage: /^search\.seznam\.cz\/$/, textIn: ["q"] },
  { resultsPage: /^coccoc\.com\/search$/, textIn: ["query"] },
  { resultsPage: /^privacywall\.org\/search\/secure\/$/, textIn: ["q"] },
  { resultsPage: /^yep\.com\/(web)?$/, textIn: ["q"] },
  { resultsPage: /^kagi\.com\/search$/, textIn: ["q"] },
  { resultsPage: /^mojeek\.com\/search$/, textIn: ["q"] },
];

export function searchText(address: string): string | undefined {
  const url = URL.parse(address);
  if (!url || isGoogleAiMode(url)) return undefined;
  const page = url.hostname.replace(/^www\./, "") + url.pathname;
  return searchEngines
    .find(({ resultsPage }) => resultsPage.test(page))
    ?.textIn.map((name) => url.searchParams.get(name)?.trim())
    .find((text) => text);
}

function isGoogleAiMode({ searchParams }: URL): boolean {
  return searchParams.get("udm") === "50";
}
