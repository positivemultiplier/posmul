import type { PolicyCode } from "../entities/game-models";

export interface PolicySpec {
  readonly code: PolicyCode;
  readonly name: string;
  readonly badge: string;
  readonly summary: string;
  readonly offenseMult: number;
  readonly marchSpeedMult: number;
  readonly resourceMult: number;
}

/** 군주 치세 정책 4종 (실전 전투 · 행군 · 내정 · 경험치 반영) */
export const POLICY_SPECS: Record<PolicyCode, PolicySpec> = {
  FARM_ARMY: {
    code: "FARM_ARMY",
    name: "병농일치",
    badge: "내정 특화",
    summary: "둔전 수확량 +20% · 안정적 자원 확보",
    offenseMult: 1.0,
    marchSpeedMult: 1.0,
    resourceMult: 1.2,
  },
  STRONG_ARMY: {
    code: "STRONG_ARMY",
    name: "강병책",
    badge: "전투 특화",
    summary: "전 부대 야전/공성 공격력 +10% · 정예 군단",
    offenseMult: 1.1,
    marchSpeedMult: 1.0,
    resourceMult: 1.0,
  },
  FORTIFY: {
    code: "FORTIFY",
    name: "축성령",
    badge: "수성 특화",
    summary: "전 부대 방어력 +12% · 전진 요새 수성 강화",
    offenseMult: 1.0,
    marchSpeedMult: 1.0,
    resourceMult: 1.05,
  },
  EXPEDITION: {
    code: "EXPEDITION",
    name: "패업 원정",
    badge: "기동·육성",
    summary: "부대 행군 속도 +20% · 소탕/전투 EXP +25%",
    offenseMult: 1.02,
    marchSpeedMult: 1.2,
    resourceMult: 1.0,
  },
};

export interface GeneralPointSummary {
  readonly totalPoints: number;
  readonly spentPoints: number;
  readonly remainingPoints: number;
}

/** 장수 레벨 + 각성(★)에 따른 자유 스탯 포인트 계산 */
export function getGeneralStatPoints(params: {
  readonly level: number;
  readonly stars: number;
  readonly bonusMight: number;
  readonly bonusIntellect: number;
  readonly bonusLeadership: number;
  readonly bonusSpeed: number;
}): GeneralPointSummary {
  const totalPoints = Math.max(0, (params.level - 1) * 2 + params.stars * 5);
  const spentPoints =
    params.bonusMight + params.bonusIntellect + params.bonusLeadership + params.bonusSpeed;
  return {
    totalPoints,
    spentPoints,
    remainingPoints: Math.max(0, totalPoints - spentPoints),
  };
}

/** 장착된 보조 전법(이름)의 실전 전투 효과 배율 */
export function evaluateEquippedTacticEffect(tacticName: string): {
  readonly offenseBonus: number;
  readonly defenseBonus: number;
  readonly skillRateBonus: number;
  readonly healRatio: number;
} {
  switch (tacticName) {
    case "천군돌파":
    case "결사 돌진":
      return { offenseBonus: 0.08, defenseBonus: 0, skillRateBonus: 0.03, healRatio: 0 };
    case "음양 조화":
      return { offenseBonus: 0.04, defenseBonus: 0.06, skillRateBonus: 0.03, healRatio: 0.035 };
    case "심연의 잠룡":
    case "맹렬한 화염":
      return { offenseBonus: 0.07, defenseBonus: 0.02, skillRateBonus: 0.05, healRatio: 0 };
    case "선봉의 사수":
    case "난공불락":
      return { offenseBonus: 0, defenseBonus: 0.1, skillRateBonus: 0.02, healRatio: 0 };
    case "적시의 행동":
    case "끝없는 대응":
      return { offenseBonus: 0.05, defenseBonus: 0.04, skillRateBonus: 0.04, healRatio: 0 };
    default:
      return { offenseBonus: 0.04, defenseBonus: 0.03, skillRateBonus: 0.02, healRatio: 0 };
  }
}

export function getExpeditionCooldownSeconds(
  lastExpeditionAt: string | null | undefined,
  speedMultiplier: number,
  nowMs = Date.now()
): number {
  if (!lastExpeditionAt) return 0;
  const cdSec = speedMultiplier >= 5 ? 180 : 10800;
  const elapsed = (nowMs - new Date(lastExpeditionAt).getTime()) / 1000;
  return Math.max(0, Math.ceil(cdSec - elapsed));
}
