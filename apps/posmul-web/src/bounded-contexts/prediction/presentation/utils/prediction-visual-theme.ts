/**
 * PosMul 예측 도메인 3D 오로라 글래스 비주얼 테마 v2 & 포스멀 프렌즈 큐레이터 매핑
 */

export const PREDICTION_AMBIENT_BG = "/images/prediction/v2/aurora-cosmos-hero.png";

export type PredictionBackdropThemeKey =
  | "economy"
  | "crypto_tech"
  | "entertainment"
  | "consume"
  | "politics"
  | "sports";

export interface PredictionBackdropTheme {
  readonly themeKey: PredictionBackdropThemeKey;
  readonly backdropSrc: string;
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
  PredictionBackdropTheme
> = {
  economy: {
    themeKey: "economy",
    backdropSrc: "/images/prediction/v2/illust-economy-3d.png",
    cardSurfaceClass: "from-[#111b36]/95 via-[#0f172c]/90 to-[#0c1222]/95",
    cardBorderClass:
      "border-sky-400/20 hover:border-sky-300/55 hover:shadow-[0_12px_34px_rgba(56,189,248,0.18)]",
    cardAuraClass: "from-sky-400/28 via-amber-400/10 to-transparent",
    topEdgeLineClass: "via-sky-300/75",
    badgeGlowClass: "text-sky-200 border-sky-400/40 bg-sky-500/18",
    accentHex: "#38bdf8",
    friendName: "웨이비",
    friendBadgeLabel: "웨이비 경제픽",
    friendAvatarSrc: "/images/characters/sprites/wavy/expr-1.png",
  },
  crypto_tech: {
    themeKey: "crypto_tech",
    backdropSrc: "/images/prediction/v2/illust-crypto-tech-3d.png",
    cardSurfaceClass: "from-[#17163a]/95 via-[#12152e]/90 to-[#0d1122]/95",
    cardBorderClass:
      "border-indigo-400/22 hover:border-cyan-300/55 hover:shadow-[0_12px_34px_rgba(129,140,248,0.2)]",
    cardAuraClass: "from-cyan-400/28 via-violet-500/14 to-transparent",
    topEdgeLineClass: "via-cyan-300/80",
    badgeGlowClass: "text-cyan-200 border-cyan-400/40 bg-cyan-500/18",
    accentHex: "#22d3ee",
    friendName: "프레디",
    friendBadgeLabel: "프레디 테크픽",
    friendAvatarSrc: "/images/characters/sprites/ollie/expr-1.png",
  },
  entertainment: {
    themeKey: "entertainment",
    backdropSrc: "/images/prediction/v2/illust-entertainment-3d.png",
    cardSurfaceClass: "from-[#211538]/95 via-[#17122b]/90 to-[#100e20]/95",
    cardBorderClass:
      "border-fuchsia-400/22 hover:border-pink-300/55 hover:shadow-[0_12px_34px_rgba(232,121,249,0.2)]",
    cardAuraClass: "from-fuchsia-400/28 via-amber-400/12 to-transparent",
    topEdgeLineClass: "via-fuchsia-300/75",
    badgeGlowClass: "text-fuchsia-200 border-fuchsia-400/40 bg-fuchsia-500/18",
    accentHex: "#e879f9",
    friendName: "루미",
    friendBadgeLabel: "루미 엔터픽",
    friendAvatarSrc: "/images/characters/sprites/roomie/expr-1.png",
  },
  consume: {
    themeKey: "consume",
    backdropSrc: "/images/prediction/v2/illust-consume-3d.png",
    cardSurfaceClass: "from-[#23182e]/95 via-[#181426]/90 to-[#11101d]/95",
    cardBorderClass:
      "border-amber-400/22 hover:border-rose-300/55 hover:shadow-[0_12px_34px_rgba(251,146,60,0.2)]",
    cardAuraClass: "from-amber-400/28 via-rose-400/12 to-transparent",
    topEdgeLineClass: "via-amber-300/75",
    badgeGlowClass: "text-amber-200 border-amber-400/40 bg-amber-500/18",
    accentHex: "#fb923c",
    friendName: "모아",
    friendBadgeLabel: "모아 트렌드픽",
    friendAvatarSrc: "/images/characters/sprites/moa/expr-3.png",
  },
  politics: {
    themeKey: "politics",
    backdropSrc: "/images/prediction/v2/illust-politics-agora-3d.png",
    cardSurfaceClass: "from-[#141c33]/95 via-[#11182b]/90 to-[#0d1220]/95",
    cardBorderClass:
      "border-blue-300/22 hover:border-sky-300/55 hover:shadow-[0_12px_34px_rgba(147,197,253,0.18)]",
    cardAuraClass: "from-sky-300/24 via-indigo-400/12 to-transparent",
    topEdgeLineClass: "via-blue-200/75",
    badgeGlowClass: "text-blue-200 border-blue-300/40 bg-blue-400/18",
    accentHex: "#93c5fd",
    friendName: "아고",
    friendBadgeLabel: "아고 공론픽",
    friendAvatarSrc: "/images/characters/sprites/ago/expr-1.png",
  },
  sports: {
    themeKey: "sports",
    backdropSrc: "/images/prediction/v2/illust-sports-3d.png",
    cardSurfaceClass: "from-[#0f232c]/95 via-[#0e1b26]/90 to-[#0b141e]/95",
    cardBorderClass:
      "border-emerald-400/22 hover:border-emerald-300/55 hover:shadow-[0_12px_34px_rgba(16,185,129,0.2)]",
    cardAuraClass: "from-emerald-400/28 via-cyan-400/12 to-transparent",
    topEdgeLineClass: "via-emerald-300/75",
    badgeGlowClass: "text-emerald-200 border-emerald-400/40 bg-emerald-500/18",
    accentHex: "#34d399",
    friendName: "챔피",
    friendBadgeLabel: "챔피 매치픽",
    friendAvatarSrc: "/images/characters/sprites/beomi/expr-1.png",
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
    sub.includes("crypto") ||
    sub.includes("ai") ||
    sub.includes("tech") ||
    /비트코인|BTC|이더리움|ETH|AI|엔비디아|NVIDIA|반도체|HBM|오픈AI|제미나이|테슬라/.test(
      title
    )
  ) {
    return BACKDROP_THEME_MAP.crypto_tech;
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
    /코스피|나스닥|삼성전자|하이닉스|금리|환율|GDP|실적|금통위|한국은행/.test(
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
