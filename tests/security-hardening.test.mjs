import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  isValidTicker,
  maskApiError,
  parseTickerList,
  redactSecrets,
  safeExternalUrl,
  sanitizeRedirectPath,
  validatePasswordStrength,
  verifySameOrigin,
} from "../src/lib/security.ts";
import { rateLimitDistributed } from "../src/lib/rate-limit.ts";
import {
  analyzeRequestSchema,
  briefingFeedbackSchema,
  feedbackPostAdminUpdateSchema,
  feedbackPostCreateSchema,
  ipoMonthlySchema,
} from "../src/lib/api-schemas.ts";

test("Security: sanitizeRedirectPath blocks open redirects and preserves safe internal paths", () => {
  assert.equal(sanitizeRedirectPath("/my"), "/my");
  assert.equal(sanitizeRedirectPath("/stock/005930?name=삼성전자"), "/stock/005930?name=%EC%82%BC%EC%84%B1%EC%A0%84%EC%9E%90");
  assert.equal(sanitizeRedirectPath("/compare?tickers=005930,AAPL#top"), "/compare?tickers=005930,AAPL#top");

  // External / protocol-relative / backslash / control-char / JS scheme attacks
  assert.equal(sanitizeRedirectPath("https://evil.com"), "/");
  assert.equal(sanitizeRedirectPath("http://evil.com/login"), "/");
  assert.equal(sanitizeRedirectPath("//evil.com"), "/");
  assert.equal(sanitizeRedirectPath("///evil.com"), "/");
  assert.equal(sanitizeRedirectPath("/\\evil.com"), "/");
  assert.equal(sanitizeRedirectPath("javascript:alert(1)"), "/");
  assert.equal(sanitizeRedirectPath("/my\nLocation: https://evil.com"), "/");
  assert.equal(sanitizeRedirectPath("", "/onboarding/login"), "/onboarding/login");
  assert.equal(sanitizeRedirectPath(null, "/onboarding/login"), "/onboarding/login");
});

test("Security: safeExternalUrl allows only https/http and blocks javascript/data/vbscript", () => {
  assert.equal(safeExternalUrl("https://finance.naver.com/item/main.naver?code=005930"), "https://finance.naver.com/item/main.naver?code=005930");
  assert.equal(safeExternalUrl("http://dart.fss.or.kr/dsaf001/main.do?rcpNo=2026"), "http://dart.fss.or.kr/dsaf001/main.do?rcpNo=2026");
  assert.equal(safeExternalUrl("  https://www.sec.gov/edgar  "), "https://www.sec.gov/edgar");

  assert.equal(safeExternalUrl("javascript:alert(document.cookie)"), undefined);
  assert.equal(safeExternalUrl("JAVASCRIPT:alert(1)"), undefined);
  assert.equal(safeExternalUrl("data:text/html,<script>alert(1)</script>"), undefined);
  assert.equal(safeExternalUrl("vbscript:msgbox(1)"), undefined);
  assert.equal(safeExternalUrl("file:///etc/passwd"), undefined);
  assert.equal(safeExternalUrl("not-a-url"), undefined);
  assert.equal(safeExternalUrl("https://example.com/\nfoo"), undefined);
  assert.equal(safeExternalUrl(null), undefined);
});

