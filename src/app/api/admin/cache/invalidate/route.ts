import { NextResponse } from "next/server";
import { logAdminAudit, requireAdmin } from "@/lib/admin-auth";
import { clearL1SharedCache } from "@/lib/ai-shared-cache";
import { clientIp, rateLimitDistributed } from "@/lib/rate-limit";
import { maskApiError, verifySameOrigin } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";

type InvalidateBody = {
  cacheKey?: unknown;
  prefix?: unknown;
  confirmAll?: unknown;
};

export async function POST(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
    }

    const { ok, retryAfterMs } = await rateLimitDistributed(`admin-cache:${clientIp(request)}`, 15, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    const raw = (await request.json().catch(() => null)) as InvalidateBody | null;
    if (!raw || typeof raw !== "object") {
      return NextResponse.json({ error: "올바른 요청 형식이 아닙니다." }, { status: 400 });
    }

    const cacheKey = typeof raw.cacheKey === "string" ? raw.cacheKey.trim() : "";
    const prefix = typeof raw.prefix === "string" ? raw.prefix.trim() : "";
    const confirmAll = raw.confirmAll === true;

    if (!cacheKey && !prefix && !confirmAll) {
      return NextResponse.json(
        { error: "삭제할 cacheKey, prefix(3자 이상), 또는 confirmAll 중 하나를 지정해 주세요." },
        { status: 400 },
      );
    }
    if (prefix && prefix.length < 3) {
      return NextResponse.json({ error: "prefix는 최소 3자 이상 입력해 주세요." }, { status: 400 });
    }
    if (cacheKey.length > 200 || prefix.length > 100) {
      return NextResponse.json({ error: "키/접두사 길이가 너무 깁니다." }, { status: 400 });
    }

    // L1 인메모리 캐시는 항상 비워 즉시 반영
    clearL1SharedCache();

    const admin = createAdminClient();
    let deletedCount = 0;
    let mode: "key" | "prefix" | "all" = "key";
    let targetId: string | null = null;

    if (cacheKey) {
      mode = "key";
      targetId = cacheKey;
      const { count, error } = await admin
        .from("ai_shared_cache")
        .delete({ count: "exact" })
        .eq("cache_key", cacheKey);
      if (error) {
        const message = maskApiError(error, "캐시 무효화에 실패했습니다.", "api/admin/cache/invalidate:key");
        return NextResponse.json({ error: message }, { status: 500 });
      }
      deletedCount = count ?? 0;
    } else if (prefix) {
      mode = "prefix";
      targetId = `${prefix}*`;
      const escaped = prefix.replace(/[\\%_]/g, "\\$&");
      const { count, error } = await admin
        .from("ai_shared_cache")
        .delete({ count: "exact" })
        .like("cache_key", `${escaped}%`);
      if (error) {
        const message = maskApiError(error, "캐시 무효화에 실패했습니다.", "api/admin/cache/invalidate:prefix");
        return NextResponse.json({ error: message }, { status: 500 });
      }
      deletedCount = count ?? 0;
    } else {
      mode = "all";
      targetId = "*";
      const { count, error } = await admin
        .from("ai_shared_cache")
        .delete({ count: "exact" })
        .not("cache_key", "is", null);
      if (error) {
        const message = maskApiError(error, "전체 캐시 무효화에 실패했습니다.", "api/admin/cache/invalidate:all");
        return NextResponse.json({ error: message }, { status: 500 });
      }
      deletedCount = count ?? 0;
    }

    await logAdminAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email ?? null,
      action: "cache.invalidate",
      targetType: "ai_shared_cache",
      targetId,
      metadata: { mode, deletedCount },
    });

    return NextResponse.json({ ok: true, mode, deletedCount });
  } catch (error) {
    const message = maskApiError(error, "캐시 무효화에 실패했습니다.", "api/admin/cache/invalidate");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
