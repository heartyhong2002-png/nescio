import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "서비스 이용약관 · Nescio",
  description: "Nescio(네시오) 서비스 이용약관 및 투자 정보 면책 안내",
};

export default function TermsOfServicePage() {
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
              TERMS OF SERVICE
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "var(--ink)" }}>
              Nescio 서비스 이용약관
            </h1>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 10 }}>
              본 약관은 Nescio(이하 &ldquo;서비스&rdquo;)가 제공하는 국내·글로벌 증시 데이터, AI 뉴스 브리핑,
              공모주·매크로·정세 정보 및 개인화 기능의 이용 조건과 책임 범위를 규정합니다.
            </p>
          </header>

          <section>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px", color: "var(--ink)" }}>
              1. 서비스의 성격 및 투자 면책
            </h2>
            <ul style={{ margin: 0, paddingLeft: 20, color: "var(--ink-soft)", fontSize: 14, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>
                Nescio가 제공하는 시세, 차트, 재무지표, 공시 요약, 애널리스트 컨센서스 및 AI 브리핑은 <strong>투자 참고용 정보 제공</strong>을 목적으로 합니다.
              </li>
              <li>
                어떠한 콘텐츠도 특정 종목의 매수·매도 권유, 투자 자문 또는 수익 보장을 의미하지 않으며, 모든 투자 판단과 그 결과에 대한 책임은 이용자 본인에게 있습니다.
              </li>
              <li>
                외부 시세·뉴스·공시 제공처의 지연이나 장애로 인해 일부 데이터가 지연되거나 제공되지 않을 수 있습니다.
              </li>
            </ul>
          </section>

          <section>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px", color: "var(--ink)" }}>
              2. 계정 이용 및 보안
            </h2>
            <ul style={{ margin: 0, paddingLeft: 20, color: "var(--ink-soft)", fontSize: 14, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>
                이용자는 Google OAuth, 이메일 인증코드 또는 이메일·비밀번호 방식으로 계정을 생성하고 관심종목·알림 등 개인화 기능을 이용할 수 있습니다.
              </li>
              <li>
                이용자는 자신의 계정 접근 수단과 2단계 인증(MFA) 정보를 안전하게 관리해야 하며, 타인에게 양도하거나 대여할 수 없습니다.
              </li>
              <li>
                이용자는 언제든지 <Link href="/my/security" style={{ color: "var(--intel-accent-text, #c4b5fd)" }}>마이 → 계정 보안</Link>에서 계정을 삭제하여 이용을 종료할 수 있습니다.
              </li>
            </ul>
          </section>

          <section>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px", color: "var(--ink)" }}>
              3. 금지 행위 및 서비스 제한
            </h2>
            <p style={{ margin: 0, color: "var(--ink-soft)", fontSize: 14 }}>
              자동화된 대량 요청이나 스크래핑으로 서비스 인프라에 과도한 부하를 주는 행위, 보안·인증 우회 시도,
              타인의 계정을 도용하는 행위는 금지되며, 서비스 안정성 보호를 위해 요청 제한 또는 이용 제한 조치가 적용될 수 있습니다.
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px", color: "var(--ink)" }}>
              4. 개인정보 보호 및 약관 변경
            </h2>
            <p style={{ margin: 0, color: "var(--ink-soft)", fontSize: 14 }}>
              개인정보 처리에 관한 상세 사항은{" "}
              <Link href="/privacy" style={{ color: "var(--intel-accent-text, #c4b5fd)" }}>
                개인정보처리방침
              </Link>
              을 따릅니다. 서비스 운영상 필요에 따라 약관이 변경될 수 있으며, 변경 시 본 페이지를 통해 안내합니다.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
