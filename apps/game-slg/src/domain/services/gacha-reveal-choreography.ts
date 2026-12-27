/**
 * 뽑기(등용) 영웅패 자동 순차 공개 코레오그래피 정책
 * - 1연/5연/20연 및 쾌속 모드에 맞춰 카드가 도미노처럼 자동으로 뒤집히는 타이밍과 임팩트 등급을 산출한다.
 * - 5★ 전설 카드는 직전에 짧은 긴장(Anticipation) 템포를 두어 황금 섬광·사운드 타격감을 극대화한다.
 */

export type GachaFlipImpactLevel = "COMMON" | "EPIC" | "LEGENDARY";

export interface GachaAutoFlipStep {
  readonly index: number;
  readonly rarity: number;
  readonly delayMs: number;
  readonly impact: GachaFlipImpactLevel;
}

export function resolveFlipImpactLevel(rarity: number): GachaFlipImpactLevel {
  if (rarity >= 5) return "LEGENDARY";
  if (rarity === 4) return "EPIC";
  return "COMMON";
}

export function buildGachaAutoFlipSchedule(
  rarities: ReadonlyArray<number>,
  options?: { readonly fastMode?: boolean }
): ReadonlyArray<GachaAutoFlipStep> {
  if (rarities.length === 0) return [];
  const fastMode = Boolean(options?.fastMode);
  const isLargeBatch = rarities.length > 5;

  const initialDelayMs = fastMode ? 120 : isLargeBatch ? 220 : 300;
  let cursorMs = initialDelayMs;

  return rarities.map((rarity, index) => {
    const impact = resolveFlipImpactLevel(rarity);
    if (index > 0) {
      if (fastMode) {
        cursorMs += impact === "LEGENDARY" ? 170 : impact === "EPIC" ? 105 : 70;
      } else if (isLargeBatch) {
        cursorMs += impact === "LEGENDARY" ? 260 : impact === "EPIC" ? 120 : 75;
      } else {
        cursorMs += impact === "LEGENDARY" ? 440 : impact === "EPIC" ? 250 : 165;
      }
    }
    return {
      index,
      rarity,
      delayMs: cursorMs,
      impact,
    };
  });
}

export function resolvePullAgainLabel(rollCount: number): string {
  if (rollCount >= 20) return "20연속 재도전 🔥";
  if (rollCount === 5) return "5연속 재도전 🔥";
  return "다시 뽑기";
}
