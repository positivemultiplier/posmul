/**
 * 자동 길작(연지 개척) 다단계 행군 체력 완주 진단 SSOT (`auto-road-stamina-policy.ts`)
 * - 원거리 타일 출진 전, 중간 도로 + 최종 목표까지 필요한 총 체력과 현재 주장의 체력을 비교해
 *   중도 중단 위험을 사전 경고
 * - 순수 TypeScript 도메인 서비스
 */
export const DEFAULT_AUTO_ROAD_STAMINA_PER_STEP = 20;

export interface AutoRoadStaminaPlan {
  readonly roadStepCount: number;
  readonly totalChainSteps: number;
  readonly totalStaminaNeeded: number;
  readonly currentStamina: number;
  readonly completableSteps: number;
  readonly canCompleteFullChain: boolean;
  readonly staminaDeficit: number;
  readonly summaryText: string;
}

export function evaluateAutoRoadStaminaPlan(params: {
  readonly roadStepCount: number;
  readonly currentStamina: number;
  readonly staminaPerStep?: number;
}): AutoRoadStaminaPlan {
  const roadStepCount = Math.max(0, Math.floor(params.roadStepCount));
  const staminaPerStep = Math.max(1, Math.floor(params.staminaPerStep ?? DEFAULT_AUTO_ROAD_STAMINA_PER_STEP));
  const currentStamina = Math.max(0, Math.floor(params.currentStamina));
  const totalChainSteps = roadStepCount + 1;
  const totalStaminaNeeded = totalChainSteps * staminaPerStep;
  const completableSteps = Math.min(totalChainSteps, Math.floor(currentStamina / staminaPerStep));
  const canCompleteFullChain = currentStamina >= totalStaminaNeeded;
  const staminaDeficit = Math.max(0, totalStaminaNeeded - currentStamina);

  const summaryText = canCompleteFullChain
    ? `⚡ 연속 ${totalChainSteps}단계 완주 가능 (필요 체력 ${totalStaminaNeeded} / 현재 ${currentStamina})`
    : `⚠️ 체력 부족 — 완주 필요 ${totalStaminaNeeded} vs 현재 ${currentStamina} (${completableSteps}/${totalChainSteps}단계 후 중단 예상)`;

  return {
    roadStepCount,
    totalChainSteps,
    totalStaminaNeeded,
    currentStamina,
    completableSteps,
    canCompleteFullChain,
    staminaDeficit,
    summaryText,
  };
}
