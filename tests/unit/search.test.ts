import * as fc from "fast-check";
import { expect, test } from "vitest";
import { searchText } from "../../src/domain/search.ts";

const nightTrains = [
  ["Google", "https://www.google.com/search?q=night+trains&sourceid=chrome"],
  ["Google", "https://google.com/search?q=night+trains"],
  ["Google", "https://www.google.de/search?q=night+trains"],
  ["Google", "https://www.google.co.uk/search?q=night+trains"],
  ["Google", "https://www.google.com.au/search?q=night+trains"],
  ["Google", "https://www.google.cat/search?q=night+trains"],
  ["Google images", "https://www.google.com/search?udm=2&q=night+trains"],
  ["Google news", "https://www.google.com/search?q=night+trains&tbm=nws"],
  ["Bing", "https://www.bing.com:443/search?q=night+trains&toWww=1"],
  ["Bing", "https://cn.bing.com/search?q=night+trains&FORM=000017"],
  ["Bing images", "https://www.bing.com/images/search?q=night+trains&first=1"],
  ["Bing videos", "https://www.bing.com/videos/search?q=night+trains"],
  ["Bing news", "https://www.bing.com/news/search?q=night+trains"],
  ["Yahoo", "https://search.yahoo.com/search?p=night+trains"],
  [
    "Yahoo",
    "https://uk.search.yahoo.com/search;_ylt=A2RR;_ylu=Y29?p=night+trains",
  ],
  [
    "Yahoo images",
    "https://search.yahoo.com/images/search;_ylt=A2RR?p=night+trains",
  ],
  [
    "Yahoo videos",
    "https://search.yahoo.com/video/search;_ylt=A2RR?p=night+trains",
  ],
  [
    "Yahoo news",
    "https://search.yahoo.com/news/search;_ylt=A2RR?p=night+trains",
  ],
  ["Yahoo Japan", "https://search.yahoo.co.jp/search?p=night+trains&ei=UTF-8"],
  ["DuckDuckGo", "https://duckduckgo.com/?q=night+trains&ia=web"],
  ["DuckDuckGo", "https://noai.duckduckgo.com/?q=night+trains"],
  ["DuckDuckGo", "https://start.duckduckgo.com/?q=night+trains"],
  ["DuckDuckGo", "https://safe.duckduckgo.com/?q=night+trains"],
  [
    "DuckDuckGo images",
    "https://duckduckgo.com/?q=night+trains&ia=images&iax=images",
  ],
  ["Brave", "https://search.brave.com/search?q=night+trains&source=web"],
  ["Brave images", "https://search.brave.com/images?q=night+trains&source=web"],
  ["Brave videos", "https://search.brave.com/videos?q=night+trains&source=web"],
  ["Brave news", "https://search.brave.com/news?q=night+trains&source=web"],
  ["Ecosia", "https://www.ecosia.org/search?method=index&q=night+trains"],
  ["Ecosia images", "https://www.ecosia.org/images?q=night+trains"],
  ["Ecosia videos", "https://www.ecosia.org/videos?q=night+trains"],
  ["Ecosia news", "https://www.ecosia.org/news?q=night+trains"],
  ["Qwant", "https://www.qwant.com/?q=night+trains&t=web"],
  ["Startpage", "https://www.startpage.com/sp/search?q=night+trains"],
  [
    "Startpage",
    "https://www.startpage.com/sp/search?query=night+trains&cat=web",
  ],
  ["Yandex", "https://yandex.com/search?text=night+trains"],
  ["Yandex", "https://yandex.com.tr/search/?text=night+trains&lr=11508"],
  ["Yandex", "https://ya.ru/search/?text=night+trains"],
  ["Yandex", "https://yandex.ru/search/?text=night+trains"],
  ["Yandex", "https://yandex.by/search/?text=night+trains"],
  ["Yandex", "https://yandex.kz/search/?text=night+trains"],
  ["Yandex images", "https://yandex.com/images/search?text=night+trains"],
  ["Yandex videos", "https://yandex.com/video/search?text=night+trains"],
  ["Baidu", "https://www.baidu.com/s?ie=utf-8&wd=night+trains"],
  ["Baidu", "https://www.baidu.com/s?word=night+trains"],
  ["Naver", "https://search.naver.com/search.naver?ie=utf8&query=night+trains"],
  ["Daum", "https://search.daum.net/search?w=tot&q=night+trains"],
  ["Sogou", "https://www.sogou.com/web?ie=utf8&query=night+trains"],
  ["360", "https://www.so.com/s?ie=utf-8&q=night+trains"],
  ["Seznam", "https://search.seznam.cz/?q=night+trains"],
  ["Cốc Cốc", "https://coccoc.com/search?_rr4=ebV1Ta_1&query=night+trains"],
  ["PrivacyWall", "https://www.privacywall.org/search/secure/?q=night+trains"],
  ["Yep", "https://yep.com/?q=night+trains"],
  ["Yep", "https://yep.com/web?q=night+trains"],
  ["Kagi", "https://kagi.com/search?q=night+trains"],
  ["Mojeek", "https://www.mojeek.com/search?q=night+trains"],
] as const;

test.each(nightTrains)(
  "a %s results page gives its search text: %s",
  (_, address) => {
    expect(searchText(address)).toBe("night trains");
  },
);

