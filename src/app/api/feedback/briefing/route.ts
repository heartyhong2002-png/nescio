import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { requireAuth } from "@/lib/require-auth";
import { createClient as createServerSupabaseClient } from "@/lib/supabase/server";

const ALLOWED_VOTES = new Set(["helpful", "inaccurate"]);
const MAX_REASON_LENGTH = 300;

export async function POST(request: Request) {
  try {
    const { ok, retryAfterMs } = rateLimit(`briefing-feedback:${clientIp(request)}`, 20, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const auth = await requireAuth();
    if (auth.response) return auth.response;

    const body = (await request.json()) as {
      ticker?: unknown;
      stockName?: unknown;
      generatedAt?: unknown;
      vote?: unknown;
      reason?: unknown;
    };

    const ticker = typeof body.ticker === "string" ? body.ticker.trim().slice(0, 20) : "";
    const stockName = typeof body.stockName === "string" ? body.stockName.trim().slice(0, 80) : "";
    const generatedAt = typeof body.generatedAt === "string" ? body.generatedAt.trim().slice(0, 40) : "";
    const vote = typeof body.vote === "string" ? body.vote.trim() : "";
    const reason =
      typeof body.reason === "string" ? body.reason.trim().slice(0, MAX_REASON_LENGTH) : null;

    if (!ticker || !ALLOWED_VOTES.has(vote)) {
      return NextResponse.json({ error: "올바른 피드백 형식이 아닙니다." }, { status: 400 });
    }

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from("briefing_feedback").insert({
      user_id: auth.user.id,
      ticker,
      stock_name: stockName || ticker,
      generated_at: generatedAt || new Date().toISOString(),
      vote,
      reason: reason || null,
    });

    if (error) {
      // 마이그레이션(v002) 적용 전이라도 UX가 깨지지 않도록 구조화 서버 로그로 폴백 기록한다.
      console.info(
        "[feedback/briefing] fallback_log",
        JSON.stringify({
          userId: auth.user.id,
          ticker,
          vote,
          reason: reason || null,
          generatedAt: generatedAt || null,
          dbCode: error.code ?? "unknown",
        }),
      );
      return NextResponse.json({ ok: true, stored: "log" });
    }

    return NextResponse.json({ ok: true, stored: "db" });
  } catch (error) {
    console.error("[feedback/briefing] 처리 실패:", error);
    return NextResponse.json({ error: "피드백을 저장하지 못했습니다." }, { status: 500 });
  }
}
