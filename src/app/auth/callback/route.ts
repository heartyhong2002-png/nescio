import { NextResponse, type NextRequest } from "next/server";
import { sanitizeRedirectPath } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = sanitizeRedirectPath(searchParams.get("next"), "/");

  if (!code) {
    return NextResponse.redirect(`${origin}/onboarding/login?next=${encodeURIComponent(next)}`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(`${origin}/onboarding/login?next=${encodeURIComponent(next)}`);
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