test("Security: isValidTicker & parseTickerList enforce charset, path safety, and array caps", () => {
  // Valid domestic, US, Asian tickers
  assert.equal(isValidTicker("005930"), true);
  assert.equal(isValidTicker("AAPL"), true);
  assert.equal(isValidTicker("BRK.B"), true);
  assert.equal(isValidTicker("BRK-B"), true);
  assert.equal(isValidTicker("7203.T"), true);
  assert.equal(isValidTicker("0700.HK"), true);
  assert.equal(isValidTicker("600519.SS"), true);
  assert.equal(isValidTicker("2330.TW"), true);
  assert.equal(isValidTicker("VHM.VN"), true);
  assert.equal(isValidTicker("T"), true);

  // Invalid / malicious inputs
  assert.equal(isValidTicker(""), false);
  assert.equal(isValidTicker(".."), false);
  assert.equal(isValidTicker("../etc/passwd"), false);
  assert.equal(isValidTicker("005930/../../secret"), false);
  assert.equal(isValidTicker("005930?foo=bar"), false);
  assert.equal(isValidTicker("<script>"), false);
  assert.equal(isValidTicker(".AAPL"), false);
  assert.equal(isValidTicker("AAPL."), false);
  assert.equal(isValidTicker("A".repeat(16)), false);
  assert.equal(isValidTicker(12345), false);

  // Deduplication and upper-bound cap
  assert.deepEqual(
    parseTickerList("005930, AAPL, ../bad, 005930, 7203.T, MSFT, NVDA", 3),
    ["005930", "AAPL", "7203.T"],
  );
  assert.deepEqual(parseTickerList("", 5), []);
});

test("Security: maskApiError never leaks internal error details, keys, or stack traces", () => {
  const internalErr = new Error("fetch failed: https://oapi.koreaexim.go.kr/?authkey=SECRET_KEY_123 at /app/src/lib/exim.ts:93");
  const masked = maskApiError(internalErr, "환율 정보를 불러오지 못했습니다.");
  assert.equal(masked, "환율 정보를 불러오지 못했습니다.");
  assert.equal(masked.includes("SECRET_KEY_123"), false);
  assert.equal(masked.includes("/app/src"), false);
});

test("Security: all 28 API routes include rateLimit and no dangerouslySetInnerHTML remains in src/", () => {
  const apiDir = path.join(process.cwd(), "src", "app", "api");
  const routeFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "route.ts") routeFiles.push(full);
    }
  }
  walk(apiDir);
  assert.equal(routeFiles.length, 28, `Expected 28 API routes, found ${routeFiles.length}`);

  for (const file of routeFiles) {
    const content = fs.readFileSync(file, "utf8");
    assert.ok(/rateLimit(?:Distributed)?\(/.test(content), `Missing rateLimit() in ${file}`);
  }

  // Verify dangerouslySetInnerHTML is completely absent from src/
  const srcDir = path.join(process.cwd(), "src");
  const unsafeHits = [];
  function scanSrc(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) scanSrc(full);
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8");
        if (content.includes("dangerouslySetInnerHTML")) {
          unsafeHits.push(full);
        }
      }
    }
  }
  scanSrc(srcDir);
  assert.deepEqual(unsafeHits, [], `Found dangerouslySetInnerHTML in: ${unsafeHits.join(", ")}`);
});

test("Security: cron/prewarm fails closed in production with timingSafeEqual and auth/callback is rate-limited", () => {
  const cronFile = path.join(process.cwd(), "src", "app", "api", "cron", "prewarm", "route.ts");
  const cronSrc = fs.readFileSync(cronFile, "utf8");
  assert.ok(cronSrc.includes("timingSafeEqual"), "cron/prewarm should use timingSafeEqual for CRON_SECRET");
  assert.ok(
    cronSrc.includes('process.env.NODE_ENV === "production"'),
    "cron/prewarm must fail closed in production when CRON_SECRET is unset",
  );

  const callbackFile = path.join(process.cwd(), "src", "app", "auth", "callback", "route.ts");
  const callbackSrc = fs.readFileSync(callbackFile, "utf8");
  assert.ok(callbackSrc.includes("rateLimit("), "auth/callback must include rateLimit");
  assert.ok(callbackSrc.includes("sanitizeRedirectPath("), "auth/callback must sanitize ?next= redirect");
  assert.ok(callbackSrc.includes("getAuthenticatorAssuranceLevel"), "auth/callback must check MFA AAL2 requirement");
});

