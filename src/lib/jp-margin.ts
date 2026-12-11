const JP_MARGIN_TIMEOUT_MS = 2_800;
const JP_MARGIN_CACHE_TTL_MS = 5 * 60 * 1000;

export type JpMarginSnapshot = {
  buyBalance: string | null; // 信用買残 (예: "6,695,100株")
  sellBalance: string | null; // 信用売残 (예: "2,166,100株")
  creditRatio: number | null; // 信用倍率 (예: 3.09)
  updateDate: string | null; // 기준일 (예: "12/04")
  summary: string;
};

const JP_MARGIN_CACHE = new Map<string, { data: JpMarginSnapshot; expiresAt: number }>();

function extractMarginField(
  html: string,
  label: string,
): { value: string; suffix: string; updateDate: string | null } | null {
  const idx = html.lastIndexOf(label);
  if (idx < 0) return null;
  const slice = html.slice(idx, idx + 320);
  const valMatch = slice.match(/\\?"value\\?":\\?"([^"\\]+)\\?"/);
  if (!valMatch?.[1] || valMatch[1] === "---" || valMatch[1] === "--") return null;
  const suffixMatch = slice.match(/\\?"suffix\\?":\\?"([^"\\]*)\\?"/);
  const dateMatch = slice.match(/\\?"updateDate\\?":\\?"([^"\\]+)\\?"/);
  return {
    value: valMatch[1].trim(),
    suffix: (suffixMatch?.[1] ?? "").trim(),
    updateDate: dateMatch?.[1]?.trim() || null,
  };
}

export function parseJpMarginHtml(html: string): JpMarginSnapshot | null {
  if (!html) return null;
  const buy = extractMarginField(html, "信用買残");
  const sell = extractMarginField(html, "信用売残");
  const ratio = extractMarginField(html, "信用倍率");
  if (!buy && !sell && !ratio) return null;

  const buyBalance = buy ? `${buy.value}${buy.suffix || "株"}` : null;
  const sellBalance = sell ? `${sell.value}${sell.suffix || "株"}` : null;
  const parsedRatio = ratio ? Number.parseFloat(ratio.value.replace(/,/g, "")) : Number.NaN;
  const creditRatio = Number.isFinite(parsedRatio) ? Math.round(parsedRatio * 100) / 100 : null;
  const updateDate = ratio?.updateDate || buy?.updateDate || sell?.updateDate || null;

  const parts: string[] = [];
  if (creditRatio !== null) parts.push(`신용배율 ${creditRatio}배`);
  if (buyBalance || sellBalance) {
    const inner = [buyBalance ? `매수잔 ${buyBalance}` : null, sellBalance ? `매도잔 ${sellBalance}` : null]
      .filter(Boolean)
      .join(" · ");
    parts.push(`(${inner}${updateDate ? `, ${updateDate} 기준` : ""})`);
  }

  return {
    buyBalance,
    sellBalance,
    creditRatio,
    updateDate,
    summary: parts.join(" "),
  };
}

/**
 * 일본 도쿄증권거래소(.T) 종목의 신용매수잔고·신용매도잔고·신용배율을 조회한다.
 */
export async function fetchJpMarginBalance(ticker: string): Promise<JpMarginSnapshot | null> {
  const normalized = ticker.trim().toUpperCase();
  if (!/^[0-9A-Z]{4}\.T$/.test(normalized)) return null;

  const cached = JP_MARGIN_CACHE.get(normalized);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const res = await fetch(`https://finance.yahoo.co.jp/quote/${encodeURIComponent(normalized)}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept-Language": "ja,en-US;q=0.8",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(JP_MARGIN_TIMEOUT_MS),
    });
    if (!res.ok) return cached?.data ?? null;
    const html = await res.text();
    const parsed = parseJpMarginHtml(html);
    if (!parsed) return cached?.data ?? null;
    JP_MARGIN_CACHE.set(normalized, { data: parsed, expiresAt: Date.now() + JP_MARGIN_CACHE_TTL_MS });
    return parsed;
  } catch (error) {
    console.warn(`[jp-margin] ${normalized} 신용잔고 조회 실패:`, error instanceof Error ? error.message : error);
    return cached?.data ?? null;
  }
}
