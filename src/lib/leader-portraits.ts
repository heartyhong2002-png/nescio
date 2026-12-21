/**
 * 8대국 현직 정상·지도자 표시 정보. 초상은 Wikimedia Commons 공개 이미지(`img-src https:` CSP 허용)를 사용하며,
 * 로드에 실패하면 UI에서 모노그램으로 대체한다. 기준 시점: 2026-12 (Wikipedia 현직 정보 확인).
 */
import type { CountryKey } from "@/lib/geopolitics-types";

export interface CountryLeader {
  nameKo: string;
  nameEn: string;
  roleKo: string;
  imageUrl: string;
}

const thumb = (path: string) => `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}`;

export const COUNTRY_LEADERS: Record<CountryKey, CountryLeader> = {
  US: {
    nameKo: "도널드 트럼프",
    nameEn: "Donald Trump",
    roleKo: "미국 대통령",
    imageUrl: thumb(
      "1/16/Official_Presidential_Portrait_of_President_Donald_J._Trump_%282025%29.jpg/330px-Official_Presidential_Portrait_of_President_Donald_J._Trump_%282025%29.jpg",
    ),
  },
  CN: {
    nameKo: "시진핑",
    nameEn: "Xi Jinping",
    roleKo: "중국 국가주석",
    imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Xi_Jinping_portrait_2019_(cropped_2).jpg?width=330",
  },
  JP: {
    nameKo: "다카이치 사나에",
    nameEn: "Sanae Takaichi",
    roleKo: "일본 총리",
    imageUrl: thumb(
      "a/ae/Official_portrait_of_Sanae_Takaichi%2C_Prime_Minister_of_Japan_%28HD%29.jpg/330px-Official_portrait_of_Sanae_Takaichi%2C_Prime_Minister_of_Japan_%28HD%29.jpg",
    ),
  },
  EU: {
    nameKo: "우르줄라 폰데어라이엔",
    nameEn: "Ursula von der Leyen",
    roleKo: "유럽연합 집행위원장",
    imageUrl: thumb("e/e0/Ursula_von_der_Leyen_2024.jpg/330px-Ursula_von_der_Leyen_2024.jpg"),
  },
  UK: {
    nameKo: "앤디 버넘",
    nameEn: "Andy Burnham",
    roleKo: "영국 총리",
    imageUrl: thumb(
      "6/67/Prime_Minister_Andy_Burnham_portrait_%28cropped%29.jpg/330px-Prime_Minister_Andy_Burnham_portrait_%28cropped%29.jpg",
    ),
  },
  IN: {
    nameKo: "나렌드라 모디",
    nameEn: "Narendra Modi",
    roleKo: "인도 총리",
    imageUrl: thumb(
      "5/5f/The_official_portrait_of_Shri_Narendra_Modi%2C_the_Prime_Minister_of_the_Republic_of_India.jpg/330px-The_official_portrait_of_Shri_Narendra_Modi%2C_the_Prime_Minister_of_the_Republic_of_India.jpg",
    ),
  },
  RU: {
    nameKo: "블라디미르 푸틴",
    nameEn: "Vladimir Putin",
    roleKo: "러시아 대통령",
    imageUrl: thumb(
      "1/1c/Vladimir_Putin_%282026_02_23%29_%28cropped%29.jpg/330px-Vladimir_Putin_%282026_02_23%29_%28cropped%29.jpg",
    ),
  },
  KR: {
    nameKo: "이재명",
    nameEn: "Lee Jae Myung",
    roleKo: "대한민국 대통령",
    imageUrl: thumb("5/59/President_Lee_Jae_Myung_20260306.jpg/330px-President_Lee_Jae_Myung_20260306.jpg"),
  },
  TW: {
    nameKo: "라이칭더",
    nameEn: "Lai Ching-te",
    roleKo: "대만 총통",
    imageUrl: thumb(
      "8/8d/Official_portrait_of_President_Lai_Ching-te_%28cropped%29.jpg/330px-Official_portrait_of_President_Lai_Ching-te_%28cropped%29.jpg",
    ),
  },
  ME: {
    nameKo: "OPEC+·주요 산유국",
    nameEn: "OPEC+ & Middle East",
    roleKo: "산유국 협의체·중동 주요국",
    imageUrl: "",
  },
  ASEAN: {
    nameKo: "아세안 정상회의",
    nameEn: "ASEAN Summit",
    roleKo: "동남아시아국가연합",
    imageUrl: "",
  },
  NA: {
    nameKo: "북미·USMCA",
    nameEn: "North America & USMCA",
    roleKo: "캐나다·멕시코·미국 무역권",
    imageUrl: "",
  },
  LATAM: {
    nameKo: "중남미 주요국",
    nameEn: "Latin America",
    roleKo: "브라질·아르헨티나·칠레 등",
    imageUrl: "",
  },
  AF: {
    nameKo: "아프리카연합(AU)",
    nameEn: "African Union",
    roleKo: "남아공·나이지리아·이집트 등",
    imageUrl: "",
  },
  OC: {
    nameKo: "오세아니아 주요국",
    nameEn: "Oceania",
    roleKo: "호주·뉴질랜드 정부",
    imageUrl: "",
  },
  CA: {
    nameKo: "중앙아시아 주요국",
    nameEn: "Central Asia",
    roleKo: "카자흐스탄·우즈베키스탄 등",
    imageUrl: "",
  },
};
