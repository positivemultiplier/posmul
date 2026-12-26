/**
 * 《삼국지: 천하결전 (三国：谋定天下)》 3대 감부(降肝减负) 편의성 & 깊이 도메인 서비스
 * 1) 원클릭 전 부대 일괄 보충 (一键补兵)
 * 2) 무장 레벨·경험치 무손실 치환 (武将无损置换)
 * 3) 자동 길뚫기 경로·무료 체력(압도 0) 분석 (自动铺路)
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

import { evaluateTileStaminaAndXp } from "./pioneering-rules";

export interface ReplenishableSquad {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly troopsCount: number;
  readonly maxTroops: number;
}

export interface AutoReplenishPlan<T extends ReplenishableSquad> {
  readonly updatedSquads: ReadonlyArray<T>;
  readonly totalAdded: number;
  readonly remainingReserve: number;
  readonly filledSquadCount: number;
  readonly summary: string;
}

/**
 * 대기(IDLE) 상태의 모든 부대를 예비병으로 원클릭 일괄 보충
 */
export function planAutoReplenishAllSquads<T extends ReplenishableSquad>(
  squads: ReadonlyArray<T>,
  reserveTroops: number
): AutoReplenishPlan<T> {
  let pool = Math.max(0, Math.floor(reserveTroops));
  let totalAdded = 0;
  let filledSquadCount = 0;

  const updatedSquads = squads.map((sq) => {
    if (sq.status !== "IDLE" || pool <= 0) return sq;
    const deficit = Math.max(0, sq.maxTroops - sq.troopsCount);
    if (deficit <= 0) return sq;
    const add = Math.min(deficit, pool);
    pool -= add;
    totalAdded += add;
    filledSquadCount += 1;
    return {
      ...sq,
      troopsCount: sq.troopsCount + add,
    };
  });

  const summary =
    totalAdded > 0
      ? `전 부대 일괄 보충 완료! ${filledSquadCount}개 부대 +${totalAdded.toLocaleString()}병 충원 (잔여 예비병 ${pool.toLocaleString()})`
      : pool <= 0
        ? "예비병이 부족해 보충할 수 없습니다. 내성 징병 또는 긴급 징병을 사용하세요."
        : "모든 대기 부대가 이미 만병(100%) 상태입니다.";

  return {
    updatedSquads,
    totalAdded,
    remainingReserve: pool,
    filledSquadCount,
    summary,
  };
}

export interface SwappableGeneral {
  readonly id: string;
  readonly level: number;
  readonly exp: number;
  readonly stamina?: number;
  readonly general: { readonly name: string };
}

export interface ZeroLossSwapResult<T extends SwappableGeneral> {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextGenerals: ReadonlyArray<T>;
  readonly summary: string;
}

/**
 * 두 무장의 레벨·경험치·체력을 100% 무손실 교환 (시즌 초반 조합 실험 비용 0)
 */
export function swapGeneralLevelsZeroLoss<T extends SwappableGeneral>(
  generals: ReadonlyArray<T>,
  sourcePgId: string,
  targetPgId: string
): ZeroLossSwapResult<T> {
  if (!sourcePgId || !targetPgId || sourcePgId === targetPgId) {
    return {
      ok: false,
      reason: "서로 다른 두 무장을 선택해야 무손실 치환이 가능합니다.",
      nextGenerals: generals,
      summary: "서로 다른 두 무장을 선택하세요.",
    };
  }
  const src = generals.find((g) => g.id === sourcePgId);
  const dst = generals.find((g) => g.id === targetPgId);
  if (!src || !dst) {
    return {
      ok: false,
      reason: "선택한 무장을 찾을 수 없습니다.",
      nextGenerals: generals,
      summary: "무장을 찾을 수 없습니다.",
    };
  }

  const nextGenerals = generals.map((g) => {
    if (g.id === src.id) {
      return {
        ...g,
        level: dst.level,
        exp: dst.exp,
        ...(dst.stamina !== undefined ? { stamina: dst.stamina } : {}),
      };
    }
    if (g.id === dst.id) {
      return {
        ...g,
        level: src.level,
        exp: src.exp,
        ...(src.stamina !== undefined ? { stamina: src.stamina } : {}),
      };
    }
    return g;
  });

  return {
    ok: true,
    nextGenerals,
    summary: `무손실 치환 완료! ${src.general.name}(Lv.${src.level}→Lv.${dst.level}) ↔ ${dst.general.name}(Lv.${dst.level}→Lv.${src.level})`,
  };
}

export interface AutoPaveRouteSummary {
  readonly distanceSteps: number;
  readonly freeStaminaSteps: number;
  readonly totalStaminaCost: number;
  readonly estimatedSeconds: number;
  readonly badgeLabel: string;
}

/**
 * 원거리 타일 자동 길뚫기(自动铺路) 경로·무료 체력 구간·예상 시간 분석
 */
export function buildAutoPaveRouteSummary(params: {
  readonly fromQ: number;
  readonly fromR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly squadPower: number;
  readonly targetDefenderPower: number;
  readonly intermediateDefenderPower?: number;
}): AutoPaveRouteSummary {
  const {
    fromQ,
    fromR,
    targetQ,
    targetR,
    squadPower,
    targetDefenderPower,
    intermediateDefenderPower = 450,
  } = params;
  const distanceSteps = Math.max(1, Math.abs(targetQ - fromQ) + Math.abs(targetR - fromR));
  const intermediateSteps = Math.max(0, distanceSteps - 1);
  const midEval = evaluateTileStaminaAndXp(squadPower, intermediateDefenderPower);
  const endEval = evaluateTileStaminaAndXp(squadPower, targetDefenderPower);

  const freeStaminaSteps =
    (midEval.staminaCost === 0 ? intermediateSteps : 0) + (endEval.staminaCost === 0 ? 1 : 0);
  const totalStaminaCost = intermediateSteps * midEval.staminaCost + endEval.staminaCost;
  const estimatedSeconds = Math.max(4, distanceSteps * 4);

  const badgeLabel =
    freeStaminaSteps > 0
      ? `자동 길뚫기 ${distanceSteps}칸 · 압도 무료 ${freeStaminaSteps}칸 · 체력 ${totalStaminaCost} · 약 ${estimatedSeconds}초`
      : `자동 길뚫기 ${distanceSteps}칸 · 체력 ${totalStaminaCost} · 약 ${estimatedSeconds}초`;

  return {
    distanceSteps,
    freeStaminaSteps,
    totalStaminaCost,
    estimatedSeconds,
    badgeLabel,
  };
}
