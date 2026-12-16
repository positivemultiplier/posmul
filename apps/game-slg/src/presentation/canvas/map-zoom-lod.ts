/**
 * 삼국지: 천하결전 4단계 맵 줌 LOD (확대 / 기본 / 축소[전략] / 천하지도[최대 축소])
 * - 모든 전환 구간에 smoothstep 보간을 적용해 요소가 갑자기 뚝 사라지지 않고 부드럽게 페이드 전환!
 */

export type MapZoomTier = "CLOSE" | "DEFAULT" | "STRATEGIC" | "WORLD_ATLAS";

export type AtlasFilterKey =
  | "PROVINCE_CAPITAL" // 주부
  | "COMMANDERY" // 군부
  | "COUNTY" // 현성
  | "PASS" // 관문
  | "FERRY" // 나루터
  | "PIER" // 부두
  | "BRIDGE" // 선교
  | "MOUNTAIN_PASS" // 산길
  | "STRATEGIC_HUB"; // 요충지

export const ATLAS_FILTER_OPTIONS: ReadonlyArray<{
  readonly key: AtlasFilterKey;
  readonly label: string;
  readonly icon: string;
  readonly colorHex: string;
}> = [
  { key: "PROVINCE_CAPITAL", label: "주부", icon: "🏯", colorHex: "#FACC15" },
  { key: "COMMANDERY", label: "군부", icon: "🏰", colorHex: "#FB923C" },
  { key: "COUNTY", label: "현성", icon: "🏛", colorHex: "#E2E8F0" },
  { key: "PASS", label: "관문", icon: "⛩", colorHex: "#F59E0B" },
  { key: "FERRY", label: "나루터", icon: "⛵", colorHex: "#38BDF8" },
  { key: "PIER", label: "부두", icon: "⚓", colorHex: "#2DD4BF" },
  { key: "BRIDGE", label: "선교", icon: "🌉", colorHex: "#A78BFA" },
  { key: "MOUNTAIN_PASS", label: "산길", icon: "⛰", colorHex: "#A8A29E" },
  { key: "STRATEGIC_HUB", label: "요충지", icon: "★", colorHex: "#F43F5E" },
];

export interface ZoomLodSpecRow {
  readonly tier: MapZoomTier;
  readonly label: string;
  readonly zoomRangeLabel: string;
  readonly presetZoom: number;
  readonly visibleSummary: string;
  readonly hiddenSummary: string;
}

export const MAP_ZOOM_TIER_SPECS: ReadonlyArray<ZoomLodSpecRow> = [
  {
    tier: "CLOSE",
    label: "확대(근접)",
    zoomRangeLabel: "1.25x ~ 2.10x",
    presetZoom: 1.48,
    visibleSummary: "영지 색 경계선+옅은 색채움 · 건물 디테일 · 부대 스프라이트 · 원형 세력 아이콘 이름표 · 이름표 위 상태 배지(집결 중/부지/주둔) · 도착 타이머 · 경로선 · 본성 세부 건물명(군왕전·연구소·병영·성벽)",
    hiddenSummary: "없음 (전체 전장 디테일 표시)",
  },
  {
    tier: "DEFAULT",
    label: "기본",
    zoomRangeLabel: "0.72x ~ 1.24x",
    presetZoom: 1.0,
    visibleSummary: "영지 색 경계선+옅은 내부 색채움 · 막사·성채 프롭 · 부대 스프라이트 & ×N · 원형 세력 아이콘 이름표 · 이름표 위 상태 배지 · 경로선",
    hiddenSummary: "본성 세부 건물명(군왕전·연구소 등) · 근접 소형 장식",
  },
  {
    tier: "STRATEGIC",
    label: "축소(원거리)",
    zoomRangeLabel: "0.42x ~ 0.71x",
    presetZoom: 0.54,
    visibleSummary: "영지 다이아몬드(◆) 마커 점 · 거점 작은 아이콘+이름 · 성 레벨 배지+이름 · 색 글자 상태 문구(집결 중/부지/주둔/공성 중) · 부대 점+×N · 굵은 경로선",
    hiddenSummary: "상세 3D 프롭 · 영지 텍스처 채움 · 부대 스프라이트·초상 칩 · 도착 타이머 · 타일 레벨 숫자",
  },
  {
    tier: "WORLD_ATLAS",
    label: "천하지도(최대 축소)",
    zoomRangeLabel: "0.30x ~ 0.41x",
    presetZoom: 0.34,
    visibleSummary: "세력 색면 · 세력 점선 경계선 · 세력색 성 아이콘 & 레벨 숫자만",
    hiddenSummary: "거점 이름표 전부 · 도시 이름표 전부 · 부대 전부 · 경로선 · 상태 문구 · 프롭 장식 전부",
  },
];

