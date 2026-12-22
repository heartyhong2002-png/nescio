import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "개인정보처리방침 · Nescio",
  description: "Nescio(네시오) 서비스의 개인정보 수집·이용·보관 및 이용자 권리 안내",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="page intelligence-page" style={{ minHeight: "100dvh", padding: "48px 16px 72px" }}>
      <div style={{ maxWidth: 760, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <Link
            href="/"
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "var(--intel-accent-text, #c4b5fd)",
              textDecoration: "none",
            }}
          >
            ← 홈으로 돌아가기
          </Link>
          <span className="muted" style={{ fontSize: 12 }}>
            시행일: 2026년 12월 12일
          </span>
        </div>

        <article
          className="card"
          style={{
            background: "var(--surface)",
            border: "1px solid var(--line)",
            borderRadius: 20,
            padding: "32px 28px",
            display: "flex",
            flexDirection: "column",
            gap: 24,
            lineHeight: 1.7,
          }}
        >
          <header>
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              PRIVACY POLICY
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "var(--ink)" }}>
              Nescio 개인정보처리방침
            </h1>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 10 }}>
              Nescio(이하 &ldquo;서비스&rdquo;)는 이용자의 개인정보를 소중히 다루며, 관련 법령에 따라 투명하게 처리합니다.
              종목 시세·뉴스 브리핑 등 기본 정보는 로그인 없이 열람할 수 있으며, 개인화 기능 이용 시에만 최소한의 정보를 수집합니다.
            </p>
          </header>

          <section>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px", color: "var(--ink)" }}>
              1. 수집하는 개인정보 항목 및 수집 방법
            </h2>
            <ul style={{ margin: 0, paddingLeft: 20, color: "var(--ink-soft)", fontSize: 14, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>
                <strong>회원가입 및 로그인</strong>: 이메일 주소, 인증 수단 정보(Google OAuth 이용 시 Google 계정 고유 식별자 및 이메일, 이메일 인증코드·비밀번호 로그인 시 인증 기록)
              </li>
              <li>
                <strong>맞춤형 서비스 이용 기록</strong>: 사용자가 직접 설정한 투자 성향·관심 섹터·관심종목 목록·가격/일정 알림 설정·브리핑 피드백
              </li>
              <li>
                <strong>계정 보안 정보</strong>: 2단계 인증(TOTP MFA) 등록 여부 및 인증 세션 상태(보안 유지를 위한 쿠키)
              </li>
              <li>
                <strong>1:1 제보·버그 신고</strong>: 제보 제목·내용·발생 페이지 경로(선택), 비로그인 제보 시 회신용 연락처(전화번호·카카오 아이디·Google 아이디 중 선택 — 작성자와 운영자에게만 비공개 표시)
              </li>
            </ul>
          </section>

          <section>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px", color: "var(--ink)" }}>
              2. 개인정보의 이용 목적
            </h2>
            <ul style={{ margin: 0, paddingLeft: 20, color: "var(--ink-soft)", fontSize: 14, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>이용자 식별, 로그인 세션 유지 및 2단계 인증(MFA) 기반 계정 보호</li>
              <li>관심종목 관리, 맞춤형 모닝 브리핑, 종목 비교·쏠림 진단 등 개인화 기능 제공</li>
              <li>서비스 부정 이용 방지 및 API 요청 속도 제한 등 안정적 서비스 운영</li>
            </ul>
          </section>

          <section>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px", color: "var(--ink)" }}>
              3. 개인정보 보관, 외부 위탁 및 파기
            </h2>
            <ul style={{ margin: 0, paddingLeft: 20, color: "var(--ink-soft)", fontSize: 14, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>
                <strong>보관 및 인증 인프라</strong>: 회원 인증과 사용자 설정 데이터는 Supabase 인증·데이터베이스 인프라를 통해 암호화 저장되며, OAuth 로그인 시 Google 인증 서비스를 이용합니다.
              </li>
              <li>
                <strong>보유 기간 및 파기</strong>: 회원 탈퇴 시까지 보유하며, 사용자가 <Link href="/my/security" style={{ color: "var(--intel-accent-text, #c4b5fd)" }}>마이 → 계정 보안</Link>에서 계정 삭제를 진행하면 계정 및 관련 개인화 데이터를 지체 없이 파기합니다.
              </li>
              <li>
                Nescio는 이용자의 개인정보를 제3자에게 판매하거나 광고 목적으로 제공하지 않습니다.
              </li>
            </ul>
          </section>

          <section>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px", color: "var(--ink)" }}>
              4. 이용자의 권리 및 문의처
            </h2>
            <p style={{ margin: 0, color: "var(--ink-soft)", fontSize: 14 }}>
              이용자는 언제든지 로그인 후 내 계정 설정에서 관심종목·프로필 정보를 수정하거나 계정을 삭제해 개인정보 처리 정지 및 파기를 요청할 수 있습니다.
              개인정보 보호와 관련한 문의는 서비스 내 계정 관리 또는 공식 운영 이메일(Google 인증 플랫폼에 등록된 지원 이메일)을 통해 접수할 수 있습니다.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
