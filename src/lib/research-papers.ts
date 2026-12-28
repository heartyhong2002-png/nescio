import { XMLParser } from "fast-xml-parser";
import { decode as decodeHtml } from "he";
import type { NewsItem } from "./types";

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

export type ResearchPaperItem = {
  title: string;
  link: string;
  pubDate: string;
  source: string;
  kind: "paper" | "report";
  authors?: string[];
  venue?: string;
  citationCount?: number;
  summary: string;
};

const RESEARCH_TIMEOUT_MS = 3_500;
const RESEARCH_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6시간 캐시 (논문·보고서는 변동 주기가 김)
const FETCH_HEADERS = {
  "User-Agent": "NescioResearch/1.0 (https://github.com/heartyhong2002-png/nescio)",
};

const RESEARCH_CACHE = new Map<string, { items: ResearchPaperItem[]; expiresAt: number }>();

const THINK_TANK_SITES =
  "(site:imf.org OR site:bis.org OR site:oecd.org OR site:worldbank.org OR site:nber.org OR site:brookings.edu OR site:piie.com OR site:csis.org OR site:mckinsey.com OR site:bcg.com OR site:goldmansachs.com OR site:jpmorgan.com)";

function cleanXmlText(raw: string): string {
  return decodeHtml(raw.replace(/<[^>]+>/g, " "))
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildThinkTankReportQuery(topic: string): string {
  const cleaned = topic.trim();
  if (!cleaned) return "";
  return `${THINK_TANK_SITES} (${cleaned})`;
}

export function parseOpenAlexWorks(payload: unknown, limit = 4): ResearchPaperItem[] {
  const results = (payload as { results?: unknown[] } | null)?.results;
  if (!Array.isArray(results)) return [];

  const items: ResearchPaperItem[] = [];
  for (const raw of results) {
    const work = raw as Record<string, unknown>;
    const title = typeof work.title === "string" ? cleanXmlText(work.title) : "";
    const doi = typeof work.doi === "string" && work.doi.startsWith("http") ? work.doi : "";
    const primaryLoc = work.primary_location as { landing_page_url?: string; source?: { display_name?: string } } | undefined;
    const link = doi || (typeof primaryLoc?.landing_page_url === "string" ? primaryLoc.landing_page_url : "");
    if (!title || !link) continue;

    const pubDate =
      typeof work.publication_date === "string" && work.publication_date
        ? work.publication_date
        : typeof work.publication_year === "number"
          ? `${work.publication_year}-01-01`
          : "";
    const authorships = Array.isArray(work.authorships) ? work.authorships : [];
    const authors = authorships
      .slice(0, 3)
      .map((a) => (a as { author?: { display_name?: string } })?.author?.display_name?.trim())
      .filter((n): n is string => Boolean(n));
    const venue = primaryLoc?.source?.display_name?.trim() || undefined;
    const citationCount = typeof work.cited_by_count === "number" ? work.cited_by_count : undefined;

    const metaParts = [
      venue ? `저널: ${venue}` : null,
      authors.length > 0 ? `저자: ${authors.join(", ")}` : null,
      citationCount !== undefined && citationCount > 0 ? `피인용 ${citationCount}회` : null,
    ].filter(Boolean);

    items.push({
      title,
      link,
      pubDate,
      source: "OpenAlex 논문",
      kind: "paper",
      authors,
      venue,
      citationCount,
      summary: metaParts.length > 0 ? metaParts.join(" · ") : "학술 연구 논문",
    });
    if (items.length >= limit) break;
  }
  return items;
}

export function parseArxivAtomXml(xml: string, limit = 3): ResearchPaperItem[] {
  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }
  const entries = asArray((parsed.feed as { entry?: unknown } | undefined)?.entry);
  const items: ResearchPaperItem[] = [];

  for (const raw of entries) {
    const rec = (raw ?? {}) as Record<string, unknown>;
    const title = cleanXmlText(xmlNodeText(rec.title));
    const link = xmlNodeText(rec.id).trim();
    const pubDate = xmlNodeText(rec.published).slice(0, 10);
    const abstract = cleanXmlText(xmlNodeText(rec.summary));
    const authors = asArray(rec.author)
      .slice(0, 3)
      .map((a) => cleanXmlText(xmlNodeText((a as { name?: unknown } | undefined)?.name)))
      .filter(Boolean);
    if (!title || !link) continue;

    items.push({
      title,
      link,
      pubDate,
      source: "arXiv 논문",
      kind: "paper",
      authors,
      summary: abstract ? `${abstract.slice(0, 160).trim()}${abstract.length > 160 ? "…" : ""}` : "arXiv 프리프린트 논문",
    });
    if (items.length >= limit) break;
  }
  return items;
}

