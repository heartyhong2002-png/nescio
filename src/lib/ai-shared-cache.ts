/**
 * L1(인메모리) + L2(Supabase `ai_shared_cache`) 2계층 공용 캐시 + SWR(Stale-While-Revalidate) 헬퍼.
 *
 * - 서버리스 인스턴스가 새로 떠도 L2 Supabase에서 20~60ms 내로 기존 AI 응답을 복구해
 *   외부 뉴스·시세 수집 및 LLM 호출 대기를 제거하고 무료 API 한도를 보호한다.
 * - `SUPABASE_SERVICE_ROLE_KEY`가 없거나 일시적인 DB 오류가 나도 L1 메모리 캐시만으로
 *   무중단 동작하며, 본 요청을 절대 블로킹하지 않는다(조회 상한 1.2초).
 */

export interface SharedCacheReadResult<T> {
  status: "fresh" | "stale";
  payload: T;
  source: "l1" | "l2";
}

export interface SharedCacheWriteOptions {
  ttlMs: number;
  staleTtlMs?: number;
}

interface L1Entry {
  payload: unknown;
  expiresAtMs: number;
  staleUntilMs: number;
}

const L1_CACHE = new Map<string, L1Entry>();
const L1_MAX_ENTRIES = 300;
const DB_READ_TIMEOUT_MS = 1_200;

export function clearL1SharedCache(): void {
  L1_CACHE.clear();
}

function pruneL1IfNeeded(): void {
  if (L1_CACHE.size <= L1_MAX_ENTRIES) return;
  const now = Date.now();
  for (const [k, entry] of L1_CACHE.entries()) {
    if (entry.staleUntilMs <= now) L1_CACHE.delete(k);
  }
  while (L1_CACHE.size > L1_MAX_ENTRIES) {
    const oldest = L1_CACHE.keys().next().value;
    if (oldest === undefined) break;
    L1_CACHE.delete(oldest);
  }
}

export function evaluateCacheStatus(
  nowMs: number,
  expiresAtMs: number,
  staleUntilMs: number,
): "fresh" | "stale" | "expired" {
  if (nowMs <= expiresAtMs) return "fresh";
  if (nowMs <= staleUntilMs) return "stale";
  return "expired";
}

async function getAdminClientSafe() {
  try {
    const { serverEnv } = await import("./server-env");
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !serverEnv("SUPABASE_SERVICE_ROLE_KEY")) {
      return null;
    }
    const { createAdminClient } = await import("./supabase/admin");
    return createAdminClient();
  } catch {
    return null;
  }
}

/**
 * 공용 캐시(L1 메모리 -> L2 Supabase)를 조회한다.
 * Fresh 또는 Stale 상태면 payload를 반환하고, 만료됐거나 없으면 null을 반환한다.
 */
export async function readSharedCache<T>(key: string): Promise<SharedCacheReadResult<T> | null> {
  const now = Date.now();
  const l1 = L1_CACHE.get(key);
  if (l1) {
    const status = evaluateCacheStatus(now, l1.expiresAtMs, l1.staleUntilMs);
    if (status !== "expired") {
      return { status, payload: l1.payload as T, source: "l1" };
    }
    L1_CACHE.delete(key);
  }

  const admin = await getAdminClientSafe();
  if (!admin) return null;

  try {
    const queryPromise = admin
      .from("ai_shared_cache")
      .select("payload, expires_at, stale_until")
      .eq("cache_key", key)
      .maybeSingle();

    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), DB_READ_TIMEOUT_MS),
    );

    const res = await Promise.race([queryPromise, timeoutPromise]);
    if (!res || !("data" in res) || res.error || !res.data) return null;

    const row = res.data as { payload: unknown; expires_at: string; stale_until: string };
    const expiresAtMs = new Date(row.expires_at).getTime();
    const staleUntilMs = new Date(row.stale_until).getTime();
    if (!Number.isFinite(expiresAtMs) || !Number.isFinite(staleUntilMs)) return null;

    const status = evaluateCacheStatus(now, expiresAtMs, staleUntilMs);
    if (status === "expired") return null;

    L1_CACHE.set(key, { payload: row.payload, expiresAtMs, staleUntilMs });
    pruneL1IfNeeded();
    return { status, payload: row.payload as T, source: "l2" };
  } catch {
    return null;
  }
}

/**
 * 공용 캐시(L1 메모리 + L2 Supabase)에 결과를 기록한다.
 */
export async function writeSharedCache<T>(
  key: string,
  payload: T,
  options: SharedCacheWriteOptions,
): Promise<void> {
  const now = Date.now();
  const expiresAtMs = now + options.ttlMs;
  const staleUntilMs = now + Math.max(options.ttlMs, options.staleTtlMs ?? options.ttlMs);

  L1_CACHE.set(key, { payload, expiresAtMs, staleUntilMs });
  pruneL1IfNeeded();

  const admin = await getAdminClientSafe();
  if (!admin) return;

  try {
    await admin.from("ai_shared_cache").upsert(
      {
        cache_key: key,
        payload,
        expires_at: new Date(expiresAtMs).toISOString(),
        stale_until: new Date(staleUntilMs).toISOString(),
        updated_at: new Date(now).toISOString(),
      },
      { onConflict: "cache_key" },
    );
  } catch (err) {
    console.warn("[ai-shared-cache] L2 저장 실패(무시하고 계속):", err instanceof Error ? err.message : err);
  }
}
