import type { Currency, Market } from "./types";

export interface ValueChainNode {
  ticker: string;
  name: string;
  market: Market;
  relationLabel: string;
  close?: number | null;
  changeRate?: number | null;
  currency?: Currency;
}

export interface StockValueChainResponse {
  ticker: string;
  themeLabel: string | null;
  related: ValueChainNode[];
}

type ChainCluster = {
  themeLabel: string;
  anchor: Omit<ValueChainNode, "relationLabel" | "close" | "changeRate" | "currency"> & {
    anchorRelationLabel: string;
  };
  nodes: Array<Omit<ValueChainNode, "close" | "changeRate" | "currency">>;
};

export const VALUE_CHAIN_MAP: ChainCluster[] = [
  {
    themeLabel: "글로벌 AI 반도체 공급망",
    anchor: { ticker: "NVDA", name: "엔비디아 (NVIDIA)", market: "NASDAQ", anchorRelationLabel: "핵심 AI 가속기 고객사" },
    nodes: [
      { ticker: "2330.TW", name: "TSMC (대만반도체)", market: "TWSE", relationLabel: "파운드리 핵심 파트너" },
      { ticker: "ASML.AS", name: "ASML 홀딩 (ASML)", market: "AMS", relationLabel: "EUV 노광장비 독점 공급" },
      { ticker: "000660", name: "SK하이닉스", market: "KOSPI", relationLabel: "HBM 메모리 핵심 공급" },
      { ticker: "005930", name: "삼성전자", market: "KOSPI", relationLabel: "HBM·파운드리 협력/경쟁" },
      { ticker: "8035.T", name: "도쿄일렉트론", market: "TSE", relationLabel: "전공정 반도체 장비 공급" },
      { ticker: "6857.T", name: "어드반테스트", market: "TSE", relationLabel: "AI 칩 테스트 장비 공급" },
      { ticker: "AMD", name: "AMD", market: "NASDAQ", relationLabel: "글로벌 GPU 경쟁사" },
      { ticker: "AVGO", name: "브로드컴 (Broadcom)", market: "NASDAQ", relationLabel: "커스텀 AI칩·네트워킹" },
    ],
  },
  {
    themeLabel: "글로벌 모바일·빅테크 생태계",
    anchor: { ticker: "AAPL", name: "애플 (Apple)", market: "NASDAQ", anchorRelationLabel: "글로벌 완제품 세트 고객사" },
    nodes: [
      { ticker: "2317.TW", name: "폭스콘 (홍하이정밀)", market: "TWSE", relationLabel: "아이폰 최대 조립 파트너" },
      { ticker: "005930", name: "삼성전자", market: "KOSPI", relationLabel: "OLED 패널·모바일 경쟁" },
      { ticker: "6758.T", name: "소니 (Sony)", market: "TSE", relationLabel: "카메라 이미지센서 공급" },
      { ticker: "0981.HK", name: "SMIC (중신국제)", market: "HKEX", relationLabel: "중화권 파운드리 밸류체인" },
      { ticker: "2330.TW", name: "TSMC (대만반도체)", market: "TWSE", relationLabel: "A/M 시리즈 칩 단독 생산" },
    ],
  },
  {
    themeLabel: "글로벌 전기차·배터리 밸류체인",
    anchor: { ticker: "TSLA", name: "테슬라 (Tesla)", market: "NASDAQ", anchorRelationLabel: "글로벌 전기차 선도 기업" },
    nodes: [
      { ticker: "300750.SZ", name: "CATL (닝더스다이)", market: "SZSE", relationLabel: "글로벌 1위 LFP 배터리 공급" },
      { ticker: "373220", name: "LG에너지솔루션", market: "KOSPI", relationLabel: "원통형 배터리 핵심 파트너" },
      { ticker: "002594.SZ", name: "BYD (비야디)", market: "SZSE", relationLabel: "글로벌 전기차 최대 경쟁사" },
      { ticker: "005380", name: "현대차", market: "KOSPI", relationLabel: "글로벌 전기차 경쟁사" },
      { ticker: "7203.T", name: "도요타자동차", market: "TSE", relationLabel: "글로벌 완성차·하이브리드 경쟁" },
      { ticker: "VIC.VN", name: "빈그룹 (Vingroup)", market: "HOSE", relationLabel: "아세안 전기차(빈패스트) 모기업" },
    ],
  },
  {
    themeLabel: "글로벌 이커머스·인터넷 플랫폼",
    anchor: { ticker: "AMZN", name: "아마존 (Amazon)", market: "NASDAQ", anchorRelationLabel: "북미 최대 클라우드·커머스" },
    nodes: [
      { ticker: "9988.HK", name: "알리바바 (Alibaba)", market: "HKEX", relationLabel: "중국 이커머스·클라우드 경쟁" },
      { ticker: "0700.HK", name: "텐센트 (Tencent)", market: "HKEX", relationLabel: "아시아 플랫폼·클라우드 생태계" },
      { ticker: "035420", name: "네이버 (NAVER)", market: "KOSPI", relationLabel: "국내 커머스·클라우드 플랫폼" },
    ],
  },
  {
    themeLabel: "글로벌·아세안 대형 금융 밸류체인",
    anchor: { ticker: "JPM", name: "JP모건 (JPMorgan)", market: "NYSE", anchorRelationLabel: "글로벌 투자은행 벤치마크" },
    nodes: [
      { ticker: "D05.SI", name: "DBS그룹", market: "SGX", relationLabel: "아세안 최대 상업은행" },
      { ticker: "BBCA.JK", name: "센트럴아시아은행 (BCA)", market: "IDX", relationLabel: "인도네시아 대표 민영은행" },
      { ticker: "1155.KL", name: "메이뱅크 (Maybank)", market: "BURSA", relationLabel: "말레이시아 최대 금융그룹" },
      { ticker: "8306.T", name: "미쓰비시UFJ (MUFG)", market: "TSE", relationLabel: "일본 1위 메가뱅크" },
      { ticker: "HSBA.L", name: "HSBC 홀딩스", market: "LSE", relationLabel: "유럽·아시아 글로벌 은행" },
    ],
  },
  {
    themeLabel: "유럽 명품·글로벌 소비재 밸류체인",
    anchor: { ticker: "MC.PA", name: "LVMH (루이비통)", market: "PAR", anchorRelationLabel: "글로벌 명품 1위 그룹" },
    nodes: [
      { ticker: "RMS.PA", name: "에르메스 (Hermès)", market: "PAR", relationLabel: "하이엔드 럭셔리 경쟁사" },
      { ticker: "OR.PA", name: "로레알 (L'Oréal)", market: "PAR", relationLabel: "글로벌 뷰티·코스메틱 1위" },
      { ticker: "NESN.SW", name: "네슬레 (Nestlé)", market: "SIX", relationLabel: "유럽 최대 글로벌 필수소비재" },
      { ticker: "ULVR.L", name: "유니레버 (Unilever)", market: "LSE", relationLabel: "글로벌 생활·소비재 경쟁사" },
    ],
  },
  {
    themeLabel: "글로벌 바이오·헬스케어 밸류체인",
    anchor: { ticker: "AZN.L", name: "아스트라제네카", market: "LSE", anchorRelationLabel: "유럽 대표 글로벌 제약사" },
    nodes: [
      { ticker: "NOVN.SW", name: "노바티스 (Novartis)", market: "SIX", relationLabel: "스위스 글로벌 제약 경쟁사" },
      { ticker: "ROG.SW", name: "로슈 (Roche)", market: "SIX", relationLabel: "항암·진단 글로벌 선도" },
      { ticker: "LLY", name: "일라이릴리 (Eli Lilly)", market: "NYSE", relationLabel: "비만·당뇨 신약 글로벌 선도" },
      { ticker: "207940", name: "삼성바이오로직스", market: "KOSPI", relationLabel: "글로벌 바이오 CDMO 파트너" },
    ],
  },
  {
    themeLabel: "글로벌 엔터프라이즈 소프트웨어·클라우드",
    anchor: { ticker: "SAP.DE", name: "SAP (에스에이피)", market: "XETRA", anchorRelationLabel: "유럽 1위 기업용 ERP·클라우드" },
    nodes: [
      { ticker: "MSFT", name: "마이크로소프트", market: "NASDAQ", relationLabel: "글로벌 클라우드·기업 SW" },
      { ticker: "CRM", name: "세일즈포스", market: "NYSE", relationLabel: "글로벌 CRM SaaS 경쟁사" },
      { ticker: "SIE.DE", name: "지멘스 (Siemens)", market: "XETRA", relationLabel: "독일 산업 자동화·디지털 트윈" },
      { ticker: "ADYEN.AS", name: "아디엔 (Adyen)", market: "AMS", relationLabel: "유럽 핀테크·글로벌 결제 인프라" },
    ],
  },
];

