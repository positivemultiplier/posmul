/**
 * 《삼국지: 천하결전》 공식 사창점병(병력 지휘 1~10장) · 연의(역사 사건) · 군략대(전략 카드) 규칙 엔진
 * - 출처: 천하방주 시즌 공략 자료실 (沙場點兵 · 演義 · 軍略臺)
 * - 100% 결정론적 순수 TypeScript (외부 API 비용 0원)
 */

import type { TroopType } from "@/domain/value-objects/troop-type";

export interface BattleDrillStageSpec {
  readonly chapter: number;
  readonly title: string;
  readonly enemyCommander: string;
  readonly enemyTroop: TroopType;
  readonly enemyFormation: string;
  readonly recommendedCounterTroop: TroopType;
  readonly recommendedFormation: string;
  readonly rewardGold: number;
  readonly rewardCopper: number;
  readonly rewardBookLabel: string;
}

/** 사창점병 (沙場點兵) 1~10장 전술 시험 스테이지 */
export const OFFICIAL_BATTLE_DRILL_STAGES: ReadonlyArray<BattleDrillStageSpec> = [
  { chapter: 1, title: "제1장 · 황건 선봉대", enemyCommander: "장각", enemyTroop: "SHIELD", enemyFormation: "일자진", recommendedCounterTroop: "CAVALRY", recommendedFormation: "추행진", rewardGold: 100, rewardCopper: 5000, rewardBookLabel: "병법 잔편 ×2" },
  { chapter: 2, title: "제2장 · 서량 기병대", enemyCommander: "화웅", enemyTroop: "CAVALRY", enemyFormation: "추행진", recommendedCounterTroop: "SPEAR", recommendedFormation: "기형진", rewardGold: 120, rewardCopper: 6000, rewardBookLabel: "병법 잔편 ×2" },
  { chapter: 3, title: "제3장 · 강동 궁노대", enemyCommander: "감녕", enemyTroop: "ARCHER", enemyFormation: "어린진", recommendedCounterTroop: "SHIELD", recommendedFormation: "방원진", rewardGold: 140, rewardCopper: 7000, rewardBookLabel: "병법 잔편 ×3" },
  { chapter: 4, title: "제4장 · 백이 창병진", enemyCommander: "장비", enemyTroop: "SPEAR", enemyFormation: "안형진", recommendedCounterTroop: "ARCHER", recommendedFormation: "안형진", rewardGold: 160, rewardCopper: 8000, rewardBookLabel: "병법 잔편 ×3" },
  { chapter: 5, title: "제5장 · 호뢰관 여포", enemyCommander: "여포", enemyTroop: "CAVALRY", enemyFormation: "언월진", recommendedCounterTroop: "SPEAR", recommendedFormation: "기형진", rewardGold: 200, rewardCopper: 12000, rewardBookLabel: "병법 비본 ×1" },
  { chapter: 6, title: "제6장 · 관도 원소군", enemyCommander: "안량·문추", enemyTroop: "SPEAR", enemyFormation: "일자진", recommendedCounterTroop: "ARCHER", recommendedFormation: "어린진", rewardGold: 220, rewardCopper: 14000, rewardBookLabel: "병법 비본 ×1" },
  { chapter: 7, title: "제7장 · 적벽 수군 진영", enemyCommander: "주유", enemyTroop: "ARCHER", enemyFormation: "안형진", recommendedCounterTroop: "SHIELD", recommendedFormation: "구행진", rewardGold: 240, rewardCopper: 16000, rewardBookLabel: "상마령 ×1" },
  { chapter: 8, title: "제8장 · 합비 호표기", enemyCommander: "장료", enemyTroop: "CAVALRY", enemyFormation: "추행진", recommendedCounterTroop: "SPEAR", recommendedFormation: "방원진", rewardGold: 260, rewardCopper: 18000, rewardBookLabel: "철영사 ×2" },
  { chapter: 9, title: "제9장 · 오장원 팔진도", enemyCommander: "제갈량", enemyTroop: "SHIELD", enemyFormation: "기형진", recommendedCounterTroop: "CAVALRY", recommendedFormation: "언월진", rewardGold: 300, rewardCopper: 22000, rewardBookLabel: "연마석 ×2" },
  { chapter: 10, title: "제10장 · 낙양 천자 친위군", enemyCommander: "동탁·여포", enemyTroop: "SHIELD", enemyFormation: "방원진", recommendedCounterTroop: "CAVALRY", recommendedFormation: "추행진", rewardGold: 500, rewardCopper: 35000, rewardBookLabel: "전설 병법 상자 ×1" },
];

