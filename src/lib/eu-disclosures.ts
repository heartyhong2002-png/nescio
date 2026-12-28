import { XMLParser } from "fast-xml-parser";
import { decode as decodeHtml } from "he";
import type { StockDisclosureItem } from "./stock-signals";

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

const EUROPEAN_SUFFIXES = [".L", ".DE", ".PA", ".AS", ".SW"];

function isEuTicker(ticker: string): boolean {
  const upper = ticker.trim().toUpperCase();
  return EUROPEAN_SUFFIXES.some((s) => upper.endsWith(s));
}

function extractSimpleEnglishName(name: string): string | undefined {
  const paren = name.match(/\(([A-Za-z0-9&.\-\s]{2,})\)/);
  if (paren?.[1]?.trim()) return paren[1].trim();
  const trimmed = name.trim();
  if (trimmed && !/[가-힣]/.test(trimmed) && /[A-Za-z]{2,}/.test(trimmed)) return trimmed;
  return undefined;
}

const EU_DISCLOSURE_TIMEOUT_MS = 3_500;
const EU_DISCLOSURE_CACHE_TTL_MS = 5 * 60 * 1000;

const EU_CACHE = new Map<string, { items: StockDisclosureItem[]; expiresAt: number }>();

const EU_COMPANY_QUERY_MAP: Record<string, string> = {
  "AZN.L": "AstraZeneca",
  "SHEL.L": "Shell",
  "HSBA.L": "HSBC",
  "ULVR.L": "Unilever",
  "BP.L": "BP",
  "GSK.L": "GSK",
  "RIO.L": "Rio Tinto",
  "BARC.L": "Barclays",
  "LLOY.L": "Lloyds",
  "BA.L": "BAE Systems",
  "RR.L": "Rolls-Royce",
  "DGE.L": "Diageo",
  "SAP.DE": "SAP",
  "SIE.DE": "Siemens",
  "ALV.DE": "Allianz",
  "MBG.DE": "Mercedes-Benz",
  "BMW.DE": "BMW",
  "VOW3.DE": "Volkswagen",
  "DTE.DE": "Deutsche Telekom",
  "IFX.DE": "Infineon",
  "RHM.DE": "Rheinmetall",
  "ADS.DE": "Adidas",
  "MC.PA": "LVMH",
  "OR.PA": "L'Oreal",
  "AIR.PA": "Airbus",
  "RMS.PA": "Hermes",
  "TTE.PA": "TotalEnergies",
  "SAN.PA": "Sanofi",
  "SU.PA": "Schneider Electric",
  "BNP.PA": "BNP Paribas",
  "ASML.AS": "ASML",
  "ADYEN.AS": "Adyen",
  "INGA.AS": "ING Groep",
  "PHIA.AS": "Philips",
  "NESN.SW": "Nestle",
  "NOVN.SW": "Novartis",
  "ROG.SW": "Roche",
  "UBSG.SW": "UBS",
  "ABBN.SW": "ABB",
};

function decodeXmlText(raw: string): string {
  return decodeHtml(raw.replace(/<[^>]+>/g, " "))
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
}

export function classifyEuDisclosureCategory(title: string): StockDisclosureItem["category"] {
  const lower = title.toLowerCase();
  if (/result|earning|quarter|annual|financial|revenue|profit|q[1-4]\b|halbjahr|umsatz|résultat|chiffre/i.test(lower)) {
    return "실적/재무";
  }
  if (/buyback|repurchase|dividend|share transaction|own shares|kapital|actions propres|rückkauf/i.test(lower)) {
    return "자본/주주환원";
  }
  if (/voting|director|board|holding|acquisition|merger|stimmrecht|vorstand|acquisition/i.test(lower)) {
    return "지분/지배구조";
  }
  return "IR/기타";
}

