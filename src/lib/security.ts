/**
 * 공용 보안 유틸리티 (클라이언트/서버 공용 — Node 전용 API나 serverEnv를 import하지 않음).
 * - 티커 형식/배열 상한 검증
 * - 외부 링크 스킴 화이트리스트 (https/http만 허용, javascript:/data: 차단)
 * - 오픈 리다이렉트 방어 (?next= 등 내부 경로 검증)
 * - API 에러 메시지 마스킹 (내부 스택/URL/키/DB 오류 노출 방지)
 */

const TICKER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,13}[A-Za-z0-9])?$/;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;

/**
 * 국내(005930)·미국(AAPL, BRK.B, BRK-B)·아시아(7203.T, 0700.HK, 600519.SS, 2330.TW, VHM.VN)
 * 티커만 허용한다. 경로 탐색(`..`), 공백, 슬래시, 특수문자를 차단한다.
 */
export function isValidTicker(ticker: unknown): ticker is string {
  if (typeof ticker !== "string") return false;
  const trimmed = ticker.trim();
  if (!trimmed || trimmed.length > 15) return false;
  if (trimmed.includes("..")) return false;
  return TICKER_PATTERN.test(trimmed);
}

/**
 * 쉼표 구분 티커 목록을 파싱해 유효한 티커만 중복 제거 후 maxCount개로 제한한다.
 */
export function parseTickerList(raw: string | null | undefined, maxCount: number): string[] {
  if (!raw || maxCount <= 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!isValidTicker(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= maxCount) break;
  }
  return result;
}

/**
 * 외부 링크(<a href=...>) 렌더링 전 스킴을 검증해 https:// 또는 http://만 허용한다.
 * javascript:, data:, vbscript:, file: 등 위험 스킴은 undefined를 반환한다.
 */
export function safeExternalUrl(raw: string | null | undefined): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_PATTERN.test(trimmed)) return undefined;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

/**
 * 로그인/인증 후 리다이렉트 경로(?next= 등)가 같은 출처의 안전한 상대 경로인지 검증한다.
 * //evil.com, /\evil.com, https://evil.com, javascript:... 등은 fallback으로 대체한다.
 */
export function sanitizeRedirectPath(next: string | null | undefined, fallback = "/"): string {
  if (typeof next !== "string") return fallback;
  const trimmed = next.trim();
  if (!trimmed || CONTROL_CHAR_PATTERN.test(trimmed)) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\") || trimmed.includes("\\")) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "https://nescio.local");
    if (parsed.origin !== "https://nescio.local") return fallback;
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * 로그 문자열에서 API 키, Bearer 토큰, 이메일 등 민감정보를 마스킹한다.
 */
export function redactSecrets(input: string): string {
  return input
    .replace(
      /([?&](?:authkey|crtfc_key|serviceKey|apiKey|api_key|key|token|access_token|refresh_token|password|secret)=)[^&\s]+/gi,
      "$1[REDACTED]",
    )
    .replace(/(Bearer|DeepL-Auth-Key)\s+[A-Za-z0-9._:-]+/gi, "$1 [REDACTED]")
    .replace(/\b(?:sk|gsk|nvapi)-[A-Za-z0-9_-]{10,}\b/g, "[REDACTED_KEY]")
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED_KEY]")
    .replace(/\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, "$1***@$2");
}

/**
 * 상태 변경(POST/PUT/PATCH/DELETE) 요청의 Origin/Referer를 검증해 교차 사이트 요청 위조(CSRF)를 방어한다.
 */
export function verifySameOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") return false;

  const expectedHost = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim().toLowerCase();
  const origin = request.headers.get("origin");
  if (origin) {
    if (origin === "null") return false;
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return expectedHost ? originHost === expectedHost : true;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      return expectedHost ? refererHost === expectedHost : true;
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * 회원가입 및 비밀번호 재설정 시 최소 비밀번호 강도를 검증한다.
 * - 8자 이상 128자 이하
 * - 영문자 + (숫자 또는 특수문자) 조합 필수
 */
export function validatePasswordStrength(password: string): { ok: boolean; error?: string } {
  if (password.length < 8) {
    return { ok: false, error: "비밀번호는 최소 8자 이상이어야 해요." };
  }
  if (password.length > 128) {
    return { ok: false, error: "비밀번호는 128자 이하로 입력해 주세요." };
  }
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigitOrSymbol = /[0-9]|[^A-Za-z0-9]/.test(password);
  if (!hasLetter || !hasDigitOrSymbol) {
    return { ok: false, error: "비밀번호는 영문자와 숫자(또는 특수문자)를 모두 포함해야 해요." };
  }
  return { ok: true };
}

/**
 * API catch 블록에서 내부 오류 원문(스택, 파일 경로, API 키가 포함된 URL, DB 오류)이
 * 클라이언트에 직접 노출되지 않도록 서버 로그만(민감정보 마스킹 후) 남기고 안전한 사용자 메시지를 반환한다.
 */
export function maskApiError(error: unknown, fallbackMessage: string, context?: string): string {
  if (context) {
    const raw = error instanceof Error ? error.stack || error.message : String(error);
    console.error(`[${context}]`, redactSecrets(raw));
  }
  return fallbackMessage;
}
