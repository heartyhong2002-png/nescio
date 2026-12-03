"use client";

import { memo, useEffect, useState } from "react";
import { GlossaryText } from "@/components/GlossaryText";
import type { CompanyProfileData } from "@/lib/company-profile-helpers";
import { safeExternalUrl } from "@/lib/security";

type ProfileState = {
  ticker: string;
  loading: boolean;
  data: CompanyProfileData | null;
};

export const CompanyProfileCard = memo(function CompanyProfileCard({
  ticker,
  name,
}: {
  ticker: string;
  name?: string;
}) {
  const [state, setState] = useState<ProfileState>({
    ticker: "",
    loading: true,
    data: null,
  });

  useEffect(() => {
    let cancelled = false;
    const query = name ? `?name=${encodeURIComponent(name)}` : "";
    fetch(`/api/stock/${encodeURIComponent(ticker)}/profile${query}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("기업 개요를 불러오지 못했습니다.");
        const data = (await res.json()) as CompanyProfileData;
        if (!cancelled) setState({ ticker, loading: false, data });
      })
      .catch(() => {
        if (!cancelled) setState({ ticker, loading: false, data: null });
      });

    return () => {
      cancelled = true;
    };
  }, [ticker, name]);

  const isCurrent = state.ticker === ticker;
  if (!isCurrent || state.loading) {
    return (
      <section
        className="card"
        aria-label="기업 개요 불러오는 중"
        style={{
          marginTop: 18,
          marginBottom: 18,
          padding: "16px 18px",
          borderRadius: 16,
          border: "1px solid var(--line)",
          background: "var(--surface)",
        }}
      >
        <div className="eyebrow" style={{ marginBottom: 6 }}>
          COMPANY OVERVIEW
        </div>
        <div className="skeleton" style={{ height: 96, borderRadius: 12 }} />
      </section>
    );
  }

  const data = state.data;
  if (!data) return null;

  const websiteUrl = safeExternalUrl(data.website);
  const productDetails = Array.isArray(data.productDetails) ? data.productDetails : [];
  const metaItems = [
    data.sector || data.industry
      ? { label: "업종 · 산업", value: [data.sector, data.industry].filter(Boolean).join(" · ") }
      : null,
    data.headquarters ? { label: "본사 위치", value: data.headquarters } : null,
    data.ceo ? { label: "대표자(CEO)", value: data.ceo } : null,
    data.employees ? { label: "임직원 수", value: `${data.employees.toLocaleString("ko-KR")}명` } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  return (
    <section
      className="card"
      aria-labelledby="company-profile-title"
      style={{
        marginTop: 18,
        marginBottom: 18,
        padding: "18px 20px",
        borderRadius: 16,
        border: "1px solid var(--line)",
        background: "var(--surface)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 10,
          marginBottom: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}>
            COMPANY OVERVIEW
          </div>
          <h2 id="company-profile-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            이 회사는 뭐 하는 곳인가요?
          </h2>
        </div>
        {websiteUrl && (
          <a
            href={websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontSize: 12, color: "#fd83bf", fontWeight: 600, textDecoration: "none" }}
          >
            공식 홈페이지 ↗
          </a>
        )}
      </div>

      <p style={{ margin: "0 0 12px", fontSize: 13.5, lineHeight: 1.65, fontWeight: 500 }}>
        <GlossaryText text={data.oneLiner} />
      </p>

      <div
        style={{
          padding: "12px 14px",
          borderRadius: 12,
          border: "1px solid var(--line)",
          background: "rgba(255, 255, 255, 0.025)",
          marginBottom: 14,
        }}
      >
        <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--muted)", marginBottom: 5 }}>
          어떻게 돈을 버나요? (수익 모델)
        </div>
        <div style={{ fontSize: 13, lineHeight: 1.65 }}>
          <GlossaryText text={data.revenueModel} />
        </div>
      </div>

      {productDetails.length > 0 ? (
        <div style={{ marginBottom: data.businessSegments.length > 0 || metaItems.length > 0 ? 14 : 0 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--muted)", marginBottom: 8 }}>
            직접 판매·서비스하는 대표 상품 · IP
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: 8,
            }}
          >
            {productDetails.map((item) => (
              <div
                key={item.name}
                style={{
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  background: "rgba(253, 131, 191, 0.05)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13, fontWeight: 700 }}>{item.name}</strong>
                  {item.category && (
                    <span
                      style={{
                        fontSize: 10.5,
                        padding: "2px 7px",
                        borderRadius: 999,
                        border: "1px solid var(--line)",
                        color: "#fd83bf",
                        fontWeight: 600,
                      }}
                    >
                      {item.category}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, lineHeight: 1.5, color: "var(--muted)" }}>
                  <GlossaryText text={item.description} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        data.flagshipProducts.length > 0 && (
          <div style={{ marginBottom: data.businessSegments.length > 0 || metaItems.length > 0 ? 12 : 0 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--muted)", marginBottom: 7 }}>
              주력 제품 · 서비스
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {data.flagshipProducts.map((product) => (
                <span
                  key={product}
                  style={{
                    fontSize: 12,
                    padding: "4px 10px",
                    borderRadius: 999,
                    border: "1px solid var(--line)",
                    background: "rgba(253, 131, 191, 0.08)",
                    fontWeight: 600,
                  }}
                >
                  {product}
                </span>
              ))}
            </div>
          </div>
        )
      )}

      {data.businessSegments.length > 0 && (
        <div style={{ marginBottom: metaItems.length > 0 ? 14 : 0 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--muted)", marginBottom: 7 }}>
            주요 사업 부문
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {data.businessSegments.map((segment) => (
              <span
                key={segment}
                style={{
                  fontSize: 11.5,
                  padding: "3px 9px",
                  borderRadius: 999,
                  border: "1px solid var(--line)",
                  color: "var(--muted)",
                }}
              >
                {segment}
              </span>
            ))}
          </div>
        </div>
      )}

      {metaItems.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
            gap: 10,
            paddingTop: 12,
            borderTop: "1px solid var(--line)",
          }}
        >
          {metaItems.map((item) => (
            <div key={item.label} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 11, color: "var(--muted)" }}>{item.label}</span>
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>{item.value}</span>
            </div>
          ))}
        </div>
      )}

      {data.sources && data.sources.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 11, color: "var(--muted)" }}>
          자료 출처: {data.sources.join(" · ")}
        </div>
      )}
    </section>
  );
});
