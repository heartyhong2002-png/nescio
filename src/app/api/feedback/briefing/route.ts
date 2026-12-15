import { NextResponse } from "next/server";
import { briefingFeedbackSchema } from "@/lib/api-schemas";
import { clientIp, rateLimitDistributed } from "@/lib/rate-limit";
import { requireAuth } from "@/lib/require-auth";
import { maskApiError, verifySameOrigin } from "@/lib/security";
import { createClient as createServerSupabaseClient } from "@/lib/supabase/server";

const MAX_REASON_LENGTH = 300;

export async function POST(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
    }

    const { ok, retryAfterMs } = await rateLimitDistributed(`briefing-feedback:${clientIp(request)}`, 20, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const auth = await requireAuth();
    if (auth.response) return auth.response;

    const rawBody = await request.json().catch(() => null);
    const parsed = briefingFeedbackSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "올바른 피드백 형식이 아닙니다." }, { status: 400 });
    }

    const ticker = parsed.data.ticker;
    const stockName = parsed.data.stockName?.slice(0, 80) ?? "";
    const generatedAt = parsed.data.generatedAt?.slice(0, 40) ?? "";
    const vote = parsed.data.vote;
    const reason = parsed.data.reason ? parsed.data.reason.slice(0, MAX_REASON_LENGTH) : null;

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
    const message = maskApiError(error, "피드백을 저장하지 못했습니다.", "feedback/briefing");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
