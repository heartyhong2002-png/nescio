import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  isValidTicker,
  maskApiError,
  parseTickerList,
  safeExternalUrl,
  sanitizeRedirectPath,
} from "../src/lib/security.ts";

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

test("Security: all 24 API routes include rateLimit and no dangerouslySetInnerHTML remains in src/", () => {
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
  assert.equal(routeFiles.length, 24, `Expected 24 API routes, found ${routeFiles.length}`);

  for (const file of routeFiles) {
    const content = fs.readFileSync(file, "utf8");
    assert.ok(content.includes("rateLimit("), `Missing rateLimit() in ${file}`);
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
