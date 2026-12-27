/**
 * PosMul 예측 도메인 에디토리얼 다크 글래스 비주얼 테마 & 부드러운 SVG 곡선 헬퍼
 */

export const PREDICTION_AMBIENT_BG = "/images/prediction/bg-ambient-aurora.png";

export type PredictionBackdropThemeKey =
  | "economy"
  | "entertainment"
  | "consume"
  | "politics"
  | "sports";

export interface PredictionBackdropTheme {
  readonly themeKey: PredictionBackdropThemeKey;
  readonly backdropSrc: string;
  readonly cardAuraClass: string;
  readonly topEdgeLineClass: string;
  readonly badgeGlowClass: string;
  readonly accentHex: string;
}

const BACKDROP_THEME_MAP: Record<
  PredictionBackdropThemeKey,
  PredictionBackdropTheme
> = {
  economy: {
    themeKey: "economy",
    backdropSrc: "/images/prediction/backdrop-economy.png",
    cardAuraClass: "from-sky-500/18 via-cyan-500/6 to-transparent",
    topEdgeLineClass: "via-sky-400/50",
    badgeGlowClass: "text-sky-300 border-sky-400/35 bg-sky-500/12",
    accentHex: "#38bdf8",
  },
  entertainment: {
    themeKey: "entertainment",
    backdropSrc: "/images/prediction/backdrop-entertainment.png",
    cardAuraClass: "from-purple-500/20 via-amber-500/6 to-transparent",
    topEdgeLineClass: "via-purple-400/50",
    badgeGlowClass: "text-purple-300 border-purple-400/35 bg-purple-500/12",
    accentHex: "#a855f7",
  },
  consume: {
    themeKey: "consume",
    backdropSrc: "/images/prediction/backdrop-consume.png",
    cardAuraClass: "from-amber-500/18 via-rose-500/6 to-transparent",
    topEdgeLineClass: "via-amber-400/50",
    badgeGlowClass: "text-amber-300 border-amber-400/35 bg-amber-500/12",
    accentHex: "#f59e0b",
  },
  politics: {
    themeKey: "politics",
    backdropSrc: "/images/prediction/backdrop-politics.png",
    cardAuraClass: "from-slate-300/16 via-sky-400/6 to-transparent",
    topEdgeLineClass: "via-slate-300/45",
    badgeGlowClass: "text-slate-200 border-slate-400/35 bg-slate-500/15",
    accentHex: "#94a3b8",
  },
  sports: {
    themeKey: "sports",
    backdropSrc: "/images/prediction/backdrop-sports.png",
    cardAuraClass: "from-emerald-500/18 via-sky-500/6 to-transparent",
    topEdgeLineClass: "via-emerald-400/50",
    badgeGlowClass: "text-emerald-300 border-emerald-400/35 bg-emerald-500/12",
    accentHex: "#10b981",
  },
};

export function resolvePredictionBackdropTheme(input: {
  category?: string;
  subcategory?: string;
  title?: string;
}): PredictionBackdropTheme {
  const cat = (input.category || "").toUpperCase();
  const sub = (input.subcategory || "").toLowerCase();
  const title = (input.title || "").toUpperCase();

  if (
    cat.includes("SPORT") ||
    sub.includes("soccer") ||
    sub.includes("baseball") ||
    sub.includes("esport") ||
    /EPL|KBO|LCK|K리그|손흥민|챔피언스|프리미어리그|야구|축구|농구/.test(title)
  ) {
    return BACKDROP_THEME_MAP.sports;
  }

  if (
    cat.includes("ENTER") ||
    cat.includes("CULTURE") ||
    sub.includes("movie") ||
    sub.includes("ott") ||
    sub.includes("music") ||
    /박스오피스|넷플릭스|OTT|시청률|드라마|K-POP|음원|멜론|예능|영화/.test(title)
  ) {
    return BACKDROP_THEME_MAP.entertainment;
  }

  if (
    cat.includes("POLITIC") ||
    cat.includes("POLICY") ||
    cat.includes("USER_PROPOSED") ||
    sub.includes("legislation") ||
    /국회|법안|정책|본회의|예산|시민제안|조례/.test(title)
  ) {
    return BACKDROP_THEME_MAP.politics;
  }

  if (
    cat.includes("CONSUME") ||
    sub.includes("time") ||
    sub.includes("money") ||
    sub.includes("cloud") ||
    /스폰서|신제품|소비|브랜드|트렌드|크라우드|매출|가맹점/.test(title)
  ) {
    return BACKDROP_THEME_MAP.consume;
  }

  if (
    cat.includes("ECON") ||
    cat.includes("INVEST") ||
    /코스피|나스닥|비트코인|BTC|삼성전자|하이닉스|금리|환율|GDP|실적|금통위|한국은행/.test(
      title
    )
  ) {
    return BACKDROP_THEME_MAP.economy;
  }

  return BACKDROP_THEME_MAP.consume;
}

/**
 * 오버슈트 없는 수평 제어점 큐빅 베지어(C) 곡선과 바닥(baselineY)까지 닫힌 면적 경로를 생성합니다.
 */
export function buildSmoothSvgAreaAndPath(
  coords: ReadonlyArray<{ x: number; y: number }>,
  baselineY: number
): { linePath: string; areaPath: string } {
  if (coords.length === 0) {
    return { linePath: "", areaPath: "" };
  }

  if (coords.length === 1) {
    const pt = coords[0];
    const linePath = `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    const areaPath = `${linePath} L ${pt.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;
    return { linePath, areaPath };
  }

  const segments: string[] = [];
  for (let i = 0; i < coords.length; i++) {
    const cur = coords[i];
    if (i === 0) {
      segments.push(`M ${cur.x.toFixed(1)} ${cur.y.toFixed(1)}`);
      continue;
    }
    const prev = coords[i - 1];
    const midX = ((prev.x + cur.x) / 2).toFixed(1);
    segments.push(
      `C ${midX} ${prev.y.toFixed(1)}, ${midX} ${cur.y.toFixed(1)}, ${cur.x.toFixed(1)} ${cur.y.toFixed(1)}`
    );
  }

  const linePath = segments.join(" ");
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baselineY.toFixed(1)} L ${first.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

  return { linePath, areaPath };
}