test("Security: verifySameOrigin blocks cross-site and mismatched Origin/Referer requests", () => {
  const sameOriginReq = new Request("https://nescio.app/api/account/delete", {
    method: "POST",
    headers: { host: "nescio.app", origin: "https://nescio.app", "sec-fetch-site": "same-origin" },
  });
  assert.equal(verifySameOrigin(sameOriginReq), true);

  const crossSiteReq = new Request("https://nescio.app/api/account/delete", {
    method: "POST",
    headers: { host: "nescio.app", origin: "https://evil.com", "sec-fetch-site": "cross-site" },
  });
  assert.equal(verifySameOrigin(crossSiteReq), false);

  const nullOriginReq = new Request("https://nescio.app/api/account/delete", {
    method: "POST",
    headers: { host: "nescio.app", origin: "null" },
  });
  assert.equal(verifySameOrigin(nullOriginReq), false);

  const badRefererReq = new Request("https://nescio.app/api/account/delete", {
    method: "POST",
    headers: { host: "nescio.app", referer: "https://attacker.example/csrf.html" },
  });
  assert.equal(verifySameOrigin(badRefererReq), false);
});

test("Security: redactSecrets masks API keys, Bearer tokens, and emails", () => {
  const raw =
    "Error at https://oapi.koreaexim.go.kr?authkey=MY_SECRET_123 Bearer eyJhbGciOiJIUzI1NiJ9 user@example.com sk-1234567890abcdef";
  const redacted = redactSecrets(raw);
  assert.equal(redacted.includes("MY_SECRET_123"), false);
  assert.equal(redacted.includes("eyJhbGciOiJIUzI1NiJ9"), false);
  assert.equal(redacted.includes("user@example.com"), false);
  assert.equal(redacted.includes("sk-1234567890abcdef"), false);
  assert.ok(redacted.includes("[REDACTED]"));
  assert.ok(redacted.includes("u***@example.com"));
});

test("Security: validatePasswordStrength enforces >= 8 chars and mixed character classes", () => {
  assert.equal(validatePasswordStrength("abc1234").ok, false);
  assert.equal(validatePasswordStrength("12345678").ok, false);
  assert.equal(validatePasswordStrength("abcdefgh").ok, false);
  assert.equal(validatePasswordStrength("nescio12").ok, true);
  assert.equal(validatePasswordStrength("Nescio!2026").ok, true);
});

test("Security: Zod API schemas reject malformed payloads and rateLimitDistributed falls back cleanly", async () => {
  assert.equal(analyzeRequestSchema.safeParse({ name: "삼성전자", ticker: "005930" }).success, true);
  assert.equal(analyzeRequestSchema.safeParse({ name: "", ticker: "../etc/passwd" }).success, false);
  assert.equal(briefingFeedbackSchema.safeParse({ ticker: "AAPL", vote: "helpful" }).success, true);
  assert.equal(briefingFeedbackSchema.safeParse({ ticker: "AAPL", vote: "invalid" }).success, false);
  assert.equal(ipoMonthlySchema.safeParse({ month: "2026-12" }).success, true);
  assert.equal(ipoMonthlySchema.safeParse({ month: "2026/12" }).success, false);
  assert.equal(
    feedbackPostCreateSchema.safeParse({
      category: "bug",
      title: "차트 단위 오류",
      content: "영국 종목이 원으로 표시됩니다.",
      contactType: "phone",
      contactValue: "010-1234-5678",
    }).success,
    true,
  );
  assert.equal(feedbackPostCreateSchema.safeParse({ category: "bug", title: "a", content: "short" }).success, false);
  assert.equal(feedbackPostAdminUpdateSchema.safeParse({ id: "not-a-uuid", status: "resolved" }).success, false);

  const key = `test-dist-${Date.now()}`;
  const r1 = await rateLimitDistributed(key, 2, 60_000);
  const r2 = await rateLimitDistributed(key, 2, 60_000);
  const r3 = await rateLimitDistributed(key, 2, 60_000);
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(r3.ok, false);
});
