"use client";
/* eslint-disable @next/next/no-img-element -- CEO portraits come from verified Wikimedia Commons URLs with onError monogram fallback. */

import { memo, useEffect, useState } from "react";
import { GlossaryText } from "@/components/GlossaryText";
import type { CompanyProfileData } from "@/lib/company-profile-helpers";
import { safeExternalUrl } from "@/lib/security";

export type CompanyProfileState = {
  ticker: string;
  loading: boolean;
  data: CompanyProfileData | null;
};

const INITIAL_VISIBLE_PRODUCTS = 4;

export function useCompanyProfile(ticker: string, name?: string): CompanyProfileState {
  const [state, setState] = useState<CompanyProfileState>({
    ticker: "",
    loading: true,
    data: null,
  });

  useEffect(() => {
    if (!ticker) return;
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

  return state.ticker === ticker ? state : { ticker, loading: true, data: null };
}

function getInitials(ceoName: string | null | undefined, companyName: string): string {
  const raw = (ceoName ?? "").trim();
  if (!raw) return companyName.trim().slice(0, 1) || "C";
  if (/^[A-Za-z.\-\s']+$/.test(raw)) {
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
    }
    return raw.slice(0, 2).toUpperCase();
  }
  return raw.slice(0, 1);
}

function CeoAvatarInner({
  src,
  alt,
  initials,
}: {
  src?: string;
  alt: string;
  initials: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="ceo-avatar" aria-label={alt}>
      {src && !imgFailed ? (
        <img
          src={src}
          alt={alt}
          className="ceo-avatar-img"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </div>
  );
}

export const CompanyProfileCard = memo(function CompanyProfileCard({
  ticker,
  name,
  prefetched,
}: {
  ticker: string;
  name?: string;
  prefetched?: CompanyProfileState;
}) {
  const internalState = useCompanyProfile(prefetched ? "" : ticker, name);
  const state = prefetched ?? internalState;
  const [expandedForTicker, setExpandedForTicker] = useState<string | null>(null);

  if (state.loading) {
    return (
      <section className="card intel-card" aria-label="기업 개요 불러오는 중">
        <div className="eyebrow" style={{ marginBottom: 10 }}>
          COMPANY OVERVIEW
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
          <div className="skeleton" style={{ width: 54, height: 54, borderRadius: "50%" }} />
          <div style={{ flex: 1, display: "grid", gap: 8 }}>
            <div className="skeleton" style={{ height: 18, width: "36%" }} />
            <div className="skeleton" style={{ height: 16, width: "86%" }} />
          </div>
        </div>
        <div className="skeleton" style={{ height: 76, borderRadius: 14, marginBottom: 16 }} />
        <div className="company-product-grid">
          <div className="skeleton" style={{ height: 74, borderRadius: 14 }} />
          <div className="skeleton" style={{ height: 74, borderRadius: 14 }} />
        </div>
      </section>
    );
  }

  const data = state.data;
  if (!data) {
    return (
      <section className="card intel-card intel-card--compact" aria-label="기업 개요">
        <div className="eyebrow" style={{ marginBottom: 6 }}>
          COMPANY OVERVIEW
        </div>
        <div className="muted" style={{ fontSize: 13.5 }}>
          기업 개요 정보를 일시적으로 불러오지 못했어요. 밸류체인 정보는 아래에서 계속 확인할 수 있습니다.
        </div>
      </section>
    );
  }

  const websiteUrl = safeExternalUrl(data.website);
  const ceoImageUrl = safeExternalUrl(data.ceoImageUrl);
  const initials = getInitials(data.ceo, data.name);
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
    data.ceo ? { label: "대표이사", value: data.ceo } : null,
    data.employees ? { label: "임직원 수", value: `${data.employees.toLocaleString("ko-KR")}명` } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  return (
    <section className="card intel-card" aria-labelledby="company-profile-title">
      <div className="intel-card-head">
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}>
            COMPANY &amp; LEADERSHIP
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

      {/* CEO 프로필 + 쉬운 1~2줄 기업 소개 */}
      <div className="ceo-card" aria-label="이 회사를 이끄는 사람">
        <CeoAvatarInner
          key={`${ticker}:${ceoImageUrl ?? ""}`}
          src={ceoImageUrl}
          alt={data.ceo ? `${data.ceo} 대표이사` : `${data.name} 대표`}
          initials={initials}
        />
        <div className="ceo-card-copy">
          <div className="ceo-card-header">
            <span className="ceo-card-name">{data.ceo || `${data.name} 경영진`}</span>
            <span className="ceo-card-role">{data.ceo ? "이 회사를 이끄는 CEO" : "기업 대표 정보"}</span>
          </div>
          <p className="ceo-card-oneliner">
            <GlossaryText text={data.oneLiner} />
          </p>
        </div>
      </div>

      <div className="company-revenue-box">
        <div className="company-sub-label" style={{ marginBottom: 6 }}>
          어떻게 돈을 버나요?
        </div>
        <div style={{ fontSize: 13.5, lineHeight: 1.65, color: "var(--ink)" }}>
          <GlossaryText text={data.revenueModel} />
        </div>
      </div>

      {productDetails.length > 0 ? (
        <div style={{ marginBottom: data.businessSegments.length > 0 || metaItems.length > 0 ? 18 : 0 }}>
          <div className="company-product-header">
            <div className="company-sub-label">대표 제품 · 브랜드 · IP</div>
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
          <div style={{ marginBottom: data.businessSegments.length > 0 || metaItems.length > 0 ? 16 : 0 }}>
            <div className="company-sub-label" style={{ marginBottom: 8 }}>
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
        <div style={{ marginBottom: metaItems.length > 0 ? 16 : 0 }}>
          <div className="company-sub-label" style={{ marginBottom: 8 }}>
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
            <div key={item.label} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ fontSize: 11.5, color: "var(--muted)" }}>{item.label}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{item.value}</span>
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
