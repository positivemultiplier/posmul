/**
 * PosMul 예측 도메인 현실적 시네마틱 에디토리얼 백드롭 테마 & SVG 곡선 헬퍼
 * - 3D CGI 대신 현실적 보도/야경 보케 사진을 아주 연하게 배경에 깔아 품격과 가독성을 동시에 유지합니다.
 * - 게임별 AI 맞춤 생성 이미지(customBackdropUrl)가 있으면 최우선 적용하고,
 *   없거나 권리신고(Takedown) 교체 시 안전한 카테고리 기본 실사로 즉시 폴백합니다.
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
  readonly isCustomBackdrop: boolean;
  readonly cardSurfaceClass: string;
  readonly cardBorderClass: string;
  readonly cardAuraClass: string;
  readonly topEdgeLineClass: string;
  readonly badgeGlowClass: string;
  readonly accentHex: string;
  readonly friendName: string;
  readonly friendBadgeLabel: string;
  readonly friendAvatarSrc: string;
}

const BACKDROP_THEME_MAP: Record<
  PredictionBackdropThemeKey,
  Omit<PredictionBackdropTheme, "isCustomBackdrop">
> = {
  economy: {
    themeKey: "economy",
    backdropSrc: "/images/prediction/backdrop-economy.png",
    cardSurfaceClass: "from-[#101522]/94 via-[#0e131f]/92 to-[#0b0f19]/96",
    cardBorderClass:
      "border-white/[0.09] hover:border-sky-400/45 hover:shadow-[0_10px_28px_rgba(14,165,233,0.14)]",
    cardAuraClass: "from-sky-500/14 via-amber-500/5 to-transparent",
    topEdgeLineClass: "via-sky-300/45",
    badgeGlowClass: "text-sky-200 border-sky-400/35 bg-sky-500/12",
    accentHex: "#38bdf8",
    friendName: "웨이비",
    friendBadgeLabel: "웨이비 경제중계",
    friendAvatarSrc: "/images/characters/sprites/wavy/expr-1.png",
  },
  entertainment: {
    themeKey: "entertainment",
    backdropSrc: "/images/prediction/backdrop-entertainment.png",
    cardSurfaceClass: "from-[#151223]/94 via-[#11101d]/92 to-[#0c0d18]/96",
    cardBorderClass:
      "border-white/[0.09] hover:border-purple-400/45 hover:shadow-[0_10px_28px_rgba(168,85,247,0.14)]",
    cardAuraClass: "from-purple-500/14 via-amber-500/5 to-transparent",
    topEdgeLineClass: "via-purple-300/45",
    badgeGlowClass: "text-purple-200 border-purple-400/35 bg-purple-500/12",
    accentHex: "#a855f7",
    friendName: "루미",
    friendBadgeLabel: "루미 엔터중계",
    friendAvatarSrc: "/images/characters/sprites/roomie/expr-1.png",
  },
  consume: {
    themeKey: "consume",
    backdropSrc: "/images/prediction/backdrop-consume.png",
    cardSurfaceClass: "from-[#161420]/94 via-[#12121d]/92 to-[#0d0e17]/96",
    cardBorderClass:
      "border-white/[0.09] hover:border-amber-400/45 hover:shadow-[0_10px_28px_rgba(245,158,11,0.14)]",
    cardAuraClass: "from-amber-500/14 via-rose-500/5 to-transparent",
    topEdgeLineClass: "via-amber-300/45",
    badgeGlowClass: "text-amber-200 border-amber-400/35 bg-amber-500/12",
    accentHex: "#f59e0b",
    friendName: "모아",
    friendBadgeLabel: "모아 트렌드중계",
    friendAvatarSrc: "/images/characters/sprites/moa/expr-3.png",
  },
  politics: {
    themeKey: "politics",
    backdropSrc: "/images/prediction/backdrop-politics.png",
    cardSurfaceClass: "from-[#111624]/94 via-[#0f1420]/92 to-[#0b0f18]/96",
    cardBorderClass:
      "border-white/[0.09] hover:border-slate-300/40 hover:shadow-[0_10px_28px_rgba(148,163,184,0.12)]",
    cardAuraClass: "from-slate-300/12 via-sky-400/5 to-transparent",
    topEdgeLineClass: "via-slate-300/40",
    badgeGlowClass: "text-slate-200 border-slate-400/35 bg-slate-500/15",
    accentHex: "#94a3b8",
    friendName: "아고",
    friendBadgeLabel: "아고 공론중계",
    friendAvatarSrc: "/images/characters/sprites/ago/expr-1.png",
  },
  sports: {
    themeKey: "sports",
    backdropSrc: "/images/prediction/backdrop-sports.png",
    cardSurfaceClass: "from-[#0e1920]/94 via-[#0d161d]/92 to-[#0a1017]/96",
    cardBorderClass:
      "border-white/[0.09] hover:border-emerald-400/45 hover:shadow-[0_10px_28px_rgba(16,185,129,0.14)]",
    cardAuraClass: "from-emerald-500/14 via-sky-500/5 to-transparent",
    topEdgeLineClass: "via-emerald-300/45",
    badgeGlowClass: "text-emerald-200 border-emerald-400/35 bg-emerald-500/12",
    accentHex: "#10b981",
    friendName: "챔피",
    friendBadgeLabel: "챔피 매치중계",
    friendAvatarSrc: "/images/characters/sprites/beomi/expr-1.png",
  },
};

export function resolvePredictionBackdropTheme(input: {
  category?: string;
  subcategory?: string;
  title?: string;
  customBackdropUrl?: string | null;
}): PredictionBackdropTheme {
  const cat = (input.category || "").toUpperCase();
  const sub = (input.subcategory || "").toLowerCase();
  const title = (input.title || "").toUpperCase();

  let base = BACKDROP_THEME_MAP.consume;

  if (
    cat.includes("SPORT") ||
    sub.includes("soccer") ||
    sub.includes("baseball") ||
    sub.includes("esport") ||
    /EPL|KBO|LCK|K리그|손흥민|챔피언스|프리미어리그|야구|축구|농구|감독/.test(title)
  ) {
    base = BACKDROP_THEME_MAP.sports;
  } else if (
    cat.includes("ENTER") ||
    cat.includes("CULTURE") ||
    sub.includes("movie") ||
    sub.includes("ott") ||
    sub.includes("music") ||
    /박스오피스|넷플릭스|OTT|시청률|드라마|K-POP|음원|멜론|예능|영화/.test(title)
  ) {
    base = BACKDROP_THEME_MAP.entertainment;
  } else if (
    cat.includes("POLITIC") ||
    cat.includes("POLICY") ||
    cat.includes("USER_PROPOSED") ||
    sub.includes("legislation") ||
    /국회|법안|정책|본회의|예산|시민제안|조례|날씨/.test(title)
  ) {
    base = BACKDROP_THEME_MAP.politics;
  } else if (
    cat.includes("CONSUME") ||
    sub.includes("time") ||
    sub.includes("money") ||
    sub.includes("cloud") ||
    /스폰서|신제품|소비|브랜드|트렌드|크라우드|매출|가맹점/.test(title)
  ) {
    base = BACKDROP_THEME_MAP.consume;
  } else if (
    cat.includes("ECON") ||
    cat.includes("INVEST") ||
    /코스피|나스닥|비트코인|BTC|삼성전자|하이닉스|금리|환율|GDP|실적|금통위|한국은행|자산군|물가|수지/.test(
      title
    )
  ) {
    base = BACKDROP_THEME_MAP.economy;
  }

  const trimmedCustom =
    typeof input.customBackdropUrl === "string" ? input.customBackdropUrl.trim() : "";

  if (trimmedCustom) {
    return {
      ...base,
      backdropSrc: trimmedCustom,
      isCustomBackdrop: true,
    };
  }

  return {
    ...base,
    isCustomBackdrop: false,
  };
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
