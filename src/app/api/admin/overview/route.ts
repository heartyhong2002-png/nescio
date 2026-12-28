import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { clientIp, rateLimitDistributed } from "@/lib/rate-limit";
import { maskApiError } from "@/lib/security";
import { serverEnv } from "@/lib/server-env";
import { createAdminClient } from "@/lib/supabase/admin";

function isConfigured(key: string): boolean {
  const val = serverEnv(key);
  return Boolean(val && val.trim().length > 0);
}

export async function GET(request: Request) {
  try {
    const { ok, retryAfterMs } = await rateLimitDistributed(`admin-overview:${clientIp(request)}`, 30, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    const integrations = {
      supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
      supabaseServiceRole: isConfigured("SUPABASE_SERVICE_ROLE_KEY"),
      upstashRedis: Boolean(process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()),
      kis: isConfigured("KIS_APP_KEY") && isConfigured("KIS_APP_SECRET"),
      dart: isConfigured("DART_API_KEY") || isConfigured("OPENDART_API_KEY"),
      naver: isConfigured("NAVER_CLIENT_ID") && isConfigured("NAVER_CLIENT_SECRET"),
      gemini: isConfigured("GEMINI_API_KEY"),
      openai: isConfigured("OPENAI_API_KEY"),
      qwen: isConfigured("DASHSCOPE_API_KEY") || isConfigured("QWEN_API_KEY"),
      deepseek: isConfigured("DEEPSEEK_API_KEY"),
      exaone: isConfigured("EXAONE_API_KEY") || isConfigured("FRIENDLI_TOKEN"),
      adminEmails: isConfigured("ADMIN_EMAILS"),
    };

    const hasServiceRole = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && isConfigured("SUPABASE_SERVICE_ROLE_KEY"));
    if (!hasServiceRole) {
      return NextResponse.json({
        adminEmail: auth.user.email ?? null,
        integrations,
        stats: { totalUsers: 0, onboardedUsers: 0, watchlistCount: 0, topTickers: [] },
        feedbackStats: { total: 0, received: 0, inProgress: 0, resolved: 0 },
        cache: { total: 0, entries: [] },
        audit: { ready: false, logs: [] },
        notice: "SUPABASE_SERVICE_ROLE_KEY가 설정되지 않아 집계 데이터를 조회할 수 없어요.",
      });
    }

    const admin = createAdminClient();

    const [
      profilesTotalRes,
      profilesOnboardedRes,
      watchlistRowsRes,
      feedbackRes,
      cacheCountRes,
      cacheRowsRes,
      auditRes,
    ] = await Promise.all([
      admin.from("profiles").select("id", { count: "exact", head: true }),
      admin.from("profiles").select("id", { count: "exact", head: true }).eq("onboarded", true),
      admin.from("watchlist_items").select("ticker, name").limit(2000),
      admin.from("feedback_posts").select("status").limit(2000),
      admin.from("ai_shared_cache").select("cache_key", { count: "exact", head: true }),
      admin
        .from("ai_shared_cache")
        .select("cache_key, expires_at, stale_until, updated_at")
        .order("updated_at", { ascending: false })
        .limit(20),
      admin
        .from("admin_audit_logs")
        .select("id, actor_email, action, target_type, target_id, metadata, created_at")
        .order("created_at", { ascending: false })
        .limit(25),
    ]);

    const tickerMap = new Map<string, { ticker: string; name: string; count: number }>();
    const watchlistRows = (watchlistRowsRes.data ?? []) as Array<{ ticker: string; name: string }>;
    for (const row of watchlistRows) {
      const existing = tickerMap.get(row.ticker);
      if (existing) {
        existing.count += 1;
      } else {
        tickerMap.set(row.ticker, { ticker: row.ticker, name: row.name, count: 1 });
      }
    }
    const topTickers = [...tickerMap.values()].sort((a, b) => b.count - a.count).slice(0, 8);

    const feedbackRows = (feedbackRes.data ?? []) as Array<{ status: string }>;
    const feedbackStats = {
      total: feedbackRows.length,
      received: feedbackRows.filter((r) => r.status === "received").length,
      inProgress: feedbackRows.filter((r) => r.status === "in_progress").length,
      resolved: feedbackRows.filter((r) => r.status === "resolved").length,
    };

    return NextResponse.json({
      adminEmail: auth.user.email ?? null,
      integrations,
      stats: {
        totalUsers: profilesTotalRes.count ?? 0,
        onboardedUsers: profilesOnboardedRes.count ?? 0,
        watchlistCount: watchlistRows.length,
        topTickers,
      },
      feedbackStats,
      cache: {
        total: cacheCountRes.count ?? 0,
        entries: cacheRowsRes.data ?? [],
      },
      audit: {
        ready: !auditRes.error,
        logs: auditRes.error ? [] : auditRes.data ?? [],
      },
    });
  } catch (error) {
    const message = maskApiError(error, "관리자 현황을 불러오지 못했습니다.", "api/admin/overview");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
