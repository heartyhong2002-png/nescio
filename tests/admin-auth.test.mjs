import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { isAdminUser } from "../src/lib/admin-helpers.ts";

test("isAdminUser는 app_metadata.role=admin 및 ADMIN_EMAILS 허용목록만 통과시킨다", () => {
  assert.equal(isAdminUser(null, "admin@example.com"), false);
  assert.equal(isAdminUser({ email: "user@example.com", app_metadata: {} }, "admin@example.com"), false);
  assert.equal(
    isAdminUser({ email: "user@example.com", app_metadata: { role: "admin" } }, ""),
    true,
  );
  assert.equal(
    isAdminUser({ email: "  ADMIN@Example.com ", app_metadata: {} }, "other@a.com, admin@example.com"),
    true,
  );
  // user_metadata는 사용자가 임의 수정 가능하므로 절대 권한 판별에 쓰면 안 된다.
  assert.equal(
    isAdminUser(
      { email: "attacker@example.com", app_metadata: {}, user_metadata: { role: "admin" } },
      "admin@example.com",
    ),
    false,
  );
});

test("관리자 API 라우트와 proxy가 requireAdmin · rateLimit · verifySameOrigin 보호를 포함한다", () => {
  const overviewSrc = fs.readFileSync(path.join("src/app/api/admin/overview/route.ts"), "utf8");
  const cacheSrc = fs.readFileSync(path.join("src/app/api/admin/cache/invalidate/route.ts"), "utf8");
  const proxySrc = fs.readFileSync(path.join("src/proxy.ts"), "utf8");

  assert.match(overviewSrc, /requireAdmin\(\)/);
  assert.match(overviewSrc, /rateLimitDistributed\(/);
  assert.match(cacheSrc, /requireAdmin\(\)/);
  assert.match(cacheSrc, /rateLimitDistributed\(/);
  assert.match(cacheSrc, /verifySameOrigin\(/);
  assert.match(cacheSrc, /logAdminAudit\(/);
  assert.match(proxySrc, /PROTECTED_PAGES\s*=\s*\[[^\]]*"\/admin"/);
});
