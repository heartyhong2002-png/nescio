import { XMLParser } from "fast-xml-parser";
import { decode as decodeHtml } from "he";
import type { NewsLanguage } from "./overseas-news-helpers";
import type { NewsItem } from "./types";

/**
 * 글로벌·아시아 주요국(미국 + 동북아 4개국 + 동남아 5개국) 현지 언론사 직접 RSS / 공개 JSON 피드 수집기.
 *
 * 애그리게이터(Google News)에 의존하지 않고 각국 주요 경제·증시 언론사에서 직접 속보를 수집한다.
 * - 미국(NASDAQ/NYSE/AMEX): Yahoo Finance 종목 RSS, Seeking Alpha 종목 RSS, CNBC(Top/Investing), MarketWatch
 * - 일본(.T): NHK 경제, 동양경제(東洋経済), Yahoo!뉴스 경제, Nikkei Asia
 * - 대만(.TW/.TWO): 거형망(鉅亨網 cnyes 대만증시 API), 중앙사 재경(CNA), 자유시보 재경(LTN)
 * - 중국·홍콩(.SS/.SZ/.HK): 시나재경(新浪财经 Sina Finance API)
 * - 싱가포르(.SI): Channel NewsAsia Business, The Straits Times Business
 * - 베트남(.VN): CafeF, VnExpress Kinh doanh, Vietstock
 * - 인도네시아(.JK): Kontan Investasi, CNBC Indonesia Market
 * - 태국(.BK): Bangkok Post Business, Kaohoon(ข่าวหุ้น)
 * - 말레이시아(.KL): Malay Mail Money
 *
 * 언론사 전체 피드는 3분 인메모리 캐시하여 여러 종목 조회 시 외부 서버 부하와 응답 지연을 줄인다.
 */

const FEED_TIMEOUT_MS = 4_500;
const FEED_CACHE_TTL_MS = 3 * 60_000;

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
};

type CachedFeed = { items: NewsItem[]; expiresAt: number };
const feedCache = new Map<string, CachedFeed>();

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: true,
  processEntities: true,
});

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function xmlNodeText(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (node && typeof node === "object") {
    const rec = node as Record<string, unknown>;
    if (typeof rec["#text"] === "string" || typeof rec["#text"] === "number") return String(rec["#text"]);
    if (typeof rec.__cdata === "string") return rec.__cdata;
  }
  return "";
}

function cleanText(value: string): string {
  return decodeHtml(value.replace(/<[^>]+>/g, " "))
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
}

function extractNodeLink(node: unknown): string {
  if (typeof node === "string") return node.trim();
  const candidates = asArray(node);
  for (const item of candidates) {
    if (typeof item === "string" && item.trim()) return item.trim();
    if (item && typeof item === "object") {
      const rec = item as Record<string, unknown>;
      if (typeof rec["@_href"] === "string" && rec["@_href"].trim()) return rec["@_href"].trim();
      const text = xmlNodeText(rec).trim();
      if (text) return text;
    }
  }
  return "";
}

function parseRssXml(xml: string, source: string, language: NewsLanguage): NewsItem[] {
  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }
  const rssItems = asArray((parsed.rss as { channel?: { item?: unknown } } | undefined)?.channel?.item);
  const rdfItems = asArray((parsed["rdf:RDF"] as { item?: unknown } | undefined)?.item);
  const atomEntries = asArray((parsed.feed as { entry?: unknown } | undefined)?.entry);
  const records = rssItems.length > 0 ? rssItems : rdfItems.length > 0 ? rdfItems : atomEntries;

  const items: NewsItem[] = [];
  for (const raw of records) {
    const rec = (raw ?? {}) as Record<string, unknown>;
    const title = cleanText(xmlNodeText(rec.title));
    const link = extractNodeLink(rec.link) || xmlNodeText(rec.id).trim();
    const pubDate = (
      xmlNodeText(rec.pubDate) ||
      xmlNodeText(rec["dc:date"]) ||
      xmlNodeText(rec.updated) ||
      xmlNodeText(rec.published)
    ).trim();
    const descRaw = xmlNodeText(rec.description) || xmlNodeText(rec.summary) || xmlNodeText(rec.content);
    const description = cleanText(descRaw) || title;
    if (title && link) {
      items.push({ title, description, link, pubDate, source, language });
    }
  }
  return items;
}