const CACHE_TTL_MS = 5 * 60 * 1000; // 5분 캐시
const PRICE_TIMEOUT_MS = 5_000;
const cache = new Map<string, { data: StockValueChainResponse; expiresAt: number }>();

/**
 * 티커가 앵커인 클러스터를 우선 찾고, 없으면 노드로 속한 클러스터에서 역방향 밸류체인 목록을 구성한다.
 */
export function getValueChainNodes(
  rawTicker: string,
  limit = 6,
): { ticker: string; themeLabel: string | null; nodes: ValueChainNode[] } {
  const ticker = rawTicker.trim().toUpperCase();
  if (!ticker) return { ticker: "", themeLabel: null, nodes: [] };

  const anchorCluster = VALUE_CHAIN_MAP.find((c) => c.anchor.ticker === ticker);
  if (anchorCluster) {
    return {
      ticker,
      themeLabel: anchorCluster.themeLabel,
      nodes: anchorCluster.nodes.slice(0, limit).map((n) => ({ ...n })),
    };
  }

  for (const cluster of VALUE_CHAIN_MAP) {
    const matched = cluster.nodes.find((n) => n.ticker === ticker);
    if (matched) {
      const reversed: ValueChainNode[] = [
        {
          ticker: cluster.anchor.ticker,
          name: cluster.anchor.name,
          market: cluster.anchor.market,
          relationLabel: cluster.anchor.anchorRelationLabel,
        },
        ...cluster.nodes.filter((n) => n.ticker !== ticker),
      ];
      return {
        ticker,
        themeLabel: cluster.themeLabel,
        nodes: reversed.slice(0, limit).map((n) => ({ ...n })),
      };
    }
  }

  return { ticker, themeLabel: null, nodes: [] };
}

function withTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), PRICE_TIMEOUT_MS);
  });
  return Promise.race([promise.catch(() => fallback), timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * 글로벌 밸류체인 연관 종목 최대 6개의 실시간 시세·등락률·통화를 병렬 수집한다.
 * 개별 노드 시세 실패 시 해당 노드만 null로 유지하고 전체 API는 정상 반환한다.
 */
export async function fetchStockValueChain(rawTicker: string): Promise<StockValueChainResponse> {
  const { ticker, themeLabel, nodes } = getValueChainNodes(rawTicker, 6);
  if (!ticker || nodes.length === 0) {
    return { ticker, themeLabel: null, related: [] };
  }

  const now = Date.now();
  const hit = cache.get(ticker);
  if (hit && hit.expiresAt > now) {
    return hit.data;
  }

  const [{ getPriceForTicker }, { fetchNaverStockPrice }, { fetchOverseasPriceSummary, isOverseasTicker, inferCurrencyFromTicker }] =
    await Promise.all([import("./krx"), import("./naver-stock"), import("./overseas-stocks")]);

  const enriched = await Promise.all(
    nodes.map(async (node): Promise<ValueChainNode> => {
      if (isOverseasTicker(node.ticker)) {
        const price = await withTimeout(fetchOverseasPriceSummary(node.ticker), null);
        return {
          ...node,
          close: price?.close ?? null,
          changeRate: price?.changeRate ?? null,
          currency: price?.currency ?? inferCurrencyFromTicker(node.ticker),
        };
      }
      const [naver, krx] = await Promise.all([
        withTimeout(fetchNaverStockPrice(node.ticker), null),
        withTimeout(getPriceForTicker(node.ticker), null),
      ]);
      return {
        ...node,
        close: naver?.price ?? krx?.close ?? null,
        changeRate: naver?.changeRate ?? krx?.changeRate ?? null,
        currency: "KRW",
      };
    }),
  );

  const result: StockValueChainResponse = {
    ticker,
    themeLabel,
    related: enriched,
  };
  cache.set(ticker, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
  return result;
}
