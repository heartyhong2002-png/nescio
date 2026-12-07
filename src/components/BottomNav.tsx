"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLastViewedStock } from "@/lib/last-stock";
import { useWatchlist } from "@/lib/storage";

const DEFAULT_ITEMS = [
  { href: "/", label: "브리핑", icon: "🏠" },
  { href: "/stock", label: "종목", icon: "📈" },
  { href: "/compare", label: "비교", icon: "⚖️" },
  { href: "/watchlist/add", label: "관심", icon: "★" },
  { href: "/my", label: "마이", icon: "👤" },
] as const;

const INTELLIGENCE_ITEMS = [
  { href: "/", label: "브리핑", icon: "grid" },
  { href: "/stock", label: "종목", icon: "chart" },
  { href: "/compare", label: "비교", icon: "compare" },
  { href: "/ipo", label: "공모주", icon: "calendar" },
  { href: "/exchange-rates", label: "글로벌", icon: "globe" },
  { href: "/geopolitics", label: "정세", icon: "landmark" },
  { href: "/my", label: "마이", icon: "user" },
] as const;

function NavIcon({ name }: { name: (typeof INTELLIGENCE_ITEMS)[number]["icon"] }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    chart: <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />,
    compare: <><path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3" /><path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" /><path d="M12 20V4" /></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" /></>,
    landmark: <><path d="M3 21h18" /><path d="M4 10h16" /><path d="M6 10v8M10 10v8M14 10v8M18 10v8" /><path d="M12 3 3 8h18l-9-5Z" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" /></>,
  };

  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

export default function BottomNav({ variant = "default" }: { variant?: "default" | "intelligence" }) {
  const pathname = usePathname();
  const { watchlist } = useWatchlist();
  const lastStock = useLastViewedStock();
  const targetStock = lastStock ?? watchlist[0] ?? { ticker: "005930", name: "삼성전자" };
  const stockHref = `/stock/${encodeURIComponent(targetStock.ticker)}?name=${encodeURIComponent(targetStock.name)}`;

  if (variant === "intelligence") {
    return (
      <nav className="bottom-nav intelligence-bottom-nav" aria-label="하단 메뉴">
        <div className="bottom-nav-inner">
          {INTELLIGENCE_ITEMS.map((item) => {
            const href = item.href === "/stock" ? stockHref : item.href;
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={href}
                className={`bottom-nav-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <span className="bottom-nav-icon">
                  <NavIcon name={item.icon} />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <nav className="bottom-nav" aria-label="하단 메뉴">
      <div className="bottom-nav-inner">
        {DEFAULT_ITEMS.map((item) => {
          const href = item.href === "/stock" ? stockHref : item.href;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={href}
              className={`bottom-nav-item ${active ? "active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <span className="bottom-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