async function fetchCachedFeed(
  key: string,
  loader: () => Promise<NewsItem[]>,
): Promise<NewsItem[]> {
  const hit = feedCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.items;
  try {
    const items = await loader();
    feedCache.set(key, { items, expiresAt: Date.now() + FEED_CACHE_TTL_MS });
    return items;
  } catch (error) {
    console.warn(`[local-media] ${key} 수집 실패:`, error instanceof Error ? error.message : error);
    return hit ? hit.items : [];
  }
}

async function fetchRssDirect(url: string, source: string, language: NewsLanguage): Promise<NewsItem[]> {
  return fetchCachedFeed(`rss:${source}`, async () => {
    const res = await fetch(url, {
      headers: { ...FETCH_HEADERS, Accept: "application/rss+xml, application/xml, text/xml, */*" },
      cache: "no-store",
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    return parseRssXml(xml, source, language);
  });
}

async function fetchCnyesTwStock(): Promise<NewsItem[]> {
  return fetchCachedFeed("json:cnyes-tw", async () => {
    const res = await fetch("https://api.cnyes.com/media/api/v1/newslist/category/tw_stock?limit=30", {
      headers: FETCH_HEADERS,
      cache: "no-store",
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = (await res.json()) as {
      items?: {
        data?: Array<{
          newsId?: number;
          title?: string;
          summary?: string;
          publishAt?: number;
        }>;
      };
    };
    const rows = payload.items?.data ?? [];
    return rows
      .map((row) => {
        const title = cleanText(row.title ?? "");
        const link = row.newsId ? `https://news.cnyes.com/news/id/${row.newsId}` : "";
        const pubDate =
          typeof row.publishAt === "number" && Number.isFinite(row.publishAt)
            ? new Date(row.publishAt * 1000).toISOString()
            : "";
        return {
          title,
          description: cleanText(row.summary ?? "") || title,
          link,
          pubDate,
          source: "鉅亨網(거형망)",
          language: "zh-TW" as const,
        };
      })
      .filter((item) => item.title && item.link);
  });
}

async function fetchSinaFinanceCn(): Promise<NewsItem[]> {
  return fetchCachedFeed("json:sina-cn", async () => {
    const res = await fetch(
      "https://feed.mix.sina.com.cn/api/roll/get?pageid=153&lid=2516&k=&num=30&page=1",
      {
        headers: FETCH_HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
      },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = (await res.json()) as {
      result?: {
        data?: Array<{
          title?: string;
          intro?: string;
          url?: string;
          wapurl?: string;
          ctime?: string;
          media_name?: string;
        }>;
      };
    };
    const rows = payload.result?.data ?? [];
    return rows
      .map((row) => {
        const title = cleanText(row.title ?? "");
        const link = (row.url || row.wapurl || "").trim();
        const ctimeNum = Number(row.ctime);
        const pubDate =
          Number.isFinite(ctimeNum) && ctimeNum > 0 ? new Date(ctimeNum * 1000).toISOString() : "";
        const media = cleanText(row.media_name ?? "") || "新浪财经(시나재경)";
        return {
          title,
          description: cleanText(row.intro ?? "") || title,
          link,
          pubDate,
          source: media,
          language: "zh-CN" as const,
        };
      })
      .filter((item) => item.title && item.link);
  });
}

export function buildLocalMediaKeywords(
  ticker: string,
  localName?: string,
  englishName?: string,
): { exactNames: string[]; tickerCode: string | null } {
  const normalized = ticker.trim().toUpperCase();
  const dotIdx = normalized.lastIndexOf(".");
  const tickerCode = dotIdx > 0 ? normalized.slice(0, dotIdx) : null;
  const exactNames: string[] = [];

  if (localName && localName.trim()) exactNames.push(localName.trim());

  if (englishName) {
    const firstToken = englishName.trim().split(/\s+/)[0];
    if (firstToken && firstToken.length >= 3) {
      exactNames.push(firstToken);
    }
    if (englishName.trim().length >= 3 && !exactNames.includes(englishName.trim())) {
      exactNames.push(englishName.trim());
    }
  }

  return { exactNames, tickerCode };
}

export function matchesLocalMediaArticle(
  item: Pick<NewsItem, "title" | "description">,
  keywords: { exactNames: string[]; tickerCode: string | null },
  options?: { titleOnly?: boolean },
): boolean {
  const rawHaystack = options?.titleOnly ? item.title : `${item.title} ${item.description}`;
  const haystack = rawHaystack.toLowerCase();
  for (const name of keywords.exactNames) {
    if (name && haystack.includes(name.toLowerCase())) return true;
  }
  if (keywords.tickerCode) {
    const code = keywords.tickerCode;
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (code.length >= 4) {
      // 4~6자리 종목코드는 다른 숫자열/단어의 일부로 오탐되지 않게 경계 매칭
      if (new RegExp(`(?:^|[^a-z0-9])${escaped.toLowerCase()}(?:[^a-z0-9]|$)`).test(haystack)) {
        return true;
      }
    } else if (/^[A-Z0-9]{2,3}$/.test(code)) {
      // 2~3자리 대문자 심볼(VIC, FPT, PTT, GM 등)은 일반 영단어 오탐 방지를 위해 대문자 경계 매칭
      if (new RegExp(`(?:^|[^A-Za-z0-9])${escaped}(?:[^A-Za-z0-9]|$)`).test(rawHaystack)) {
        return true;
      }
    }
  }
  return false;
}

const ASIAN_FEED_SUFFIXES = [".T", ".TW", ".TWO", ".SS", ".SZ", ".HK", ".SI", ".VN", ".JK", ".BK", ".KL"];

function isUsFeedTicker(normalized: string): boolean {
  if (ASIAN_FEED_SUFFIXES.some((s) => normalized.endsWith(s))) return false;
  return /^[A-Z]{1,5}(\.[A-Z])?$/.test(normalized);
}

/**
 * 티커의 시장(미국 + 아시아 9개국)에 맞는 현지 언론사 직접 피드를 병렬 조회하고,
 * 해당 종목과 관련된 최신 기사만 필터링하여 반환한다.
 */
export async function getNewsFromLocalMedia(
  ticker: string,
  localName?: string,
  englishName?: string,
): Promise<NewsItem[]> {
  const normalized = ticker.trim().toUpperCase();
  if (!normalized) return [];

  // 미국 주식: 종목 전용 직접 RSS(Yahoo Finance RSS · Seeking Alpha) + 미국 경제지(CNBC · MarketWatch) 병렬 수집
  if (isUsFeedTicker(normalized)) {
    const yahooSymbol = normalized.includes(".") ? normalized.replace(".", "-") : normalized;
    const [targetedSettled, broadSettled] = await Promise.all([
      Promise.allSettled([
        fetchRssDirect(
          `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(yahooSymbol)}&region=US&lang=en-US`,
          `Yahoo RSS(${yahooSymbol})`,
          "en",
        ),
        fetchRssDirect(
          `https://seekingalpha.com/api/sa/combined/${encodeURIComponent(yahooSymbol)}.xml`,
          `Seeking Alpha(${yahooSymbol})`,
          "en",
        ),
      ]),
      Promise.allSettled([
        fetchRssDirect("https://feeds.content.dowjones.io/public/rss/RSSMarketsMain", "WSJ Markets", "en"),
        fetchRssDirect("https://feeds.content.dowjones.io/public/rss/WSJcomUSBusiness", "WSJ Business", "en"),
        fetchRssDirect("https://feeds.bloomberg.com/markets/news.rss", "Bloomberg", "en"),
        fetchRssDirect("https://rss.nytimes.com/services/xml/rss/nyt/Business.xml", "New York Times", "en"),
        fetchRssDirect(
          "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114",
          "CNBC",
          "en",
        ),
        fetchRssDirect(
          "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839069",
          "CNBC Investing",
          "en",
        ),
        fetchRssDirect("https://feeds.content.dowjones.io/public/rss/mw_topstories", "MarketWatch", "en"),
        fetchRssDirect("https://feeds.npr.org/1006/rss.xml", "NPR Business", "en"),
        fetchRssDirect("https://feeds.npr.org/1001/rss.xml", "NPR News", "en"),
        fetchRssDirect("https://moxie.foxbusiness.com/google-publisher/latest.xml", "Fox Business", "en"),
        fetchRssDirect("https://abcnews.go.com/abcnews/topstories", "ABC News", "en"),
        fetchRssDirect("https://www.cbsnews.com/latest/rss/moneywatch", "CBS MoneyWatch", "en"),
        fetchRssDirect("https://feeds.nbcnews.com/nbcnews/public/business", "NBC News", "en"),
        fetchRssDirect("https://techcrunch.com/feed/", "TechCrunch", "en"),
        fetchRssDirect("https://www.theverge.com/rss/index.xml", "The Verge", "en"),
      ]),
    ]);

    const targeted = targetedSettled
      .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
      .map((item) => ({
        ...item,
        source: item.source?.startsWith("Yahoo RSS")
          ? "Yahoo Finance"
          : item.source?.startsWith("Seeking Alpha")
            ? "Seeking Alpha"
            : item.source,
      }));
    const keywords = buildLocalMediaKeywords(normalized, localName, englishName);
    // 미국 1~5자리 티커는 tickerCode가 dotIdx <= 0일 때 null이 되므로 심볼 자체를 보강
    const usKeywords = {
      exactNames: keywords.exactNames,
      tickerCode: normalized,
    };
    const broadMatched = broadSettled
      .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
      .filter((item) => matchesLocalMediaArticle(item, usKeywords, { titleOnly: true }));

    const seen = new Set<string>();
    const combined: NewsItem[] = [];
    for (const item of [...broadMatched.slice(0, 6), ...targeted.slice(0, 6)]) {
      const key = item.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
      if (combined.length >= 10) break;
    }
    return combined;
  }

  const dotIdx = normalized.lastIndexOf(".");
  if (dotIdx <= 0) return [];
  const suffix = normalized.slice(dotIdx);

  let tasks: Array<Promise<NewsItem[]>> = [];
  if (suffix === ".T") {
    tasks = [
      fetchRssDirect("https://www3.nhk.or.jp/rss/news/cat5.xml", "NHK 경제", "ja"),
      fetchRssDirect("https://www3.nhk.or.jp/rss/news/cat0.xml", "NHK 종합", "ja"),
      fetchRssDirect("https://www.asahi.com/rss/asahi/business.rdf", "朝日新聞(아사히 경제)", "ja"),
      fetchRssDirect("https://www.asahi.com/rss/asahi/newsheadlines.rdf", "朝日新聞(아사히 종합)", "ja"),
      fetchRssDirect("https://mainichi.jp/rss/etc/mainichi-flash.rss", "毎日新聞(마이니치)", "ja"),
      fetchRssDirect("https://www.jiji.com/rss/ranking.rdf", "時事通信(지지통신)", "ja"),
      fetchRssDirect("https://toyokeizai.net/list/feed/rss", "東洋経済(동양경제)", "ja"),
      fetchRssDirect("https://rss.itmedia.co.jp/rss/2.0/business.xml", "ITmedia 비즈니스", "ja"),
      fetchRssDirect("https://news.yahoo.co.jp/rss/topics/business.xml", "Yahoo!ニュース", "ja"),
      fetchRssDirect("https://asia.nikkei.com/rss/feed/nar", "Nikkei Asia", "en"),
    ];
  } else if (suffix === ".TW" || suffix === ".TWO") {
    tasks = [
      fetchCnyesTwStock(),
      fetchRssDirect("https://money.udn.com/rssfeed/news/1001/5591?ch=money", "經濟日報(UDN)", "zh-TW"),
      fetchRssDirect("https://udn.com/rssfeed/news/2/6638?ch=news", "聯合報(UDN)", "zh-TW"),
      fetchRssDirect("https://feeds.feedburner.com/rsscna/finance", "中央社(CNA)", "zh-TW"),
      fetchRssDirect("https://news.ltn.com.tw/rss/business.xml", "自由時報(LTN)", "zh-TW"),
      fetchRssDirect("https://news.pts.org.tw/xml/newsfeed.xml", "公視(PTS)", "zh-TW"),
    ];
  } else if (suffix === ".SS" || suffix === ".SZ" || suffix === ".HK") {
    tasks = [
      fetchSinaFinanceCn(),
      fetchRssDirect("https://www.scmp.com/rss/92/feed", "SCMP Business", "en"),
    ];
  } else if (suffix === ".SI") {
    tasks = [
      fetchRssDirect(
        "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6936",
        "CNA Business",
        "en",
      ),
      fetchRssDirect("https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml", "CNA News", "en"),
      fetchRssDirect("https://www.straitstimes.com/news/business/rss.xml", "The Straits Times", "en"),
    ];
  } else if (suffix === ".VN") {
    tasks = [
      fetchRssDirect("https://cafef.vn/thi-truong-chung-khoan.rss", "CafeF", "vi"),
      fetchRssDirect("https://vnexpress.net/rss/kinh-doanh.rss", "VnExpress", "vi"),
      fetchRssDirect("https://vietstock.vn/830/chung-khoan/co-phieu.rss", "Vietstock", "vi"),
      fetchRssDirect("https://tuoitre.vn/rss/kinh-doanh.rss", "Tuổi Trẻ(뚜오이쩨)", "vi"),
      fetchRssDirect("https://dantri.com.vn/rss/kinh-doanh.rss", "Dân Trí(단찌)", "vi"),
    ];
  } else if (suffix === ".JK") {
    tasks = [
      fetchRssDirect("https://investasi.kontan.co.id/rss", "Kontan", "id"),
      fetchRssDirect("https://www.cnbcindonesia.com/market/rss", "CNBC Indonesia", "id"),
      fetchRssDirect("https://finance.detik.com/rss", "Detik Finance", "id"),
      fetchRssDirect("https://rss.tempo.co/bisnis", "Tempo Bisnis", "id"),
    ];
  } else if (suffix === ".BK") {
    tasks = [
      fetchRssDirect("https://www.bangkokpost.com/rss/data/business.xml", "Bangkok Post", "en"),
      fetchRssDirect("https://www.kaohoon.com/feed", "Kaohoon(카오훈)", "th"),
      fetchRssDirect("https://www.matichon.co.th/feed", "Matichon(마티촌)", "th"),
    ];
  } else if (suffix === ".KL") {
    tasks = [
      fetchRssDirect("https://www.malaymail.com/feed/rss/money", "Malay Mail", "en"),
      fetchRssDirect("https://www.freemalaysiatoday.com/feed/", "Free Malaysia Today", "en"),
    ];
  } else if (suffix === ".L" || suffix === ".DE" || suffix === ".PA" || suffix === ".AS" || suffix === ".SW") {
    tasks = [
      fetchRssDirect("https://feeds.bbci.co.uk/news/business/rss.xml", "BBC Business", "en"),
      fetchRssDirect("https://www.theguardian.com/uk/business/rss", "The Guardian Business", "en"),
      fetchRssDirect("https://rss.dw.com/xml/rss-en-bus", "DW Business", "en"),
    ];
  } else {
    return [];
  }

  const settled = await Promise.allSettled(tasks);
  const allItems = settled.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const keywords = buildLocalMediaKeywords(normalized, localName, englishName);

  return allItems.filter((item) => matchesLocalMediaArticle(item, keywords)).slice(0, 10);
}
