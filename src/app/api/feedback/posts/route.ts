import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { feedbackPostAdminUpdateSchema, feedbackPostCreateSchema } from "@/lib/api-schemas";
import { clientIp, rateLimitDistributed } from "@/lib/rate-limit";
import { requireAuth } from "@/lib/require-auth";
import { maskApiError, sanitizeRedirectPath, verifySameOrigin } from "@/lib/security";
import { serverEnv } from "@/lib/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerSupabaseClient } from "@/lib/supabase/server";

export type FeedbackPostRow = {
  id: string;
  user_id: string | null;
  is_guest: boolean;
  author_email: string | null;
  contact_type: "phone" | "kakao" | "google" | null;
  contact_value: string | null;
  category: "bug" | "data" | "feature" | "other";
  title: string;
  content: string;
  page_path: string | null;
  status: "received" | "in_progress" | "resolved";
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
};

function isAdminUser(user: User | null): boolean {
  if (!user) return false;
  if (user.app_metadata?.role === "admin") return true;
  const rawAdmins = serverEnv("ADMIN_EMAILS") ?? "";
  const adminEmails = rawAdmins
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (adminEmails.length === 0 || !user.email) return false;
  return adminEmails.includes(user.email.trim().toLowerCase());
}

function validateGuestContact(type: string | null | undefined, value: string | null | undefined): string | null {
  if (!type) return "연락 수단(전화번호·카카오·구글)을 선택해 주세요.";
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "회신받을 연락처 또는 아이디를 입력해 주세요.";
  if (type === "phone") {
    const digits = trimmed.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) {
      return "올바른 전화번호를 입력해 주세요. (숫자 8~15자리)";
    }
  } else if (trimmed.length < 2 || trimmed.length > 120) {
    return type === "kakao" ? "올바른 카카오 아이디를 입력해 주세요." : "올바른 Google 아이디(이메일)를 입력해 주세요.";
  }
  return null;
}

export async function GET(request: Request) {
  try {
    const { ok, retryAfterMs } = await rateLimitDistributed(`feedback-list:${clientIp(request)}`, 30, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ posts: [], isAdmin: false, authenticated: false });
    }

    const admin = isAdminUser(user);
    if (admin) {
      const adminClient = createAdminClient();
      const { data, error } = await adminClient
        .from("feedback_posts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) {
        const message = maskApiError(error, "제보 목록을 불러오지 못했습니다.", "feedback/posts:admin-get");
        return NextResponse.json({ error: message }, { status: 500 });
      }
      return NextResponse.json({ posts: (data ?? []) as FeedbackPostRow[], isAdmin: true, authenticated: true });
    }

    // 일반 로그인 사용자는 RLS(user_id = auth.uid())로 본인 글만 조회
    const { data, error } = await supabase
      .from("feedback_posts")
      .select("id, user_id, is_guest, author_email, contact_type, contact_value, category, title, content, page_path, status, admin_reply, replied_at, created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      const message = maskApiError(error, "내 제보 내역을 불러오지 못했습니다.", "feedback/posts:get");
      return NextResponse.json({ error: message }, { status: 500 });
    }

    return NextResponse.json({ posts: (data ?? []) as FeedbackPostRow[], isAdmin: false, authenticated: true });
  } catch (error) {
    const message = maskApiError(error, "제보 목록을 불러오지 못했습니다.", "feedback/posts:get");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
    }

    const { ok, retryAfterMs } = await rateLimitDistributed(`feedback-create:${clientIp(request)}`, 5, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = feedbackPostCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "입력 내용을 다시 확인해 주세요.";
      return NextResponse.json({ error: firstIssue }, { status: 400 });
    }

    // 허니팟 필드에 값이 있으면 봇 요청으로 간주하고 조용히 무시
    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      return NextResponse.json({ ok: true });
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const isGuest = !user;
    if (isGuest) {
      const contactErr = validateGuestContact(parsed.data.contactType, parsed.data.contactValue);
      if (contactErr) {
        return NextResponse.json({ error: contactErr }, { status: 400 });
      }
    }

    const safePagePath = parsed.data.pagePath ? sanitizeRedirectPath(parsed.data.pagePath, "/") : null;
    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("feedback_posts")
      .insert({
        user_id: user?.id ?? null,
        is_guest: isGuest,
        author_email: user?.email ?? null,
        contact_type: parsed.data.contactType ?? null,
        contact_value: parsed.data.contactValue?.trim() || null,
        category: parsed.data.category,
        title: parsed.data.title,
        content: parsed.data.content,
        page_path: safePagePath,
        status: "received",
      })
      .select("id, category, title, status, created_at")
      .single();

    if (error) {
      const message = maskApiError(error, "제보를 접수하지 못했습니다.", "feedback/posts:post");
      return NextResponse.json({ error: message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, post: data }, { status: 201 });
  } catch (error) {
    const message = maskApiError(error, "제보를 접수하지 못했습니다.", "feedback/posts:post");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
    }

    const { ok, retryAfterMs } = await rateLimitDistributed(`feedback-admin:${clientIp(request)}`, 20, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const auth = await requireAuth();
    if (auth.response) return auth.response;
    if (!isAdminUser(auth.user)) {
      return NextResponse.json({ error: "관리자 권한이 필요해요." }, { status: 403 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = feedbackPostAdminUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "올바른 수정 요청이 아닙니다." }, { status: 400 });
    }

    const patch: Record<string, unknown> = {};
    if (parsed.data.status !== undefined) patch.status = parsed.data.status;
    if (parsed.data.adminReply !== undefined) {
      patch.admin_reply = parsed.data.adminReply || null;
      patch.replied_at = parsed.data.adminReply ? new Date().toISOString() : null;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "변경할 내용이 없습니다." }, { status: 400 });
    }

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("feedback_posts")
      .update(patch)
      .eq("id", parsed.data.id)
      .select("*")
      .single();

    if (error) {
      const message = maskApiError(error, "제보 상태를 업데이트하지 못했습니다.", "feedback/posts:patch");
      return NextResponse.json({ error: message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, post: data });
  } catch (error) {
    const message = maskApiError(error, "제보 상태를 업데이트하지 못했습니다.", "feedback/posts:patch");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
    }

    const { ok, retryAfterMs } = await rateLimitDistributed(`feedback-delete:${clientIp(request)}`, 20, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const auth = await requireAuth();
    if (auth.response) return auth.response;

    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: "올바른 제보 ID가 아닙니다." }, { status: 400 });
    }

    if (isAdminUser(auth.user)) {
      const adminClient = createAdminClient();
      const { error } = await adminClient.from("feedback_posts").delete().eq("id", id);
      if (error) {
        const message = maskApiError(error, "제보를 삭제하지 못했습니다.", "feedback/posts:admin-delete");
        return NextResponse.json({ error: message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    // 일반 로그인 사용자는 RLS로 본인 글만 삭제
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from("feedback_posts").delete().eq("id", id).eq("user_id", auth.user.id);
    if (error) {
      const message = maskApiError(error, "제보를 삭제하지 못했습니다.", "feedback/posts:delete");
      return NextResponse.json({ error: message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = maskApiError(error, "제보를 삭제하지 못했습니다.", "feedback/posts:delete");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
