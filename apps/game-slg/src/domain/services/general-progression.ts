/**
 * 장수 경험치 · 레벨업(Lv.1 ~ Lv.50) · 투프런 경험치 치환 · Lv.20 병법(전술 특성) 순수 도메인 규칙
 * - 서버 RPC(rpc_apply_battle_and_capture / rpc_gacha_recruit)와 정확히 동일한 공식(250 EXP/Lv) 유지
 * - 외부 의존성 0 (순수 함수)
 */
export const MAX_GENERAL_LEVEL = 50;
export const EXP_PER_LEVEL = 250;
export const DOCTRINE_UNLOCK_LEVEL = 20;
export const FREE_EXP_SWAP_DAILY_LIMIT = 3;

export type DoctrineCode =
  | "GUJEON_STEADY"
  | "BLITZ_VANGUARD"
  | "IRON_WALL"
  | "STRATAGEM_SURGE"
  | "FIELD_MEDIC"
  | "SIEGE_BREAKER";

export interface DoctrineSpec {
  readonly code: DoctrineCode;
  readonly name: string;
  readonly tag: string;
  readonly summary: string;
  readonly offenseBonus: number;
  readonly defenseBonus: number;
  readonly skillRateBonus: number;
}

/**
 * Lv.20 해금 병법(전술 특성) 6종 — 공정 상한(P2W 0%) 내 빌드 다양성 제공
 * - 과금 리롤 없이 인게임 전법점/자원으로 자유 교체 가능
 */
export const DOCTRINE_CATALOG: ReadonlyArray<DoctrineSpec> = [
  {
    code: "GUJEON_STEADY",
    name: "구전 · 지구전",
    tag: "개척 안정",
    summary: "방어력 +7% · 전법 발동 +2% (고레벨 토지 개척 시 예비병 손실 최소화)",
    offenseBonus: 0.02,
    defenseBonus: 0.07,
    skillRateBonus: 0.02,
  },
  {
    code: "BLITZ_VANGUARD",
    name: "신속 · 선봉 돌파",
    tag: "속전속결",
    summary: "공격력 +7% · 전법 발동 +2% (초반 회합 속전속결 화력 집중)",
    offenseBonus: 0.07,
    defenseBonus: 0.0,
    skillRateBonus: 0.02,
  },
  {
    code: "IRON_WALL",
    name: "철벽 · 방진 수호",
    tag: "탱킹 특화",
    summary: "방어력 +9% (전열 탱커 및 관문·성채 수성전 최적)",
    offenseBonus: 0.0,
    defenseBonus: 0.09,
    skillRateBonus: 0.0,
  },
  {
    code: "STRATAGEM_SURGE",
    name: "기책 · 연환 책략",
    tag: "전법 특화",
    summary: "공격력 +4% · 전법 발동 +5% (액티브 전법 의존 책사/딜러 핵심)",
    offenseBonus: 0.04,
    defenseBonus: 0.01,
    skillRateBonus: 0.05,
  },
  {
    code: "FIELD_MEDIC",
    name: "의술 · 야전 구호",
    tag: "연전 유지",
    summary: "방어력 +5% · 전법 발동 +3% (연속 개척·연참 유지력 강화)",
    offenseBonus: 0.01,
    defenseBonus: 0.05,
    skillRateBonus: 0.03,
  },
  {
    code: "SIEGE_BREAKER",
    name: "파성 · 공성 집중",
    tag: "공성 특화",
    summary: "공격력 +6% · 방어력 +3% (기부 성채 공성 및 1틱 공방전 강화)",
    offenseBonus: 0.06,
    defenseBonus: 0.03,
    skillRateBonus: 0.01,
  },
];

const DOCTRINE_BY_CODE: ReadonlyMap<string, DoctrineSpec> = new Map(
  DOCTRINE_CATALOG.map((d) => [d.code, d])
);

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

export function canUnlockDoctrine(level: number): boolean {
  return Math.floor(level) >= DOCTRINE_UNLOCK_LEVEL;
}

export function getDoctrineByCode(code: string | null | undefined): DoctrineSpec | null {
  if (!code) return null;
  return DOCTRINE_BY_CODE.get(code) ?? null;
}

/** 병법 특성의 전투 보정치 반환 (Lv.20 미만이면 미적용) */
export function getDoctrineCombatBonus(
  code: string | null | undefined,
  generalLevel: number
): {
  readonly offenseBonus: number;
  readonly defenseBonus: number;
  readonly skillRateBonus: number;
} {
  if (!canUnlockDoctrine(generalLevel)) {
    return { offenseBonus: 0, defenseBonus: 0, skillRateBonus: 0 };
  }
  const spec = getDoctrineByCode(code);
  if (!spec) {
    return { offenseBonus: 0, defenseBonus: 0, skillRateBonus: 0 };
  }
  return {
    offenseBonus: spec.offenseBonus,
    defenseBonus: spec.defenseBonus,
    skillRateBonus: spec.skillRateBonus,
  };
}

export interface GeneralExpSnapshot {
  readonly id: string;
  readonly exp: number;
  readonly level: number;
}

export interface GeneralExpSwapResult {
  readonly sourceAfter: GeneralExpSnapshot;
  readonly targetAfter: GeneralExpSnapshot;
  readonly expDelta: number;
}

/**
 * 투프런(2+1) 개척 메타용 무손실 경험치·레벨 치환 순수 함수
 * - 초반 개척용 무장의 경험치를 주력 1군 또는 2·3군 무장으로 손실 없이 맞교환합니다.
 */
export function swapGeneralExperience(
  source: GeneralExpSnapshot,
  target: GeneralExpSnapshot
): GeneralExpSwapResult {
  if (source.id === target.id) {
    throw new Error("동일한 장수끼리는 경험치를 치환할 수 없습니다.");
  }
  const srcExp = Math.max(0, Math.floor(source.exp));
  const dstExp = Math.max(0, Math.floor(target.exp));
  return {
    sourceAfter: {
      id: source.id,
      exp: dstExp,
      level: calculateLevelFromExp(dstExp),
    },
    targetAfter: {
      id: target.id,
      exp: srcExp,
      level: calculateLevelFromExp(srcExp),
    },
    expDelta: Math.abs(srcExp - dstExp),
  };
}
