import assert from "node:assert/strict";
import test from "node:test";
import {
  clearL1SharedCache,
  evaluateCacheStatus,
  readSharedCache,
  writeSharedCache,
} from "../src/lib/ai-shared-cache.ts";

test("evaluateCacheStatus는 fresh / stale / expired 경계를 정확히 판정한다", () => {
  const base = 1_700_000_000_000;
  assert.equal(evaluateCacheStatus(base, base + 10_000, base + 60_000), "fresh");
  assert.equal(evaluateCacheStatus(base + 10_000, base + 10_000, base + 60_000), "fresh");
  assert.equal(evaluateCacheStatus(base + 10_001, base + 10_000, base + 60_000), "stale");
  assert.equal(evaluateCacheStatus(base + 60_000, base + 10_000, base + 60_000), "stale");
  assert.equal(evaluateCacheStatus(base + 60_001, base + 10_000, base + 60_000), "expired");
});

test("writeSharedCache와 readSharedCache는 L1 메모리에서 fresh/stale을 반환하고 만료 시 null을 반환한다", async () => {
  clearL1SharedCache();

  await writeSharedCache("test:fresh:key", { ok: true, n: 1 }, { ttlMs: 60_000, staleTtlMs: 120_000 });
  const fresh = await readSharedCache("test:fresh:key");
  assert.ok(fresh);
  assert.equal(fresh.status, "fresh");
  assert.equal(fresh.source, "l1");
  assert.deepEqual(fresh.payload, { ok: true, n: 1 });

  await writeSharedCache("test:stale:key", { ok: true, n: 2 }, { ttlMs: -1_000, staleTtlMs: 60_000 });
  const stale = await readSharedCache("test:stale:key");
  assert.ok(stale);
  assert.equal(stale.status, "stale");
  assert.deepEqual(stale.payload, { ok: true, n: 2 });

  await writeSharedCache("test:expired:key", { ok: true, n: 3 }, { ttlMs: -2_000, staleTtlMs: -1_000 });
  const expired = await readSharedCache("test:expired:key");
  assert.equal(expired, null);

  clearL1SharedCache();
});
