import type { AiTier, PlayerEntity, TerrainType } from "@/domain/entities/game-models";

export type TerritoryRelation = "SELF" | "ALLY" | "ENEMY_USER" | "ENEMY_AI" | "NEUTRAL_WARLORD" | "NEUTRAL";

export interface TerritoryVisualStyle {
  readonly relation: TerritoryRelation;
  readonly label: string;
  readonly fillNum: number;
  readonly fillAlpha: number;
  readonly borderNum: number;
  readonly outerBorderNum: number;
  readonly roadFillNum: number;
  readonly hex: string;
  readonly minimapHex: string;
  readonly badgeClass: string;
  readonly hatch: boolean;
}

/**
 * 정통 삼국지 SLG 고대비 관계 기반 영토 색상 체계 (월드맵 · 줌아웃 전략도 · 미니맵 · 인스펙터 100% 통일)
 * - SELF (내 영토): 선명한 로얄/스카이 블루
 * - ALLY (같은 동맹): 선명한 에메랄드 그린
 * - ENEMY_USER (상대 플레이어): 강렬한 크림슨 레드 + 대각선 빗금 패턴
 * - ENEMY_AI (AI 군웅): 뚜렷한 바이올렛/퍼플 + 대각선 빗금 패턴
 */
export const TERRITORY_PALETTE: Readonly<Record<TerritoryRelation, TerritoryVisualStyle>> = {
  SELF: {
    relation: "SELF",
    label: "내 영토",
    fillNum: 0x2563eb,
    fillAlpha: 0.28,
    borderNum: 0x38bdf8,
    outerBorderNum: 0x0b2545,
    roadFillNum: 0x3b82f6,
    hex: "#38BDF8",
    minimapHex: "#38BDF8",
    badgeClass: "border-sky-400/75 bg-sky-950/85 text-sky-200",
    hatch: false,
  },
  ALLY: {
    relation: "ALLY",
    label: "동맹 영토",
    fillNum: 0x10b981,
    fillAlpha: 0.25,
    borderNum: 0x34d399,
    outerBorderNum: 0x064e3b,
    roadFillNum: 0x10b981,
    hex: "#34D399",
    minimapHex: "#22C55E",
    badgeClass: "border-emerald-400/75 bg-emerald-950/85 text-emerald-200",
    hatch: false,
  },
  ENEMY_USER: {
    relation: "ENEMY_USER",
    label: "상대 영토",
    fillNum: 0xdc2626,
    fillAlpha: 0.28,
    borderNum: 0xf87171,
    outerBorderNum: 0x450a0a,
    roadFillNum: 0xef4444,
    hex: "#F87171",
    minimapHex: "#EF4444",
    badgeClass: "border-red-400/80 bg-red-950/85 text-red-200",
    hatch: true,
  },
  ENEMY_AI: {
    relation: "ENEMY_AI",
    label: "역사 대적 AI",
    fillNum: 0x9333ea,
    fillAlpha: 0.26,
    borderNum: 0xe879f9,
    outerBorderNum: 0x3b0764,
    roadFillNum: 0xa855f7,
    hex: "#E879F9",
    minimapHex: "#C084FC",
    badgeClass: "border-purple-400/75 bg-purple-950/85 text-purple-200",
    hatch: true,
  },
  NEUTRAL_WARLORD: {
    relation: "NEUTRAL_WARLORD",
    label: "외교 중립 군벌",
    fillNum: 0xf59e0b,
    fillAlpha: 0.22,
    borderNum: 0xfbbf24,
    outerBorderNum: 0x451a03,
    roadFillNum: 0xf59e0b,
    hex: "#FBBF24",
    minimapHex: "#F59E0B",
    badgeClass: "border-amber-400/75 bg-amber-950/85 text-amber-200",
    hatch: false,
  },
  NEUTRAL: {
    relation: "NEUTRAL",
    label: "무주지",
    fillNum: 0x64748b,
    fillAlpha: 0,
    borderNum: 0x94a3b8,
    outerBorderNum: 0x1e293b,
    roadFillNum: 0xd9b978,
    hex: "#94A3B8",
    minimapHex: "#2A3828",
    badgeClass: "border-slate-500/60 bg-slate-900/80 text-slate-300",
    hatch: false,
  },
};

/** 중립 지형별 바닥 틴트 (농지·벌목림·철광·채석장·관문이 초원 위에서도 한눈에 구분되도록) */
export const TERRAIN_GROUND_TINTS: Readonly<Partial<Record<TerrainType, { readonly color: number; readonly alpha: number }>>> = {
  FARM: { color: 0xc2a33a, alpha: 0.16 },
  FOREST: { color: 0x14532d, alpha: 0.18 },
  IRON: { color: 0x475569, alpha: 0.22 },
  QUARRY: { color: 0xb8b29e, alpha: 0.18 },
  PASS: { color: 0xb48a3e, alpha: 0.24 },
  CITY: { color: 0x8c7344, alpha: 0.22 },
};

export function resolveTileRelation(params: {
  readonly ownerPlayerId: string | null | undefined;
  readonly ownerAllianceId: string | null | undefined;
  readonly ownerFactionType: PlayerEntity["factionType"] | null | undefined;
  readonly ownerAiTier?: AiTier | null | undefined;
  readonly myPlayerId: string | null | undefined;
  readonly myAllianceId: string | null | undefined;
}): TerritoryRelation {
  const { ownerPlayerId, ownerAllianceId, ownerFactionType, ownerAiTier, myPlayerId, myAllianceId } = params;
  if (!ownerPlayerId) return "NEUTRAL";
  if (myPlayerId && ownerPlayerId === myPlayerId) return "SELF";
  if (myAllianceId && ownerAllianceId && ownerAllianceId === myAllianceId) return "ALLY";
  if (ownerFactionType === "AI") {
    return ownerAiTier === "L2_WARLORD" ? "NEUTRAL_WARLORD" : "ENEMY_AI";
  }
  return "ENEMY_USER";
}

export function getTerritoryStyle(params: {
  readonly ownerPlayerId: string | null | undefined;
  readonly ownerAllianceId: string | null | undefined;
  readonly ownerFactionType: PlayerEntity["factionType"] | null | undefined;
  readonly ownerAiTier?: AiTier | null | undefined;
  readonly myPlayerId: string | null | undefined;
  readonly myAllianceId: string | null | undefined;
}): TerritoryVisualStyle {
  return TERRITORY_PALETTE[resolveTileRelation(params)];
}
