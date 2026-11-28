/**
 * 장수 경험치 및 레벨업(Lv.1 ~ Lv.50) 순수 도메인 규칙
 * - 서버 RPC(rpc_apply_battle_and_capture / rpc_gacha_recruit)와 정확히 동일한 공식(250 EXP/Lv) 유지
 */
export const MAX_GENERAL_LEVEL = 50;
export const EXP_PER_LEVEL = 250;

export function calculateLevelFromExp(totalExp: number): number {
  return Math.min(MAX_GENERAL_LEVEL, 1 + Math.floor(Math.max(0, totalExp) / EXP_PER_LEVEL));
}

export function getLevelProgress(totalExp: number): {
  readonly level: number;
  readonly currentLevelExp: number;
  readonly requiredExp: number;
  readonly progressPercent: number;
} {
  const safeExp = Math.max(0, Math.floor(totalExp));
  const level = calculateLevelFromExp(safeExp);
  if (level >= MAX_GENERAL_LEVEL) {
    return { level, currentLevelExp: EXP_PER_LEVEL, requiredExp: EXP_PER_LEVEL, progressPercent: 100 };
  }
  const currentLevelExp = safeExp % EXP_PER_LEVEL;
  return {
    level,
    currentLevelExp,
    requiredExp: EXP_PER_LEVEL,
    progressPercent: Math.round((currentLevelExp / EXP_PER_LEVEL) * 100),
  };
}
