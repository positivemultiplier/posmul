import type { HexTileEntity, MarchEntity } from "@/domain/entities/game-models";

/** 천하지도(WORLD_ATLAS) 성채 배지 레벨 단일 출처: S1_LV20/15/10 코드 우선, 레거시 tier 폴백 */
export function resolveAtlasCityDisplayLevel(cityCode: string, tier: number): number {
  const s1Match = /^S1_LV(\d+)_/.exec(cityCode);
  if (s1Match) return Number(s1Match[1]);
  return tier === 1 ? 10 : tier === 2 ? 7 : 5;
}

/** 적 행군이 내 영토·성채·2×2 본성 중 하나를 겨냥하고 있는지 판별 (전술 위협 강조 단일 출처) */
export function isMarchTargetingMyAssets(params: {
  readonly march: Pick<MarchEntity, "playerId" | "actionType" | "targetQ" | "targetR">;
  readonly myPlayerId: string | null;
  readonly myHomeQ?: number;
  readonly myHomeR?: number;
  readonly targetTileOwnerId?: string | null;
  readonly targetCityOwnerId?: string | null;
}): boolean {
  const { march, myPlayerId, myHomeQ, myHomeR, targetTileOwnerId, targetCityOwnerId } = params;
  if (!myPlayerId) return false;
  if (march.playerId === myPlayerId) return false;
  if (march.actionType === "RETURN") return false;
  if (
    myHomeQ !== undefined &&
    myHomeR !== undefined &&
    march.targetQ >= myHomeQ &&
    march.targetQ <= myHomeQ + 1 &&
    march.targetR >= myHomeR &&
    march.targetR <= myHomeR + 1
  ) {
    return true;
  }
  if (targetTileOwnerId === myPlayerId) return true;
  if (targetCityOwnerId === myPlayerId) return true;
  return false;
}

/** 행군·귀환·교전 중인 부대의 현재 실시간 보간 좌표 (우측 부대 초상 클릭 추적용) */
export function resolveLiveMarchFocusCoord(
  march: Pick<
    MarchEntity,
    "actionType" | "originQ" | "originR" | "targetQ" | "targetR" | "departedAt" | "arrivesAt" | "battleEndsAt"
  >,
  nowMs: number
): { readonly q: number; readonly r: number } {
  const start = Date.parse(march.departedAt);
  const end = Date.parse(march.arrivesAt);
  const battleEnd = march.battleEndsAt ? Date.parse(march.battleEndsAt) : start;
  const isReturn = march.actionType === "RETURN";
  const isRematch = march.actionType === "REMATCH";
  if (isRematch) return { q: march.targetQ, r: march.targetR };
  if (!isReturn && march.battleEndsAt && nowMs >= end && nowMs < battleEnd) {
    return { q: march.targetQ, r: march.targetR };
  }
  if (isReturn && nowMs < battleEnd) {
    return { q: march.originQ, r: march.originR };
  }
  const segStart = isReturn ? battleEnd : start;
  const span = Math.max(1, end - segStart);
  const progress = Math.max(0, Math.min(1, (nowMs - segStart) / span));
  return {
    q: Math.round(march.originQ + (march.targetQ - march.originQ) * progress),
    r: Math.round(march.originR + (march.targetR - march.originR) * progress),
  };
}

/** 자원지 지형별 레벨 숫자 틴트 (Lv.7+ 고가치 황금 강조, Lv.1~6 자원군 직관 구분) */
export function resolveResourceLevelColor(
  terrain: HexTileEntity["terrain"],
  resourceLevel: number
): string {
  if (resourceLevel >= 7) return "#FEF08A";
  switch (terrain) {
    case "FARM":
      return "#D9F99D";
    case "FOREST":
      return "#86EFAC";
    case "IRON":
      return "#BAE6FD";
    case "QUARRY":
      return "#FDE68A";
    case "PASS":
      return "#FBBF24";
    default:
      return "#E5E7EB";
  }
}