test.each([
  ["night%20trains", "night trains"],
  ["++night+trains%20", "night trains"],
  ["%E5%A4%9C%E8%A1%8C%E5%88%97%E8%BB%8A", "夜行列車"],
  ["夜行列車", "夜行列車"],
  ["%D9%82%D8%B7%D8%A7%D8%B1+%D8%A7%D9%84%D9%84%D9%8A%D9%84", "قطار الليل"],
  [
    "%D0%BD%D0%BE%D1%87%D0%BD%D1%8B%D0%B5+%D0%BF%D0%BE%D0%B5%D0%B7%D0%B4%D0%B0",
    "ночные поезда",
  ],
  ["c%2B%2B+a%26b+%23tag+100%25", "c++ a&b #tag 100%"],
  ["%F0%9F%9A%82", "🚂"],
])("the search text %s is read as %s", (inAddress, text) => {
  expect(searchText(`https://www.google.com/search?q=${inAddress}&hl=en`)).toBe(
    text,
  );
});

test("any search text comes back from any search engine's address", async () => {
  await fc.assert(
    fc.property(
      fc.constantFrom(...nightTrains),
      fc.string({ unit: "grapheme" }).filter((text) => text.trim() !== ""),
      ([, address], text) => {
        expect(
          searchText(address.replace("night+trains", encodeURIComponent(text))),
        ).toBe(text.trim());
      },
    ),
    { numRuns: 3000 },
  );
});

test.each([
  "https://www.youtube.com/results?search_query=night+trains",
  "https://m.youtube.com/results?q=night+trains",
  "https://github.com/search?q=night+trains&type=repositories",
  "https://www.amazon.com/s?k=night+trains&q=night+trains",
  "https://en.wikipedia.org/w/index.php?search=night+trains&q=night+trains",
  "https://stackoverflow.com/search?q=night+trains",
  "https://www.reddit.com/search/?q=night+trains",
  "https://mail.google.com/mail/u/0/?q=night+trains",
  "https://drive.google.com/drive/search?q=night+trains",
  "https://scholar.google.com/scholar?q=night+trains",
  "https://maps.google.com/maps?q=night+trains&output=search",
  "https://www.google.com/maps?q=night+trains",
  "https://www.google.com/url?q=https://night-trains.eu/",
  "https://www.bing.com/maps?q=night+trains",
  "https://search.brave.com/maps/search?q=night+trains",
  "https://search.yahoo.com/local/s?p=night+trains",
  "https://duckduckgo.com/settings?q=night+trains",
])("a page that isn't a web search gives no search text: %s", (address) => {
  expect(searchText(address)).toBeUndefined();
});

test.each([
  "https://www.google.com.example.com/search?q=night+trains",
  "https://notgoogle.com/search?q=night+trains",
  "https://google.www.com/search?q=night+trains",
  "https://www.google.example/search?q=night+trains",
  "https://wwwxbing.com/search?q=night+trains",
  "https://example.com/www.google.com/search?q=night+trains",
  "https://example.com/?from=https://www.google.com/search&q=night+trains",
  "view-source:https://www.google.com/search?q=night+trains",
  "https://www.google.com/searches?q=night+trains",
  "https://www.google.com/search/howsearchworks?q=night+trains",
])(
  "an address that only looks like a search gives no search text: %s",
  (address) => {
    expect(searchText(address)).toBeUndefined();
  },
);

test.each(nightTrains)(
  "an address almost like a %s results page gives no search text: %s",
  (_, address) => {
    const [page, query] = address.split("?");
    const [plainPage] = page.split(";");
    const dots = [...plainPage.matchAll(/\./g)].map(({ index }) => index);
    const lookalikes = [
      plainPage.replace("https://", "https://not-"),
      `${plainPage}x`,
      ...dots.map(
        (dot) => `${plainPage.slice(0, dot)}x${plainPage.slice(dot + 1)}`,
      ),
    ];

    for (const lookalike of lookalikes) {
      expect(searchText(`${lookalike}?${query}`), lookalike).toBeUndefined();
    }
  },
);

test.each([
  ["ChatGPT", "https://chatgpt.com/?q=night+trains"],
  ["Claude", "https://claude.ai/new?q=night+trains"],
  ["Gemini", "https://gemini.google.com/app?q=night+trains"],
  ["Copilot", "https://copilot.microsoft.com/?q=night+trains"],
  ["Perplexity", "https://www.perplexity.ai/search?q=night+trains"],
  ["You.com", "https://you.com/search?tbm=youchat&q=night+trains"],
  ["Duck.ai", "https://duck.ai/chat?q=night+trains"],
  ["Google AI Mode", "https://www.google.com/search?udm=50&q=night+trains"],
  [
    "Google AI Mode",
    "https://www.google.com/search?q=night+trains&cs=1&udm=50",
  ],
  ["Bing AI Mode", "https://www.bing.com/copilotsearch?q=night+trains"],
  ["Ask Brave", "https://search.brave.com/ask?q=night+trains&source=web"],
  ["Ecosia AI Chat", "https://www.ecosia.org/ai-chat?q=night+trains"],
  ["360 AI", "https://ai.so.com/search/?q=night+trains"],
])("a question typed into %s gives no search text: %s", (_, address) => {
  expect(searchText(address)).toBeUndefined();
});

test.each([
  "https://www.google.com/search?q=",
  "https://www.google.com/search?q=+%20+",
  "https://www.google.com/search",
  "https://www.google.com/",
  "https://duckduckgo.com/",
  "https://www.startpage.com/sp/search",
])("a search with no text gives no search text: %s", (address) => {
  expect(searchText(address)).toBeUndefined();
});

test.each([
  "",
  "night trains",
  "www.google.com/search?q=night+trains",
  "https://",
  "https://www.google.com:port/search?q=night+trains",
])("an address that can't be read gives no search text: '%s'", (address) => {
  expect(searchText(address)).toBeUndefined();
});

test("random text is never mistaken for a search", async () => {
  await fc.assert(
    fc.property(fc.oneof(fc.string(), fc.webUrl()), (address) => {
      expect(searchText(address)).toBeUndefined();
    }),
    { numRuns: 3000 },
  );
});
