import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// IP별 고정 윈도우 레이트리밋.
// - UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN이 설정된 프로덕션 환경에서는
//   @upstash/ratelimit 기반 전역 분산 차단을 수행한다.
// - 미설정 환경(로컬 개발 등)이나 Redis 일시 장애 시에는 인스턴스 내 인메모리 버킷으로 자동 폴백한다.
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

// 버킷이 무한히 쌓이지 않도록 가끔 만료된 것들을 정리한다.
let lastSweep = 0;
const SWEEP_INTERVAL_MS = 60_000;
function sweep(now: number) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

let cachedRedis: Redis | null | undefined;
const distributedLimiters = new Map<string, Ratelimit>();

function getUpstashRedis(): Redis | null {
  if (cachedRedis !== undefined) return cachedRedis;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    cachedRedis = null;
    return null;
  }
  cachedRedis = new Redis({ url, token });
  return cachedRedis;
}

function getDistributedLimiter(limit: number, windowMs: number): Ratelimit | null {
  const redis = getUpstashRedis();
  if (!redis) return null;

  const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
  const cacheKey = `${limit}:${windowSec}`;
  let limiter = distributedLimiters.get(cacheKey);
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(limit, `${windowSec} s`),
      prefix: "nescio:rl",
      analytics: false,
    });
    distributedLimiters.set(cacheKey, limiter);
  }
  return limiter;
}

/** 요청 헤더에서 클라이언트 IP를 뽑는다. Vercel은 x-forwarded-for를 항상 채워준다. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

/**
 * 동기 인메모리 레이트리밋 (key당 windowMs 동안 limit번 허용).
 */
export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterMs: number } {
  const now = Date.now();
  sweep(now);

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterMs: 0 };
  }

  if (existing.count >= limit) {
    return { ok: false, retryAfterMs: existing.resetAt - now };
  }

  existing.count += 1;
  return { ok: true, retryAfterMs: 0 };
}

/**
 * 분산 환경(Upstash Redis) 우선 레이트리밋.
 * Upstash 환경변수가 없거나 일시 오류가 발생하면 인메모리 rateLimit()로 자동 폴백한다.
 */
export async function rateLimitDistributed(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: boolean; retryAfterMs: number }> {
  const limiter = getDistributedLimiter(limit, windowMs);
  if (!limiter) {
    return rateLimit(key, limit, windowMs);
  }

  try {
    const res = await limiter.limit(key);
    if (res.success) {
      return { ok: true, retryAfterMs: 0 };
    }
    const retryAfterMs = Math.max(1000, res.reset - Date.now());
    return { ok: false, retryAfterMs };
  } catch (err) {
    console.warn("[rate-limit] Upstash 오류 -> 인메모리 폴백:", err instanceof Error ? err.message : err);
    return rateLimit(key, limit, windowMs);
  }
}