export function parseThinkTankRssXml(xml: string, limit = 5): ResearchPaperItem[] {
  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }
  const entries = asArray((parsed.rss as { channel?: { item?: unknown } } | undefined)?.channel?.item);
  const items: ResearchPaperItem[] = [];

  for (const raw of entries) {
    const rec = (raw ?? {}) as Record<string, unknown>;
    const rawTitle = cleanXmlText(xmlNodeText(rec.title));
    const link = xmlNodeText(rec.link).trim();
    const pubDate = xmlNodeText(rec.pubDate).trim();
    const source = cleanXmlText(xmlNodeText(rec.source)) || "글로벌 싱크탱크";
    if (!rawTitle || !link) continue;

    const suffix = ` - ${source}`;
    const title = rawTitle.endsWith(suffix) ? rawTitle.slice(0, -suffix.length).trim() : rawTitle;
    const parsedDate = pubDate ? new Date(pubDate) : null;
    const dateIso =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString().slice(0, 10) : pubDate;

    items.push({
      title,
      link,
      pubDate: dateIso,
      source: `${source} 보고서`,
      kind: "report",
      summary: `${source} 발행 정책·산업 리포트`,
    });
    if (items.length >= limit) break;
  }
  return items;
}

export function researchItemsToNewsItems(items: ResearchPaperItem[]): NewsItem[] {
  return items.map((item) => ({
    title: `[${item.kind === "paper" ? "논문" : "보고서"}] ${item.title}`,
    description: item.summary,
    link: item.link,
    pubDate: item.pubDate,
    source: item.source,
    language: "en",
  }));
}

export function formatResearchForPrompt(items: ResearchPaperItem[]): string {
  if (items.length === 0) return "";
  return items
    .map(
      (item, idx) =>
        `${idx + 1}. [${item.kind === "paper" ? "학술논문" : "기관보고서"} | ${item.source}${
          item.pubDate ? ` | ${item.pubDate}` : ""
        }] ${item.title} — ${item.summary}`,
    )
    .join("\n");
}

async function fetchOpenAlexPapers(topic: string, limit: number): Promise<ResearchPaperItem[]> {
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(topic)}&per-page=${limit}&sort=publication_date:desc`;
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    cache: "no-store",
    signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS),
  });
  if (!res.ok) return [];
  const json = await res.json();
  return parseOpenAlexWorks(json, limit);
}

async function fetchArxivPapers(topic: string, limit: number): Promise<ResearchPaperItem[]> {
  const q = `all:${topic.replace(/[^A-Za-z0-9\s-]/g, " ").trim()}`;
  const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(q)}&max_results=${limit}&sortBy=submittedDate&sortOrder=descending`;
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    cache: "no-store",
    signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS),
  });
  if (!res.ok) return [];
  const xml = await res.text();
  return parseArxivAtomXml(xml, limit);
}

async function fetchThinkTankReports(topic: string, limit: number): Promise<ResearchPaperItem[]> {
  const query = buildThinkTankReportQuery(topic);
  if (!query) return [];
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    cache: "no-store",
    signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS),
  });
  if (!res.ok) return [];
  const xml = await res.text();
  return parseThinkTankRssXml(xml, limit);
}

/**
 * OpenAlex 학술논문 + arXiv 프리프린트 + 글로벌 싱크탱크(IMF/BIS/OECD/NBER/Brookings/PIIE/CSIS/McKinsey/GS/JPM) 보고서를 병렬 수집한다.
 * - 6시간 인메모리 캐시 + 3.5초 타임아웃으로 뉴스/정세 파이프라인 지연 없이 보강한다.
 */
export async function fetchResearchPapersAndReports(
  topic: string,
  opts?: { paperLimit?: number; reportLimit?: number; includeArxiv?: boolean },
): Promise<ResearchPaperItem[]> {
  const cleaned = topic.trim();
  if (!cleaned || cleaned.length < 2) return [];

  const paperLimit = opts?.paperLimit ?? 3;
  const reportLimit = opts?.reportLimit ?? 4;
  const includeArxiv = opts?.includeArxiv ?? true;

  const cacheKey = `${cleaned.toLowerCase()}:${paperLimit}:${reportLimit}:${includeArxiv ? 1 : 0}`;
  const cached = RESEARCH_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const [reportsRes, openAlexRes, arxivRes] = await Promise.allSettled([
    fetchThinkTankReports(cleaned, reportLimit),
    fetchOpenAlexPapers(cleaned, paperLimit),
    includeArxiv ? fetchArxivPapers(cleaned, Math.min(2, paperLimit)) : Promise.resolve([]),
  ]);

  const combined: ResearchPaperItem[] = [
    ...(reportsRes.status === "fulfilled" ? reportsRes.value : []),
    ...(openAlexRes.status === "fulfilled" ? openAlexRes.value : []),
    ...(arxivRes.status === "fulfilled" ? arxivRes.value : []),
  ];

  // 제목 기준 중복 제거
  const seen = new Set<string>();
  const deduped: ResearchPaperItem[] = [];
  for (const item of combined) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9가-힣]+/g, "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  RESEARCH_CACHE.set(cacheKey, { items: deduped, expiresAt: Date.now() + RESEARCH_CACHE_TTL_MS });
  return deduped;
}
