import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { isAdminUser as checkIsAdminUser } from "@/lib/admin-helpers";
import { requireAuth } from "@/lib/require-auth";
import { serverEnv } from "@/lib/server-env";
import { createAdminClient } from "@/lib/supabase/admin";

type AdminAuthSuccess = { user: User; response: null };
type AdminAuthFailure = { user: null; response: NextResponse };
export type AdminAuthResult = AdminAuthSuccess | AdminAuthFailure;

export interface AdminAuditEntry {
  actorId: string;
  actorEmail: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Supabase `app_metadata.role === "admin"` 또는 `ADMIN_EMAILS` 허용목록 기반으로 관리자 여부를 판별한다.
 * (`user_metadata`는 사용자가 임의로 수정할 수 있으므로 절대 권한 판별에 사용하지 않는다.)
 */
export function isAdminUser(
  user: Pick<User, "email" | "app_metadata"> | null | undefined,
  adminEmailsEnv?: string,
): boolean {
  return checkIsAdminUser(user, adminEmailsEnv ?? serverEnv("ADMIN_EMAILS") ?? "");
}

/**
 * 관리자 전용 API 라우트 가드:
 * 1. 로그인 확인 (`401`)
 * 2. MFA(2단계 인증) 등록 계정은 AAL2 검증 완료 필수 (`403`)
 * 3. 관리자 권한(`app_metadata.role === "admin"` 또는 `ADMIN_EMAILS`) 확인 (`403`)
 */
export async function requireAdmin(): Promise<AdminAuthResult> {
  const auth = await requireAuth({ requireMfa: true });
  if (auth.response) return auth;

  if (!isAdminUser(auth.user)) {
    return {
      user: null,
      response: NextResponse.json({ error: "관리자 권한이 필요해요." }, { status: 403 }),
    };
  }

  return { user: auth.user, response: null };
}

/**
 * 관리자 변경 작업을 불변(append-only) 감사 로그 테이블 `admin_audit_logs`에 기록한다.
 * 마이그레이션 적용 전이거나 일시적 DB 장애가 있어도 본 작업은 중단하지 않고 경고만 남긴다.
 */
export async function logAdminAudit(entry: AdminAuditEntry): Promise<void> {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !serverEnv("SUPABASE_SERVICE_ROLE_KEY")) {
      return;
    }
    const admin = createAdminClient();
    const { error } = await admin.from("admin_audit_logs").insert({
      actor_id: entry.actorId,
      actor_email: entry.actorEmail,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId ?? null,
      metadata: entry.metadata ?? {},
    });
    if (error) {
      console.warn("[admin-audit] 기록 실패:", error.message);
    }
  } catch (err) {
    console.warn("[admin-audit] 예외:", err instanceof Error ? err.message : err);
  }
}
