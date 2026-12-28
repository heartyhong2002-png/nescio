export interface AdminCandidateUser {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
}

/**
 * Supabase `app_metadata.role === "admin"` 또는 `ADMIN_EMAILS` 허용목록 기반으로 관리자 여부를 판별한다.
 * (`user_metadata`는 사용자가 임의로 수정할 수 있으므로 절대 권한 판별에 사용하지 않는다.)
 */
export function isAdminUser(
  user: AdminCandidateUser | null | undefined,
  adminEmailsEnv = "",
): boolean {
  if (!user) return false;
  if (user.app_metadata?.role === "admin") return true;
  const adminEmails = adminEmailsEnv
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (adminEmails.length === 0 || !user.email) return false;
  return adminEmails.includes(user.email.trim().toLowerCase());
}
