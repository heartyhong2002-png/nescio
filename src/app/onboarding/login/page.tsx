"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { sanitizeRedirectPath } from "@/lib/security";
import { useAuth } from "@/lib/storage";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "otp" | "password-login" | "password-signup";

function resolveSafeNext(raw: string | null): string {
  const sanitized = sanitizeRedirectPath(raw, "/");
  if (sanitized.startsWith("/onboarding/login") || sanitized.startsWith("/onboarding/verify-mfa")) {
    return "/";
  }
  return sanitized;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = resolveSafeNext(searchParams.get("next"));
  const { sendEmailOtp, verifyEmailOtp, signInWithGoogle, signInWithKakao, signIn, signUp } = useAuth();
  const [mode, setMode] = useState<AuthMode>("otp");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  async function routeAfterSignIn() {
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();

    // 기존 TOTP 2FA가 등록된 사용자는 TOTP 검증 페이지로 보낸다.
    const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalData && aalData.currentLevel === "aal1" && aalData.nextLevel === "aal2") {
      setSubmitting(false);
      router.push(
        nextPath !== "/" ? `/onboarding/verify-mfa?next=${encodeURIComponent(nextPath)}` : "/onboarding/verify-mfa",
      );
      return;
    }

    const userId = userData.user?.id;
    if (!userId) {
      setSubmitting(false);
      router.push("/onboarding/persona");
      return;
    }
    const { data: profile } = await supabase.from("profiles").select("onboarded").eq("id", userId).single();
    setSubmitting(false);
    router.push(profile?.onboarded ? nextPath : "/onboarding/persona");
  }

  async function handleSendOtp(event?: FormEvent) {
    event?.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError("이메일을 입력해 주세요.");
      return;
    }
    setError("");
    setNotice("");
    setSubmitting(true);

    const { error: sendError } = await sendEmailOtp(trimmed);
    setSubmitting(false);
    if (sendError) {
      setError(sendError);
      return;
    }

    setOtpSent(true);
    setOtpCode("");
    setResendCooldown(60);
    setNotice("이메일로 6자리 인증코드를 보냈어요. 메일함(스팸함 포함)을 확인해 주세요.");
  }

  async function handleVerifyOtp(event: FormEvent) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    const cleanCode = otpCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setError("이메일로 받은 6자리 숫자 코드를 입력해 주세요.");
      return;
    }
    setError("");
    setNotice("");
    setSubmitting(true);

    const { error: verifyError } = await verifyEmailOtp(trimmedEmail, cleanCode);
    if (verifyError) {
      setSubmitting(false);
      setError(verifyError);
      return;
    }

    await routeAfterSignIn();
  }

  async function handleGoogleSignIn() {
    setError("");
    setNotice("");
    setSubmitting(true);
    const { error: googleError } = await signInWithGoogle(nextPath);
    if (googleError) {
      setSubmitting(false);
      setError(googleError);
    }
  }

  async function handleKakaoSignIn() {
    setError("");
    setNotice("");
    setSubmitting(true);
    const { error: kakaoError } = await signInWithKakao(nextPath);
    if (kakaoError) {
      setSubmitting(false);
      setError(kakaoError);
    }
  }

  async function handlePasswordSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError("이메일과 비밀번호를 입력해 주세요.");
      return;
    }
    setError("");
    setNotice("");
    setSubmitting(true);

    if (mode === "password-signup") {
      const { error: signUpError, needsEmailConfirm } = await signUp(email.trim(), password);
      setSubmitting(false);
      if (signUpError) {
        setError(signUpError);
        return;
      }
      if (needsEmailConfirm) {
        setNotice("가입 확인 메일을 보냈어요. 메일함에서 인증 링크를 누른 뒤 다시 로그인해 주세요.");
        setMode("password-login");
        return;
      }
      router.push("/onboarding/persona");
      return;
    }

    const { error: signInError } = await signIn(email.trim(), password);
    if (signInError) {
      setSubmitting(false);
      setError(signInError);
      return;
    }

    await routeAfterSignIn();
  }

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setNotice("");
    if (next !== "otp") {
      setOtpSent(false);
      setOtpCode("");
    }
  }

  const title =
    mode === "otp"
      ? otpSent
        ? "인증코드 입력"
        : "이메일로 시작하기"
      : mode === "password-login"
        ? "비밀번호로 로그인"
        : "비밀번호로 회원가입";

  const subtitle =
    mode === "otp"
      ? otpSent
        ? `${email.trim()} 메일함의 6자리 코드를 입력하면 바로 시작해요.`
        : "비밀번호나 별도 인증 앱 없이 이메일 6자리 코드로 가입과 로그인이 한 번에 끝나요."
      : "기존 이메일·비밀번호 계정이 있다면 아래에서 로그인할 수 있어요.";

  return (
    <main className="page intelligence-page" style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px" }}>
      <div style={{ width: "100%", maxWidth: 440, display: "flex", flexDirection: "column", gap: 18 }}>
        <Link
          href="/"
          style={{
            alignSelf: "flex-start",
            fontSize: 13,
            fontWeight: 600,
            color: "var(--intel-accent-text, #c4b5fd)",
            textDecoration: "none",
          }}
        >
          ← 로그인 없이 홈 둘러보기
        </Link>

        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--line)",
            borderRadius: 20,
            padding: "30px 26px",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--intel-accent-text, #c4b5fd)", marginBottom: 6 }}>
              nescio · 3초 로그인
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.35, color: "var(--ink)", margin: 0 }}>
              {title}
            </h1>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 8, lineHeight: 1.55 }}>
              {subtitle}
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <button
              type="button"
              onClick={() => void handleKakaoSignIn()}
              disabled={submitting}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                width: "100%",
                padding: "12px 16px",
                borderRadius: 12,
                border: "none",
                background: "#FEE500",
                color: "#191919",
                fontSize: 14,
                fontWeight: 700,
                cursor: submitting ? "default" : "pointer",
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#191919"
                  d="M12 3C6.477 3 2 6.463 2 10.736c0 2.728 1.812 5.125 4.544 6.498l-.968 3.553c-.085.312.268.56.542.38l4.236-2.8c.536.07 1.086.106 1.646.106 5.523 0 10-3.463 10-7.737C22 6.463 17.523 3 12 3Z"
                />
              </svg>
              카카오로 3초 만에 시작하기
            </button>

            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={submitting}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                width: "100%",
                padding: "12px 16px",
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "#f7f8fc",
                color: "#171a23",
                fontSize: 14,
                fontWeight: 700,
                cursor: submitting ? "default" : "pointer",
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7Z" />
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.4 7.3 24 12 24Z" />
                <path fill="#FBBC05" d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3V6.6H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l4-3.1Z" />
                <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.3 2.6 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
              </svg>
              Google로 3초 만에 시작하기
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "var(--muted)" }}>
            <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
            <span>또는 이메일로 계속하기</span>
            <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
          </div>

          <div
            role="tablist"
            aria-label="로그인 방식 선택"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 4,
              padding: 4,
              borderRadius: 12,
              background: "var(--bg)",
            }}
          >
            {(
              [
                ["otp", "이메일 코드"],
                ["password-login", "비밀번호"],
                ["password-signup", "회원가입"],
              ] as const
            ).map(([key, label]) => {
              const active = mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchMode(key)}
                  style={{
                    padding: "8px 6px",
                    borderRadius: 9,
                    border: "none",
                    background: active ? "var(--surface)" : "transparent",
                    color: active ? "var(--ink)" : "var(--muted)",
                    fontSize: 12.5,
                    fontWeight: active ? 700 : 500,
                    cursor: "pointer",
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>

        {mode === "otp" && !otpSent && (
          <form onSubmit={handleSendOtp} style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", marginBottom: 18 }}>
            <input
              className="field"
              type="email"
              placeholder="이메일 주소 입력"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              autoFocus
            />
            {error && <div className="error-box">{error}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? "코드 보내는 중..." : "6자리 인증코드 받기"}
            </button>
          </form>
        )}

        {mode === "otp" && otpSent && (
          <form onSubmit={handleVerifyOtp} style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", marginBottom: 18 }}>
            <input
              className="field"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="6자리 숫자 코드"
              value={otpCode}
              onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              style={{ letterSpacing: "0.35em", textAlign: "center", fontSize: 18, fontWeight: 700 }}
              autoFocus
            />
            {notice && <div className="note-box" style={{ fontSize: 12.5 }}>{notice}</div>}
            {error && <div className="error-box">{error}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting || otpCode.length !== 6}>
              {submitting ? "확인 중..." : "인증하고 시작하기"}
            </button>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, marginTop: 4 }}>
              <button
                type="button"
                className="muted"
                style={{ textDecoration: "underline" }}
                onClick={() => {
                  setOtpSent(false);
                  setOtpCode("");
                  setError("");
                  setNotice("");
                }}
              >
                다른 이메일 입력
              </button>
              <button
                type="button"
                disabled={submitting || resendCooldown > 0}
                style={{
                  color: resendCooldown > 0 ? "var(--muted)" : "var(--accent)",
                  textDecoration: resendCooldown > 0 ? "none" : "underline",
                  cursor: resendCooldown > 0 ? "default" : "pointer",
                }}
                onClick={() => void handleSendOtp()}
              >
                {resendCooldown > 0 ? `다시 보내기 (${resendCooldown}초)` : "코드 다시 보내기"}
              </button>
            </div>
          </form>
        )}

        {mode !== "otp" && (
          <form onSubmit={handlePasswordSubmit} style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", marginBottom: 18 }}>
            <input
              className="field"
              type="email"
              placeholder="이메일"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />
            <input
              className="field"
              type="password"
              placeholder="비밀번호"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === "password-login" ? "current-password" : "new-password"}
            />
            {notice && <div className="note-box" style={{ fontSize: 12.5 }}>{notice}</div>}
            {error && <div className="error-box">{error}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? "처리 중..." : mode === "password-login" ? "로그인" : "가입하고 시작하기"}
            </button>
          </form>
        )}

        {mode === "password-login" && (
          <div style={{ textAlign: "right", width: "100%", marginBottom: 10 }}>
            <Link href="/onboarding/reset-password" style={{ fontSize: 12, color: "var(--accent)" }}>
              비밀번호를 잊으셨나요?
            </Link>
          </div>
        )}

        <div className="muted" style={{ fontSize: 12.5, textAlign: "center", display: "flex", flexDirection: "column", gap: 8 }}>
          {mode === "otp" ? (
            <div>
              기존 비밀번호 계정이 있으신가요?{" "}
              <button type="button" style={{ textDecoration: "underline", color: "var(--ink)" }} onClick={() => switchMode("password-login")}>
                비밀번호로 로그인
              </button>
            </div>
          ) : (
            <>
              <div>
                {mode === "password-login" ? (
                  <>
                    비밀번호 계정이 없으신가요?{" "}
                    <button type="button" style={{ textDecoration: "underline", color: "var(--ink)" }} onClick={() => switchMode("password-signup")}>
                      비밀번호로 회원가입
                    </button>
                  </>
                ) : (
                  <>
                    이미 계정이 있으신가요?{" "}
                    <button type="button" style={{ textDecoration: "underline", color: "var(--ink)" }} onClick={() => switchMode("password-login")}>
                      로그인
                    </button>
                  </>
                )}
              </div>
              <div>
                <button type="button" style={{ textDecoration: "underline", color: "var(--accent)" }} onClick={() => switchMode("otp")}>
                  ← 비밀번호 없이 이메일 6자리 코드로 시작하기
                </button>
              </div>
            </>
          )}
        </div>
        </div>
        <div className="muted" style={{ fontSize: 12, textAlign: "center" }}>
          시세·종목·정세·공모주는 로그인 없이도 바로 볼 수 있어요. ·{" "}
          <Link href="/terms" style={{ color: "var(--ink-soft)", textDecoration: "underline" }}>
            이용약관
          </Link>{" "}
          ·{" "}
          <Link href="/privacy" style={{ color: "var(--ink-soft)", textDecoration: "underline" }}>
            개인정보처리방침
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="page" />}>
      <LoginContent />
    </Suspense>
  );
}