export function buildEuDisclosureFeedConfig(
  ticker: string,
  companyName?: string,
): { url: string; author: string; companyTerm: string } | null {
  const normalized = ticker.trim().toUpperCase();
  if (!isEuTicker(normalized)) return null;

  const rawTerm =
    EU_COMPANY_QUERY_MAP[normalized] ||
    (companyName ? extractSimpleEnglishName(companyName) : undefined) ||
    normalized.split(".")[0];
  const companyTerm = rawTerm
    .replace(/,?\s*\b(?:PLC|AG|SE|SA|NV|N\.V\.|Limited|Ltd\.?)\b\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!companyTerm) return null;

  if (normalized.endsWith(".L")) {
    const q = `${companyTerm} site:investegate.co.uk`;
    return {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-GB&gl=GB&ceid=GB:en`,
      author: "영국 RNS(Investegate)",
      companyTerm,
    };
  }
  if (normalized.endsWith(".DE")) {
    const q = `${companyTerm} (site:eqs-news.com OR site:dgap.de)`;
    return {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=de&gl=DE&ceid=DE:de`,
      author: "독일 EQS·DGAP 공시",
      companyTerm,
    };
  }
  if (normalized.endsWith(".PA")) {
    const q = `${companyTerm} (site:actusnews.com OR site:globenewswire.com OR site:eqs-news.com)`;
    return {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=fr&gl=FR&ceid=FR:fr`,
      author: "프랑스·유럽 공식 공시",
      companyTerm,
    };
  }
  if (normalized.endsWith(".AS")) {
    const q = `${companyTerm} (site:globenewswire.com OR site:eqs-news.com)`;
    return {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en&gl=NL&ceid=NL:en`,
      author: "네덜란드·유럽 공식 공시",
      companyTerm,
    };
  }
  // .SW
  const q = `${companyTerm} (site:eqs-news.com OR site:globenewswire.com)`;
  return {
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=de-CH&gl=CH&ceid=CH:de`,
    author: "스위스·유럽 공식 공시",
    companyTerm,
  };
}

export function parseEuDisclosureRss(
  xml: string,
  ticker: string,
  author: string,
  _companyTerm?: string,
  limit = 5,
): StockDisclosureItem[] {
  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }
  const entries = asArray((parsed.rss as { channel?: { item?: unknown } } | undefined)?.channel?.item);
  const items: StockDisclosureItem[] = [];

  for (let i = 0; i < entries.length; i += 1) {
    const rec = (entries[i] ?? {}) as Record<string, unknown>;
    let title = decodeXmlText(xmlNodeText(rec.title))
      .replace(/\s+-\s+(?:Investegate|EQS News|GlobeNewswire|Actusnews|DGAP)$/i, "")
      .trim();
    const link = xmlNodeText(rec.link).trim();
    const pubDate = xmlNodeText(rec.pubDate).trim();
    if (!title || !link) continue;

    // 거래소 안내·휴장일 등 일반 페이지 노이즈만 제외 (RNS/EQS 헤드라인 자체는 회사명을 생략하는 경우가 많음)
    const titleLower = title.toLowerCase();
    if (/trading hours|holidays|stock market and infrastructure|real-time stock market data/i.test(titleLower)) {
      continue;
    }

    const parsedDate = pubDate ? new Date(pubDate) : null;
    const dateIso =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString().slice(0, 10) : "";

    title = title.length > 140 ? `${title.slice(0, 140).trim()}…` : title;
    items.push({
      id: `eu-disc-${ticker}-${i}-${dateIso}`,
      title,
      date: dateIso || "최근",
      author,
      category: classifyEuDisclosureCategory(title),
      url: link,
    });
    if (items.length >= limit) break;
  }

  return items;
}

/**
 * 유럽 5대 거래소(.L/.DE/.PA/.AS/.SW) 공식 규제 공시(RNS·EQS·GlobeNewswire)를 수집한다.
 */
export async function fetchEuDisclosures(
  ticker: string,
  companyName?: string,
  limit = 5,
): Promise<StockDisclosureItem[]> {
  const normalized = ticker.trim().toUpperCase();
  if (!isEuTicker(normalized)) return [];

  const cacheKey = `${normalized}:${limit}`;
  const cached = EU_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const config = buildEuDisclosureFeedConfig(normalized, companyName);
  if (!config) return [];

  try {
    const res = await fetch(config.url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(EU_DISCLOSURE_TIMEOUT_MS),
    });
    if (!res.ok) return cached?.items ?? [];
    const xml = await res.text();
    const items = parseEuDisclosureRss(xml, normalized, config.author, config.companyTerm, limit);
    EU_CACHE.set(cacheKey, { items, expiresAt: Date.now() + EU_DISCLOSURE_CACHE_TTL_MS });
    return items;
  } catch (error) {
    console.warn(`[eu-disclosures] ${normalized} 공시 조회 실패:`, error instanceof Error ? error.message : error);
    return cached?.items ?? [];
  }
}