export interface ZoomLodAlphaState {
  readonly tier: MapZoomTier;
  readonly tierLabel: string;
  /** 상세 프롭 & 성채 3D 모델 (기본/확대 = 1, 축소에서 부드럽게 0으로 페이드) */
  readonly propDetailAlpha: number;
  /** 본성 세부 건물명(군왕전·연구소·병영·창고) — 확대(근접)에서만 0→1 부드럽게 등장 */
  readonly buildingNameAlpha: number;
  /** 상세 부대 스프라이트 & 초상 칩 (기본/확대 = 1, 축소에서 부드럽게 0) */
  readonly unitSpriteAlpha: number;
  /** 일반 부대·AI 이름표 (기본/확대 = 1, 축소/천하지도 = 0) */
  readonly unitLabelAlpha: number;
  /** 도착 타이머 (기본/확대 = 1, 축소/천하지도 = 0) */
  readonly timerAlpha: number;
  /** 축소(전략)용 색상 블록 + 간략 아이콘 (축소 단계에서만 0→1→0 부드럽게 등장) */
  readonly strategicBlockAlpha: number;
  /** 축소(전략)용 부대 원형 점 + ×N (축소 단계에서만 0→1→0) */
  readonly strategicUnitDotAlpha: number;
  /** 성채 및 주요 거점(관문/주부) 이름표 (확대/기본/축소 표시, 천하지도에서 0으로 페이드) */
  readonly majorHubLabelAlpha: number;
  /** 경로선 알파 (확대/기본 일반선, 축소 굵은선, 천하지도에서 0으로 페이드) */
  readonly routeAlpha: number;
  /** 축소 단계 굵은 경로선 모드 여부 */
  readonly useThickRouteOnly: boolean;
  /** 천하지도(최대 축소) 성채 아이콘 + 레벨 숫자(Lv.N) 알파 */
  readonly atlasCityBadgeAlpha: number;
  /** 타일 격자선 알파 */
  readonly gridAlpha: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function resolveMapZoomTier(zoom: number): MapZoomTier {
  if (zoom >= 1.25) return "CLOSE";
  if (zoom >= 0.72) return "DEFAULT";
  if (zoom >= 0.42) return "STRATEGIC";
  return "WORLD_ATLAS";
}

/** 줌 배율에 따른 4단계 표시 알파값 (부드러운 연속 보간) */
export function computeZoomLodState(zoom: number): ZoomLodAlphaState {
  const tier = resolveMapZoomTier(zoom);
  const tierLabel =
    MAP_ZOOM_TIER_SPECS.find((s) => s.tier === tier)?.label ?? "기본";

  const propDetailAlpha = smoothstep(0.56, 0.76, zoom);
  const buildingNameAlpha = smoothstep(1.16, 1.34, zoom);
  const unitSpriteAlpha = smoothstep(0.58, 0.76, zoom);
  const unitLabelAlpha = smoothstep(0.64, 0.80, zoom);
  const timerAlpha = smoothstep(0.68, 0.84, zoom);

  // 축소(전략) 전용 요소: 기본(0.74)에서 서서히 켜지고 천하지도(0.42 미만) 진입 시 완전히 0으로 차단
  const enterStrategic = 1 - smoothstep(0.58, 0.76, zoom);
  const exitToAtlas = smoothstep(0.42, 0.48, zoom);
  const strategicBlockAlpha = enterStrategic * exitToAtlas;
  const strategicUnitDotAlpha = enterStrategic * exitToAtlas;

  const majorHubLabelAlpha = smoothstep(0.42, 0.50, zoom);
  const routeAlpha = smoothstep(0.42, 0.48, zoom);
  const useThickRouteOnly = zoom < 0.72 && zoom >= 0.42;

  const atlasCityBadgeAlpha = 1 - smoothstep(0.40, 0.48, zoom);
  const gridAlpha = smoothstep(0.56, 0.82, zoom);

  return {
    tier,
    tierLabel,
    propDetailAlpha,
    buildingNameAlpha,
    unitSpriteAlpha,
    unitLabelAlpha,
    timerAlpha,
    strategicBlockAlpha,
    strategicUnitDotAlpha,
    majorHubLabelAlpha,
    routeAlpha,
    useThickRouteOnly,
    atlasCityBadgeAlpha,
    gridAlpha,
  };
}
