import { NextResponse, type NextRequest } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { sanitizeRedirectPath } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

function resolveSafeNext(raw: string | null): string {
  const sanitized = sanitizeRedirectPath(raw, "/");
  if (
    sanitized.startsWith("/onboarding/login") ||
    sanitized.startsWith("/onboarding/verify-mfa") ||
    sanitized.startsWith("/auth/callback")
  ) {
    return "/";
  }
  return sanitized;
}

export async function GET(request: NextRequest) {
  const { ok, retryAfterMs } = rateLimit(`auth-callback:${clientIp(request)}`, 20, 60_000);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = resolveSafeNext(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(`${origin}/onboarding/login?next=${encodeURIComponent(next)}`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(`${origin}/onboarding/login?next=${encodeURIComponent(next)}`);
  }

  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalData && aalData.currentLevel === "aal1" && aalData.nextLevel === "aal2") {
    const mfaPath = next !== "/" ? `/onboarding/verify-mfa?next=${encodeURIComponent(next)}` : "/onboarding/verify-mfa";
    return NextResponse.redirect(`${origin}${mfaPath}`);
  }

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (userId) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarded")
      .eq("id", userId)
      .maybeSingle();

    if (!profile?.onboarded) {
      return NextResponse.redirect(`${origin}/onboarding/persona`);
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
