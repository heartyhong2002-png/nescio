/**
 * 원자재·거시 지표 아이콘. 외부 이미지 없이 인라인 SVG만 사용해 항상 선명하게 보이고 CSP/네트워크 영향을 받지 않는다.
 */

type IconKind = "oil" | "gold" | "copper" | "corn" | "wheat" | "bitcoin" | "rate" | "dollar" | "chip" | "vix" | "index";

const TICKER_KIND: Record<string, IconKind> = {
  "CL=F": "oil",
  "BZ=F": "oil",
  "GC=F": "gold",
  "HG=F": "copper",
  "ZC=F": "corn",
  "KE=F": "wheat",
  "BTC-USD": "bitcoin",
  "^TNX": "rate",
  "DX-Y.NYB": "dollar",
  "^SOX": "chip",
  "^VIX": "vix",
  "^NDX": "index",
};

const KIND_STYLE: Record<IconKind, { bg: string; fg: string; label: string }> = {
  oil: { bg: "rgba(251, 146, 60, 0.16)", fg: "#fb923c", label: "원유" },
  gold: { bg: "rgba(250, 204, 21, 0.16)", fg: "#facc15", label: "금" },
  copper: { bg: "rgba(234, 120, 74, 0.16)", fg: "#ea784a", label: "구리" },
  corn: { bg: "rgba(163, 230, 53, 0.14)", fg: "#a3e635", label: "옥수수" },
  wheat: { bg: "rgba(245, 197, 99, 0.16)", fg: "#f5c563", label: "밀" },
  bitcoin: { bg: "rgba(247, 147, 26, 0.16)", fg: "#f7931a", label: "비트코인" },
  rate: { bg: "rgba(139, 92, 246, 0.16)", fg: "#c4b5fd", label: "국채 금리" },
  dollar: { bg: "rgba(52, 211, 153, 0.14)", fg: "#34d399", label: "달러" },
  chip: { bg: "rgba(96, 165, 250, 0.16)", fg: "#60a5fa", label: "반도체" },
  vix: { bg: "rgba(244, 114, 182, 0.14)", fg: "#f472b6", label: "변동성" },
  index: { bg: "rgba(96, 165, 250, 0.16)", fg: "#60a5fa", label: "지수" },
};

function Glyph({ kind }: { kind: IconKind }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (kind) {
    case "oil":
      return (
        <g {...common}>
          <path d="M12 3.5c3 3.8 5.5 6.6 5.5 9.8a5.5 5.5 0 0 1-11 0C6.5 10.100 9 7.300 12 3.500Z" />
          <path d="M9.500 13.500a2.600 2.600 0 0 0 2.500 2.500" />
        </g>
      );
    case "gold":
      return (
        <g {...common}>
          <path d="M3.500 17.500 6 11.500h12l2.500 6Z" />
          <path d="M8 11.500 9.500 6.500h5L16 11.500" />
        </g>
      );
    case "copper":
      return (
        <g {...common}>
          <ellipse cx="12" cy="7" rx="7" ry="3" />
          <path d="M5 7v5c0 1.700 3.100 3 7 3s7-1.300 7-3V7" />
          <path d="M5 12v5c0 1.700 3.100 3 7 3s7-1.300 7-3v-5" />
        </g>
      );
    case "corn":
      return (
        <g {...common}>
          <path d="M12 3c3 2.500 4 6 3.500 9.500-.5 3-1.800 5-3.500 6.500-1.700-1.500-3-3.500-3.500-6.500C8 9 9 5.500 12 3Z" />
          <path d="M12 8v9M9.200 11.500h5.600M8.700 15h6.600" />
          <path d="M7 20c2-.3 3.700-1.100 5-2.500M17 20c-2-.3-3.700-1.100-5-2.500" />
        </g>
      );
    case "wheat":
      return (
        <g {...common}>
          <path d="M12 21V8" />
          <path d="M12 8c-2.500 0-3.500-1.800-3.500-3.500C10.500 4.500 12 5.800 12 8Z" />
          <path d="M12 8c2.500 0 3.500-1.800 3.500-3.500C13.500 4.500 12 5.800 12 8Z" />
          <path d="M12 13c-2.500 0-3.800-1.800-3.800-3.500 2.300 0 3.800 1.300 3.800 3.500Z" />
          <path d="M12 13c2.500 0 3.800-1.800 3.800-3.500-2.300 0-3.800 1.300-3.800 3.500Z" />
          <path d="M12 18c-2.500 0-3.800-1.800-3.800-3.500 2.300 0 3.800 1.300 3.800 3.500Z" />
          <path d="M12 18c2.500 0 3.800-1.800 3.800-3.500-2.300 0-3.800 1.300-3.800 3.500Z" />
        </g>
      );
    case "bitcoin":
      return (
        <g {...common}>
          <path d="M9 5.500v13M9 6h4.300a2.700 2.700 0 0 1 0 5.400H9M9 11.400h5a3 3 0 0 1 0 6H9" />
          <path d="M11 3.800V6M13.500 3.800V6M11 18v2.200M13.500 18v2.200" />
        </g>
      );
    case "rate":
      return (
        <g {...common}>
          <path d="M4 18 9.500 12l3.500 3.500L20 7" />
          <path d="M15 7h5v5" />
        </g>
      );
    case "dollar":
      return (
        <g {...common}>
          <path d="M12 3.500v17" />
          <path d="M16 7.500c-.8-1.300-2.200-2-4-2-2.300 0-3.800 1.100-3.800 2.800 0 4 8 2 8 6 0 1.800-1.600 3-4.200 3-1.900 0-3.500-.8-4.300-2.200" />
        </g>
      );
    case "chip":
      return (
        <g {...common}>
          <rect x="7" y="7" width="10" height="10" rx="2" />
          <rect x="10" y="10" width="4" height="4" rx="0.800" />
          <path d="M10 3.500V7M14 3.500V7M10 17v3.500M14 17v3.500M3.500 10H7M3.500 14H7M17 10h3.500M17 14h3.500" />
        </g>
      );
    case "vix":
      return (
        <g {...common}>
          <path d="M3 12h3.500l2-6 4 12 2.500-8 1.500 2H21" />
        </g>
      );
    default:
      return (
        <g {...common}>
          <path d="M5 20V10M12 20V4M19 20v-7" />
        </g>
      );
  }
}

export function getCommodityIconKind(ticker: string): IconKind {
  return TICKER_KIND[ticker] ?? "index";
}

export default function CommodityIcon({ ticker, size = 40 }: { ticker: string; size?: number }) {
  const kind = getCommodityIconKind(ticker);
  const style = KIND_STYLE[kind];
  return (
    <span
      className="commodity-icon"
      role="img"
      aria-label={`${style.label} 아이콘`}
      style={{ width: size, height: size, background: style.bg, color: style.fg }}
    >
      <svg width={Math.round(size * 0.55)} height={Math.round(size * 0.55)} viewBox="0 0 24 24" aria-hidden="true">
        <Glyph kind={kind} />
      </svg>
    </span>
  );
}
