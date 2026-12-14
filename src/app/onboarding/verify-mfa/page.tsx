"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { sanitizeRedirectPath } from "@/lib/security";
import { createClient } from "@/lib/supabase/client";

function resolveSafeNext(raw: string | null): string {
  const sanitized = sanitizeRedirectPath(raw, "/");
  if (sanitized.startsWith("/onboarding/login") || sanitized.startsWith("/onboarding/verify-mfa")) {
    return "/";
  }
  return sanitized;
}

function VerifyMfaContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = resolveSafeNext(searchParams.get("next"));
  const loginHref = nextPath !== "/" ? `/onboarding/login?next=${encodeURIComponent(nextPath)}` : "/onboarding/login";
  const supabase = useMemo(() => createClient(), []);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [attempts, setAttempts] = useState(0);

  async function verify() {
    if (code.length !== 6) {
      setError("6자리 코드를 입력해 주세요.");
      return;
    }
    setError("");
    setSubmitting(true);

    // Get the TOTP factor
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const totpFactor = factors?.totp?.find((f) => f.status === "verified");
    if (!totpFactor) {
      setError("등록된 인증 수단을 찾을 수 없어요.");
      setSubmitting(false);
      return;
    }

    const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId: totpFactor.id,
    });
    if (challengeError || !challengeData) {
      setError(challengeError?.message ?? "인증 요청에 실패했어요.");
      setSubmitting(false);
      return;
    }

    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: totpFactor.id,
      challengeId: challengeData.id,
      code,
    });
    if (verifyError) {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      if (newAttempts >= 3) {
        await supabase.auth.signOut();
        setError("인증에 3회 실패했어요. 다시 로그인해 주세요.");
        setTimeout(() => {
          router.refresh();
          router.replace(loginHref);
        }, 1800);
        return;
      }
      setError(`코드가 올바르지 않아요. (${3 - newAttempts}회 남음)`);
      setCode("");
      setSubmitting(false);
      return;
    }

    // AAL2 verified — 온보딩 완료 여부에 따라 원래 목적지(또는 홈)나 온보딩으로 이동
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      router.refresh();
      router.replace(nextPath);
      return;
    }
    const { data: profile } = await supabase.from("profiles").select("onboarded").eq("id", userId).single();
    router.refresh();
    router.replace(profile?.onboarded ? nextPath : "/onboarding/persona");
  }

  async function switchAccount() {
    setSubmitting(true);
    await supabase.auth.signOut();
    router.refresh();
    router.replace(loginHref);
  }

  return (
    <main className="page">
      <div className="flow flow-center">
        <div className="title-lg" style={{ margin: "16px 0 8px", alignSelf: "flex-start" }}>
          2단계 인증
        </div>
        <p className="muted" style={{ fontSize: 14, marginBottom: 28, alignSelf: "flex-start", lineHeight: 1.55 }}>
          계정에 등록된 인증 앱(Google Authenticator 등)의 6자리 코드를 입력해 주세요.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", marginBottom: 16 }}>
          <input
            className="field"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6자리 숫자 코드"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            style={{ letterSpacing: "0.35em", textAlign: "center", fontSize: 18, fontWeight: 700 }}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") void verify();
            }}
          />
          {error && <div className="error-box">{error}</div>}
          <button className="btn btn-primary btn-block" onClick={() => void verify()} disabled={submitting || code.length !== 6}>
            {submitting ? "확인 중..." : "인증하고 계속하기"}
          </button>
        </div>

        <button
          type="button"
          className="muted"
          disabled={submitting}
          onClick={() => void switchAccount()}
          style={{ fontSize: 12.5, textDecoration: "underline", marginTop: 4 }}
        >
          다른 계정으로 로그인
        </button>
      </div>
    </main>
  );
}

export default function VerifyMfaPage() {
  return (
    <Suspense fallback={<main className="page" />}>
      <VerifyMfaContent />
    </Suspense>
  );
}
