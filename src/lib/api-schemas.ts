import { z } from "zod";

const TICKER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,13}[A-Za-z0-9])?$/;
function isValidTickerValue(v: string): boolean {
  return v.length > 0 && v.length <= 15 && !v.includes("..") && TICKER_PATTERN.test(v);
}

const tickerSchema = z.string().trim().refine(isValidTickerValue, {
  message: "올바르지 않은 종목 코드예요.",
});

const optionalTickerSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => v ?? "")
  .refine((v) => v === "" || isValidTickerValue(v), {
    message: "올바르지 않은 종목 코드예요.",
  });

export const analyzeRequestSchema = z.object({
  name: z.string().trim().min(1, "종목명이 필요합니다.").max(100),
  ticker: optionalTickerSchema,
  tone: z.string().trim().max(30).optional(),
  persona: z.enum(["beginner", "general", "expert"]).optional(),
  refresh: z.boolean().optional(),
});

export const livePricesSchema = z.object({
  tickers: z.array(z.unknown()).max(500).optional(),
});

export const watchlistSummarySchema = z.object({
  stocks: z
    .array(
      z.object({
        ticker: tickerSchema,
        name: z.string().trim().min(1).max(100),
        market: z.string().trim().max(20).optional(),
      }),
    )
    .max(500)
    .optional(),
});

export const briefingFeedbackSchema = z.object({
  ticker: tickerSchema,
  stockName: z.string().trim().max(80).optional(),
  generatedAt: z.string().trim().max(40).optional(),
  vote: z.enum(["helpful", "inaccurate"]),
  reason: z.string().trim().max(300).nullable().optional(),
});

export const valuationInterpretSchema = z.object({
  stock: z.object({
    name: z.string().trim().min(1, "종목명이 필요합니다.").max(100),
    ticker: optionalTickerSchema,
  }),
  metrics: z
    .object({
      per: z.unknown().optional(),
      pbr: z.unknown().optional(),
      dividend: z.unknown().optional(),
      marketCap: z.unknown().optional(),
    })
    .optional(),
  currentPrice: z
    .object({
      close: z.unknown().optional(),
      changeRate: z.unknown().optional(),
    })
    .optional(),
  persona: z.enum(["beginner", "general", "expert"]).optional(),
});

export const compareAnalyzeSchema = z.object({
  mode: z.enum(["compare", "balance"]).optional(),
  stocks: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
  watchlist: z.array(z.record(z.string(), z.unknown())).max(100).optional(),
});

export const ipoAnalyzeSchema = z.object({
  ipo: z
    .object({
      corpName: z.string().trim().min(1, "IPO 정보가 올바르지 않습니다.").max(120),
    })
    .passthrough(),
});

export const ipoMonthlySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(/^(ALL|\d{4}-\d{2})$/, "올바른 월 형식이 아닙니다.")
    .optional()
    .default("ALL"),
});

export const feedbackPostCreateSchema = z.object({
  category: z.enum(["bug", "data", "feature", "other"]).default("bug"),
  title: z.string().trim().min(2, "제목을 2자 이상 입력해 주세요.").max(120),
  content: z.string().trim().min(5, "내용을 5자 이상 입력해 주세요.").max(2000),
  pagePath: z.string().trim().max(200).optional().nullable(),
  contactType: z.enum(["phone", "kakao", "google"]).optional().nullable(),
  contactValue: z.string().trim().max(120).optional().nullable(),
  // 봇 스팸 방지용 숨김 필드 (정상 사용자는 항상 비어 있음)
  website: z.string().max(200).optional(),
});

export const feedbackPostAdminUpdateSchema = z.object({
  id: z.string().uuid("올바른 제보 ID가 아닙니다."),
  status: z.enum(["received", "in_progress", "resolved"]).optional(),
  adminReply: z.string().trim().max(1000).nullable().optional(),
});
