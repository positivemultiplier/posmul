import type { BattleOutcome, PlayerEntity, SquadEntity } from "../entities/game-models";

/**
 * 무승부 연속 전투(Rematch) · 현지 주둔(Garrison) 출진 · 자동 병력 보충(Auto Refill) 도메인 정책
 * 순수 도메인 서비스 (외부 의존성 0)
 */

/** 초기 1전 + 연속 재전투 2회 = 최대 3연전 한도 */
export const MAX_CONSECUTIVE_REMATCHES = 2;

/** 연속 재전투를 이어가기 위한 공격 부대 최소 잔여 병력 */
export const MIN_REMATCH_ATTACKER_TROOPS = 50;

export interface RematchTriggerInput {
  readonly outcome: BattleOutcome;
  readonly remainingAttackerTroops: number;
  readonly remainingDefenderTroops: number;
  readonly currentRematchCount: number;
}

/**
 * 무승부(DRAW) 직후 현지 연속 재전투 발동 여부 판정
 * - 8라운드 경과 무승부이면서 아군 50명 이상, 적군 1명 이상 잔존하고
 * - 현재 재전투 횟수가 최대 한도(2회, 총 3연전) 미만일 때만 재전투를 트리거합니다.
 */
export function shouldTriggerRematch(params: RematchTriggerInput): boolean {
  return (
    params.outcome === "DRAW" &&
    params.remainingAttackerTroops >= MIN_REMATCH_ATTACKER_TROOPS &&
    params.remainingDefenderTroops > 0 &&
    params.currentRematchCount < MAX_CONSECUTIVE_REMATCHES
  );
}

export interface SquadDispatchOrigin {
  readonly q: number;
  readonly r: number;
  readonly isGarrisoned: boolean;
}

/**
 * 부대 출진 출발 좌표 결정
 * - 현지 주둔(GARRISONED) 부대는 주둔 중인 전선 좌표에서 즉시 출진
 * - 그 외(IDLE 등) 부대는 군주 본성 좌표에서 출진
 */
export function getSquadDispatchOrigin(
  squad: SquadEntity,
  player: PlayerEntity
): SquadDispatchOrigin {
  if (squad.status === "GARRISONED") {
    return {
      q: squad.currentQ,
      r: squad.currentR,
      isGarrisoned: true,
    };
  }
  return {
    q: player.homeQ,
    r: player.homeR,
    isGarrisoned: false,
  };
}

/**
 * 본성 복귀 시 자동 병력 보충(Auto Refill)으로 채울 병력 증분 계산
 * - 부족 병력(maxTroops - currentTroops)과 가용 예비병 중 작은 값을 반환(하한 0)
 */
export function calculateAutoRefillDelta(params: {
  readonly currentTroops: number;
  readonly maxTroops: number;
  readonly reserveTroops: number;
}): number {
  return Math.max(0, Math.min(params.maxTroops - params.currentTroops, params.reserveTroops));
}
