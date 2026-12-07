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

const INITIAL_VISIBLE_PRODUCTS = 4;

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
  const [expandedForTicker, setExpandedForTicker] = useState<string | null>(null);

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
      <section className="card intel-card" aria-label="기업 개요 불러오는 중">
        <div className="eyebrow" style={{ marginBottom: 6 }}>
          COMPANY OVERVIEW
        </div>
        <div className="skeleton" style={{ height: 22, width: "42%", borderRadius: 6, marginBottom: 14 }} />
        <div className="skeleton" style={{ height: 18, width: "92%", borderRadius: 6, marginBottom: 8 }} />
        <div className="skeleton" style={{ height: 18, width: "74%", borderRadius: 6, marginBottom: 14 }} />
        <div className="skeleton" style={{ height: 74, borderRadius: 12, marginBottom: 14 }} />
        <div className="company-product-grid" style={{ marginBottom: 14 }}>
          <div className="skeleton" style={{ height: 68, borderRadius: 12 }} />
          <div className="skeleton" style={{ height: 68, borderRadius: 12 }} />
          <div className="skeleton" style={{ height: 68, borderRadius: 12 }} />
          <div className="skeleton" style={{ height: 68, borderRadius: 12 }} />
        </div>
        <div className="skeleton" style={{ height: 34, borderRadius: 10 }} />
      </section>
    );
  }

  const data = state.data;
  if (!data) {
    return (
      <section className="card intel-card intel-card--compact" aria-label="기업 개요">
        <div className="eyebrow" style={{ marginBottom: 4 }}>
          COMPANY OVERVIEW
        </div>
        <div className="muted" style={{ fontSize: 13 }}>
          기업 개요 정보를 일시적으로 불러오지 못했어요. 아래 밸류체인 및 시그널 정보는 계속 확인할 수 있습니다.
        </div>
      </section>
    );
  }

  const websiteUrl = safeExternalUrl(data.website);
  const productDetails = Array.isArray(data.productDetails) ? data.productDetails : [];
  const showAllProducts = expandedForTicker === ticker;
  const visibleProducts =
    showAllProducts || productDetails.length <= INITIAL_VISIBLE_PRODUCTS
      ? productDetails
      : productDetails.slice(0, INITIAL_VISIBLE_PRODUCTS);
  const hasMoreProducts = productDetails.length > INITIAL_VISIBLE_PRODUCTS;

  const metaItems = [
    data.sector || data.industry
      ? { label: "업종 · 산업", value: [data.sector, data.industry].filter(Boolean).join(" · ") }
      : null,
    data.headquarters ? { label: "본사 위치", value: data.headquarters } : null,
    data.ceo ? { label: "대표자(CEO)", value: data.ceo } : null,
    data.employees ? { label: "임직원 수", value: `${data.employees.toLocaleString("ko-KR")}명` } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  return (
    <section className="card intel-card" aria-labelledby="company-profile-title">
      <div className="intel-card-head">
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}>
            COMPANY OVERVIEW
          </div>
          <h2 id="company-profile-title" className="intel-card-title">
            이 회사는 뭐 하는 곳인가요?
          </h2>
        </div>
        {websiteUrl && (
          <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="intel-card-link">
            공식 홈페이지 ↗
          </a>
        )}
      </div>

      <p style={{ margin: "0 0 12px", fontSize: 13.5, lineHeight: 1.65, fontWeight: 500 }}>
        <GlossaryText text={data.oneLiner} />
      </p>

      <div className="company-revenue-box">
        <div className="company-sub-label" style={{ marginBottom: 5 }}>
          어떻게 돈을 버나요? (수익 모델)
        </div>
        <div style={{ fontSize: 13, lineHeight: 1.65 }}>
          <GlossaryText text={data.revenueModel} />
        </div>
      </div>

      {productDetails.length > 0 ? (
        <div style={{ marginBottom: data.businessSegments.length > 0 || metaItems.length > 0 ? 14 : 0 }}>
          <div className="company-product-header">
            <div className="company-sub-label">직접 판매·서비스하는 대표 상품 · IP</div>
            {hasMoreProducts && (
              <button
                type="button"
                className="company-product-toggle"
                aria-expanded={showAllProducts}
                onClick={() => setExpandedForTicker(showAllProducts ? null : ticker)}
              >
                {showAllProducts ? "접기" : `전체 ${productDetails.length}개 보기`}
              </button>
            )}
          </div>
          <div className="company-product-grid">
            {visibleProducts.map((item) => (
              <div key={item.name} className="company-product-card">
                <div className="company-product-card-top">
                  <strong>{item.name}</strong>
                  {item.category && <span className="company-product-category">{item.category}</span>}
                </div>
                <div className="company-product-desc">
                  <GlossaryText text={item.description} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        data.flagshipProducts.length > 0 && (
          <div style={{ marginBottom: data.businessSegments.length > 0 || metaItems.length > 0 ? 12 : 0 }}>
            <div className="company-sub-label" style={{ marginBottom: 7 }}>
              주력 제품 · 서비스
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {data.flagshipProducts.map((product) => (
                <span key={product} className="company-product-chip">
                  {product}
                </span>
              ))}
            </div>
          </div>
        )
      )}

      {data.businessSegments.length > 0 && (
        <div style={{ marginBottom: metaItems.length > 0 ? 14 : 0 }}>
          <div className="company-sub-label" style={{ marginBottom: 7 }}>
            주요 사업 부문
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {data.businessSegments.map((segment) => (
              <span key={segment} className="company-segment-tag">
                {segment}
              </span>
            ))}
          </div>
        </div>
      )}

      {metaItems.length > 0 && (
        <div className="company-meta-grid">
          {metaItems.map((item) => (
            <div key={item.label} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 11, color: "var(--muted)" }}>{item.label}</span>
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>{item.value}</span>
            </div>
          ))}
        </div>
      )}

      {data.sources && data.sources.length > 0 && (
        <div className="company-sources-note">자료 출처: {data.sources.join(" · ")}</div>
      )}
    </section>
  );
});