export interface StrategyBoardCardSpec {
  readonly id: string;
  readonly name: string;
  readonly category: "PIONEER" | "SIEGE" | "SUPPLY" | "COMBAT";
  readonly effectText: string;
  readonly cooldownHours: number;
}

/** 군략대 (軍略臺) 시즌 전략 카드 6종 */
export const OFFICIAL_STRATEGY_BOARD_CARDS: ReadonlyArray<StrategyBoardCardSpec> = [
  { id: "STRAT_FAST_PIONEER", name: "속전 개척령", category: "PIONEER", effectText: "24시간 동안 토지 수비군 상대 피해 +10% · 부상병 회수 +10%", cooldownHours: 48 },
  { id: "STRAT_IRON_SIEGE", name: "파성 공성령", category: "SIEGE", effectText: "공성 파괴력 +20% · 공성 진영 건설 시간 -30%", cooldownHours: 48 },
  { id: "STRAT_GRAIN_LINE", name: "천리 치중령", category: "SUPPLY", effectText: "원거리 출진 공급 소모 -25% · 보급 운송 속도 +20%", cooldownHours: 24 },
  { id: "STRAT_NIGHT_GUARD", name: "견벽 청야령", category: "COMBAT", effectText: "주둔 및 성지 방어 시 받는 피해 -12% (8시간)", cooldownHours: 48 },
  { id: "STRAT_HEAL_SPRING", name: "회춘 구급령", category: "COMBAT", effectText: "중상 회복 시간 -35% · 징병 자원 소모 -15%", cooldownHours: 24 },
  { id: "STRAT_EXP_DRILL", name: "연병 사열령", category: "PIONEER", effectText: "무장 전투 경험치 +25% · 2군 추격 육성 가속", cooldownHours: 48 },
];

export interface RomanceEventSpec {
  readonly id: string;
  readonly eraLabel: string;
  readonly title: string;
  readonly buffSummary: string;
  readonly rewardGold: number;
}

/** 연의 (演義) 시즌 역사 사건 보상 4종 */
export const OFFICIAL_ROMANCE_EVENTS: ReadonlyArray<RomanceEventSpec> = [
  { id: "ROM_1", eraLabel: "서막", title: "도원결의 · 의병 궐기", buffSummary: "초반 48h 개척 부대 체력 회복 +15%", rewardGold: 200 },
  { id: "ROM_2", eraLabel: "중반", title: "반동탁 연합 · 호뢰관 혈전", buffSummary: "관문 공성 시 연맹 합동 피해 +8%", rewardGold: 300 },
  { id: "ROM_3", eraLabel: "격돌", title: "관도·적벽 · 천하삼분", buffSummary: "자원주 주둔 시 사기 유지 +10", rewardGold: 400 },
  { id: "ROM_4", eraLabel: "결전", title: "낙양 입성 · 한실의 융성", buffSummary: "최종 성지(Lv.20) 공성전 부상병 회수 +15%", rewardGold: 600 },
];

/** 사창점병 스테이지 전술 돌파 판정 */
export function evaluateBattleDrillAttempt(params: {
  readonly chapter: number;
  readonly playerTroop: TroopType;
  readonly playerFormation: string;
}): {
  readonly cleared: boolean;
  readonly score: number;
  readonly feedback: string;
} {
  const stage = OFFICIAL_BATTLE_DRILL_STAGES.find((s) => s.chapter === params.chapter);
  if (!stage) {
    return { cleared: false, score: 0, feedback: "존재하지 않는 장입니다." };
  }
  const troopMatch = params.playerTroop === stage.recommendedCounterTroop;
  const formationMatch = params.playerFormation === stage.recommendedFormation;
  const score = (troopMatch ? 65 : 25) + (formationMatch ? 35 : 15);
  const cleared = troopMatch || score >= 70;
  const feedback = cleared
    ? `돌파 성공! (${stage.title} · 상성 ${troopMatch ? "완벽" : "보통"} / 진형 ${formationMatch ? "최적" : "유효"})`
    : `돌파 실패 — 적 ${stage.enemyTroop}(${stage.enemyFormation}) 상대로 ${stage.recommendedCounterTroop} + ${stage.recommendedFormation} 조합을 권장합니다.`;
  return { cleared, score, feedback };
}
