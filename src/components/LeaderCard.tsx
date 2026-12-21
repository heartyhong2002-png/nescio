"use client";
/* eslint-disable @next/next/no-img-element -- leader portraits come from a fixed Wikimedia Commons allowlist and use onError fallback. */

import { useState } from "react";
import { COUNTRY_LEADERS } from "@/lib/leader-portraits";
import { safeExternalUrl } from "@/lib/security";
import type { CountryKey } from "@/lib/geopolitics-types";

const REGION_BADGE_LABELS: Partial<Record<CountryKey, string>> = {
  ME: "OPEC+",
  ASEAN: "ASEAN",
  NA: "USMCA",
  LATAM: "LATAM",
  AF: "AU",
  OC: "ANZ",
  CA: "CA",
};

function LeaderAvatar({
  country,
  nameKo,
  imageUrl,
  size,
}: {
  country: CountryKey;
  nameKo: string;
  imageUrl: string | null;
  size: number;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(imageUrl) && !failed;
  const badgeLabel = REGION_BADGE_LABELS[country];
  return (
    <span className="leader-avatar" style={{ width: size, height: size }}>
      {showImage ? (
        <img
          src={imageUrl as string}
          alt={`${nameKo} 얼굴 사진`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : badgeLabel ? (
        <strong className="leader-avatar-badge" aria-hidden="true">
          {badgeLabel}
        </strong>
      ) : (
        <strong aria-hidden="true">{nameKo.slice(0, 1)}</strong>
      )}
    </span>
  );
}

export default function LeaderCard({ country }: { country: CountryKey }) {
  const leader = COUNTRY_LEADERS[country];
  if (!leader) return null;
  const imageUrl = safeExternalUrl(leader.imageUrl) ?? null;
  return (
    <section className="leader-card" aria-label={`${leader.roleKo} 정보`}>
      <LeaderAvatar key={country} country={country} nameKo={leader.nameKo} imageUrl={imageUrl} size={64} />
      <div className="leader-card-body">
        <span className="leader-card-role">{leader.roleKo}</span>
        <strong className="leader-card-name">{leader.nameKo}</strong>
        <span className="leader-card-en">{leader.nameEn}</span>
      </div>
    </section>
  );
}
