import { NextResponse, type NextRequest } from "next/server";
import { sanitizeRedirectPath } from "@/lib/security";
import { updateSession } from "@/lib/supabase/middleware";

// Next.js 16에서 middleware.ts가 proxy.ts로 이름이 바뀌었다(AGENTS.md가 경고하는 breaking
// change 중 하나 — node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md
// 확인 완료). src/app과 같은 레벨(src/proxy.ts)에 둬야 인식된다.

// ---------------------------------------------------------------------------
// 서버 사이드 라우트 보호
// ---------------------------------------------------------------------------

// 로그인해야만 볼 수 있는 페이지 경로. 비로그인이면 /onboarding/login으로 리다이렉트.
const PROTECTED_PAGES = ["/my", "/watchlist", "/alerts", "/admin"];
const MFA_PAGE = "/onboarding/verify-mfa";
const MFA_ALLOWED_PAGES = [MFA_PAGE, "/onboarding/update-password"];

// 이미 로그인된 사용자가 방문하면 홈(/)으로 보내는 "게스트 전용" 페이지.
// 재설정 메일 링크 타고 온 update-password는 세션이 자동 생성되므로 예외.
const GUEST_ONLY_PAGES = ["/onboarding/login", "/onboarding/reset-password"];

function isProtected(pathname: string) {
  return PROTECTED_PAGES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}

function isGuestOnly(pathname: string) {
  return GUEST_ONLY_PAGES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}

function isMfaAllowed(pathname: string) {
  return MFA_ALLOWED_PAGES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}

/**
 * updateSession()이 설정한 Set-Cookie 헤더 및 Cache-Control 등 관련 헤더를 redirect 응답에도 복사한다.
 * Supabase SSR의 세션 갱신(refresh) 쿠키가 redirect 때 유실되면,
 * 리다이렉트 직후 세션이 풀려서 다시 로그인 화면으로 돌아가는 루프가 생긴다.
 */
function copySessionHeaders(from: NextResponse, to: NextResponse): NextResponse {
  from.headers.getSetCookie().forEach((cookie) => {
    to.headers.append("set-cookie", cookie);
  });
  const cacheControl = from.headers.get("cache-control");
  if (cacheControl) {
    to.headers.set("cache-control", cacheControl);
  }
  return to;
}

function resolveSafeNext(raw: string | null | undefined): string {
  const sanitized = sanitizeRedirectPath(raw, "/");
  if (sanitized.startsWith("/onboarding/login") || sanitized.startsWith("/onboarding/verify-mfa")) {
    return "/";
  }
  return sanitized;
}

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // API 라우트는 각 라우트 핸들러의 requireAuth()가 401/403 JSON을 반환하도록 통과시킨다.
  // 병렬 API 요청이 매번 updateSession()을 호출하면 Supabase Refresh Token 경합이 생길 수 있으므로 먼저 통과시킨다.
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const { response, user, mfaRequired } = await updateSession(request);

  // 비로그인 상태에서 보호 경로 또는 2FA 검증 페이지 접근 시 로그인으로 (?next= 보존)
  if (!user && (isProtected(pathname) || pathname === MFA_PAGE)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/onboarding/login";
    const returnTo = isProtected(pathname) ? resolveSafeNext(`${pathname}${search}`) : "/";
    loginUrl.search = returnTo !== "/" ? `?next=${encodeURIComponent(returnTo)}` : "";
    return copySessionHeaders(response, NextResponse.redirect(loginUrl));
  }

  // 2FA(TOTP)가 등록된 계정의 aal1 미완료 세션은 검증 페이지로 강제 이동
  if (user && mfaRequired && !isMfaAllowed(pathname)) {
    const mfaUrl = request.nextUrl.clone();
    const existingNext = request.nextUrl.searchParams.get("next");
    const returnTo = existingNext
      ? resolveSafeNext(existingNext)
      : !isGuestOnly(pathname)
        ? resolveSafeNext(`${pathname}${search}`)
        : "/";
    mfaUrl.pathname = MFA_PAGE;
    mfaUrl.search = returnTo !== "/" ? `?next=${encodeURIComponent(returnTo)}` : "";
    return copySessionHeaders(response, NextResponse.redirect(mfaUrl));
  }

  // 이미 aal2 완료(또는 2FA 미설정) 사용자는 verify-mfa/게스트 전용 페이지에서 원래 목적지(또는 홈)로
  if (user && !mfaRequired && (isGuestOnly(pathname) || pathname === MFA_PAGE)) {
    const nextPath = resolveSafeNext(request.nextUrl.searchParams.get("next"));
    const targetUrl = new URL(nextPath, request.nextUrl.origin);
    return copySessionHeaders(response, NextResponse.redirect(targetUrl));
  }

  return response;
}

export const config = {
  // 정적 자산·이미지 최적화 경로는 제외 — 안 그러면 CSS/JS/이미지 로딩마다 불필요하게
  // Supabase 세션 갱신 요청이 걸린다.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
